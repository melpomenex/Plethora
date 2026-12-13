#!/usr/bin/env node
/** Release device builds only. Existing npm commands select this channel explicitly. */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const apple = join(root, "src-tauri/gen/apple");
const target = join(root, "src-tauri/target/xcodebuild");
const receipt = join(target, "store-candidate.json");
const checker = ["scripts/store-qualification.py", "ios-app-store"];
const env = process.env;
const run = (exe, args, options = {}) => execFileSync(exe, args, { cwd: root, stdio: "inherit", ...options });
const capture = (exe, args) => run(exe, args, { stdio: "pipe", encoding: "utf8" }).trim();
const json = path => JSON.parse(readFileSync(path, "utf8"));
const sha = path => createHash("sha256").update(readFileSync(path)).digest("hex");
const revision = () => capture("git", ["rev-parse", "HEAD"]);

function requireValue(ok, message) {
  if (!ok) throw new Error(message);
}

function fresh(roots, suffix, start) {
  const found = [];
  function walk(dir) {
    if (!existsSync(dir)) return;
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isSymbolicLink()) continue;
      if (entry.name.endsWith(suffix)) {
        if (statSync(path).mtimeMs >= start) found.push(path);
      } else if (entry.isDirectory()) walk(path);
    }
  }
  roots.forEach(walk);
  requireValue(found.length === 1, `Expected exactly one fresh ${suffix} output`);
  return found[0];
}

function record(archive, ipa) {
  const candidate = { archive, ipa, build: env.IOS_BUILD_NUMBER, commit: revision(), sha256: sha(ipa) };
  inspect(candidate);
  mkdirSync(target, { recursive: true });
  writeFileSync(receipt, JSON.stringify(candidate));
}

function inspect(candidate) {
  run("python3", [...checker, "--inspect", "--artifact", candidate.ipa, "--archive", candidate.archive]);
}

function current() {
  const candidate = json(receipt);
  requireValue(candidate.commit === revision() && candidate.sha256 === sha(candidate.ipa)
    && candidate.build === env.IOS_BUILD_NUMBER, "Candidate changed. Archive again.");
  return candidate;
}

function archive(args) {
  const signing = args[0] === "--" ? args.slice(1) : args;
  for (const arg of signing) {
    requireValue(["CODE_SIGN_STYLE=Manual", "CODE_SIGN_IDENTITY=Apple Distribution",
      `DEVELOPMENT_TEAM=${env.APPLE_TEAM_ID}`].includes(arg), "Unexpected archive override");
  }
  const start = Date.now();
  run(process.execPath, ["scripts/apply-ios-project-overrides.js", "--build-number", env.IOS_BUILD_NUMBER]);
  run(join(root, "node_modules/.bin/tauri"), [
    "ios", "build", "--ci", "--target", "aarch64", "--features", "custom-protocol",
    "--export-method", "app-store-connect", "--build-number", env.IOS_BUILD_NUMBER,
    ...(signing.length ? ["--", ...signing] : []),
  ]);
  const roots = [join(apple, "build"), target];
  record(fresh(roots, ".xcarchive", start), fresh(roots, ".ipa", start));
}

function exportCandidate() {
  const { archive } = current();
  const options = resolve(env.EXPORT_OPTIONS_PLIST || join(apple, "secrets/exportOptions.plist"));
  const plist = JSON.parse(capture("plutil", ["-convert", "json", "-o", "-", options]));
  requireValue(plist.method === "app-store-connect" && plist.teamID === env.APPLE_TEAM_ID &&
    (plist.destination ?? "export") === "export" && plist.signingStyle === "manual" &&
    plist.signingCertificate === "Apple Distribution" &&
    ["com.plethora.app", "com.plethora.app.ShareExtension"].every(id => plist.provisioningProfiles?.[id]),
    "Export must use App Store Connect distribution and both matching profiles");
  const start = Date.now();
  const output = mkdtempSync(join(target, "export-"));
  run("xcodebuild", ["-exportArchive", "-archivePath", archive, "-exportOptionsPlist", options, "-exportPath", output]);
  record(archive, fresh([output], ".ipa", start));
}

function validateOrUpload(upload) {
  const candidate = current();
  requireValue(/^[A-Z0-9]{10}$/.test(env.ASC_KEY_ID ?? "") &&
    /^[a-f\d-]{36}$/i.test(env.ASC_ISSUER_ID ?? "") && env.ASC_KEY_PDF_BASE64,
    "Provide ASC_KEY_ID, ASC_ISSUER_ID and ASC_KEY_PDF_BASE64");
  if (upload) requireValue(candidate.validated === candidate.sha256,
    "Validate this exact IPA before a TestFlight upload");
  inspect(candidate);
  const temp = mkdtempSync(join(tmpdir(), "plethora-asc-"));
  try {
    const dir = join(temp, "private_keys");
    mkdirSync(dir, { mode: 0o700 });
    writeFileSync(join(dir, `AuthKey_${env.ASC_KEY_ID}.p8`), Buffer.from(env.ASC_KEY_PDF_BASE64, "base64"),
      { mode: 0o600, flag: "wx" });
    run("xcrun", ["altool", upload ? "--upload-app" : "--validate-app", "--type", "ios", "-f", candidate.ipa,
      "--apiKey", env.ASC_KEY_ID, "--apiIssuer", env.ASC_ISSUER_ID], { cwd: temp });
    if (!upload) writeFileSync(receipt, JSON.stringify({ ...candidate, validated: candidate.sha256 }));
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

function main([command, ...args]) {
  run("python3", [...checker, "--preflight"]);
  Object.assign(env, { PLETHORA_BUILD_PROFILE: "store", PLETHORA_DISTRIBUTION: "ios-app-store", PLETHORA_TAURI: "1" });
  const counter = readFileSync(join(apple, "build-number.txt"), "utf8").trim();
  env.IOS_BUILD_NUMBER ??= counter;
  requireValue(/^[1-9]\d{0,8}$/.test(env.IOS_BUILD_NUMBER) && Number(env.IOS_BUILD_NUMBER) >= Number(counter),
    "Build number must be a positive integer at least as large as the release counter");
  requireValue(command === "archive" || !args.length, "Unexpected launch arguments");
  if (command === "archive") {
    requireValue(!args.some(arg => arg.startsWith("--") && arg !== "--"), "Unexpected archive override");
  }
  const xcode = capture("xcodebuild", ["-version"]);
  const sdk = capture("xcrun", ["--sdk", "iphoneos", "--show-sdk-version"]);
  requireValue(Number(xcode.match(/^Xcode (\d+)/)?.[1]) >= 26 && parseInt(sdk, 10) >= 26,
    "Xcode 26 and iOS 26 SDK or newer required");
  requireValue(/^[A-Z0-9]{10}$/.test(env.APPLE_TEAM_ID ?? ""), "Set APPLE_TEAM_ID");
  switch (command) {
    case "preflight": return console.log("Build prerequisites available. Signing remains unverified.");
    case "archive": return archive(args);
    case "export": return exportCandidate();
    case "validate": return validateOrUpload(false);
    case "upload": return validateOrUpload(true);
    default: throw new Error("Expected archive, export, validate, upload or preflight");
  }
}

try {
  main(process.argv.slice(2));
} catch (error) {
  // Child process errors may contain command-line credentials.
  console.error(error.code || error.status ? `iOS release tool failed (${error.code || error.status})` : error.message);
  process.exitCode = 1;
}
