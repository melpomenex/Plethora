import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

const script = "scripts/store-qualification.py";
const run = (cmd, args, env = {}) => spawnSync(cmd, args, { encoding: "utf8", env: {
  ...process.env, ...env, PYTHONDONTWRITEBYTECODE: "1",
} });
function fixture(program) {
  const result = run("python3", ["-c", `import runpy
globals().update(runpy.run_path("${script}"))
def rejects(fn):
    try: fn()
    except ValueError: return
    raise AssertionError("accepted invalid fixture")
${program}`]);
  assert.equal(result.status, 0, result.stderr);
}

test("archive rejects a sideload override before Xcode runs", () => {
  const result = run("node", ["scripts/ios-release.mjs", "archive"], { PLETHORA_BUILD_PROFILE: "sideload" });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Inconsistent PLETHORA_BUILD_PROFILE/);
});

test("archive rejects non-store export before signing", () => {
  const result = run("node", ["scripts/ios-release.mjs", "archive", "--export-method", "debugging"]);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Unexpected archive override/);
});

test("Play refuses another channel before inspecting credentials", () => {
  const result = run("bash", ["scripts/android-store-build.sh"], { PLETHORA_DISTRIBUTION: "android-sideload" });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Inconsistent PLETHORA_DISTRIBUTION/);
});

test("merge replaces desktop arrays and retains unrelated fields", () => fixture(`
assert merge({"bundle":{"externalBin":["tool"],"resources":["asset"],"one":1}},
             {"bundle":{"externalBin":[],"resources":[]}}) == {"bundle":{"externalBin":[],"resources":[],"one":1}}
assert config("android-play") == config("ios-app-store")
rejects(lambda: resources(["base/assets/notebooklm-runtime/helper"]))
`));

test("decoded Play manifest enforces identity, SDK, installer, billing and network checks", () => fixture(`
source = b'''<manifest package="com.plethora.app" xmlns:android="http://schemas.android.com/apk/res/android" android:versionName="1.0.0" android:versionCode="1">
  <uses-sdk android:minSdkVersion="26" android:targetSdkVersion="36"/>
  <uses-permission android:name="android.permission.INTERNET"/>
  <application android:usesCleartextTraffic="false"/>
</manifest>'''
assert manifest(source, "1.0.0")["versionCode"] == 1
for old, new in ((b"INTERNET", b"REQUEST_INSTALL_PACKAGES"), (b"36", b"35"),
                 (b"false", b"true"), (b"plethora.app", b"plethora.debug"),
                 (b"android.permission.INTERNET", b"com.android.vending.BILLING")):
    rejects(lambda: manifest(source.replace(old, new), "1.0.0"))
`));

test("rejects changed evidence, parent traversal and unsafe archive paths", () => fixture(`
with tempfile.TemporaryDirectory() as d:
    root = Path(d)
    path = root / "report"
    path.write_text("test output")
    row = {"file":"report","sha256":digest(path),"status":"PASS"}
    assert evidence_item(row, root)["sha256"] == row["sha256"]
    rejects(lambda: evidence_item(dict(row, file="../report"), root))
    path.write_text("different bytes")
    rejects(lambda: evidence_item(row, root))
    rejects(lambda: stable(path, row["sha256"]))
    with zipfile.ZipFile(root / "archive", "w") as z:
        z.writestr("../bad", b"")
        rejects(lambda: entries(z))
`));

test("missing IPA, bogus AAB and stale signed evidence cannot qualify", t => {
  const dir = mkdtempSync(join(tmpdir(), "store-evidence-"));
  t.after(() => rmSync(dir, {recursive:true,force:true}));
  const report = (channel, ...extra) => {
    const result = run("python3", [script, channel, "--out", dir, ...extra]);
    assert.equal(result.status, 1, result.stderr);
    const data = JSON.parse(readFileSync(join(dir, channel + ".json")));
    assert.notEqual(data.status, "PASS");
    assert.ok(data.blockers.length);
    assert.match(readFileSync(join(dir, channel + ".md"), "utf8"), /MANUAL_REVIEW_REQUIRED/);
    return data;
  };
  const missing = report("ios-app-store");
  assert.equal(missing.checks.find(r => r.check === "artifact").status, "UNVERIFIED");
  const file = join(dir, "fake.aab");
  writeFileSync(file, "unsigned");
  const aab = report("android-play", "--artifact", file);
  assert.equal(aab.identity.artifactSHA256.length, 64);
  assert.ok(aab.blockers.includes("upload-certificate"));
  const evidence = join(dir, "replay.json");
  writeFileSync(evidence, JSON.stringify({identity:aab.identity, checks:{}}));
  writeFileSync(file, "changed");
  const replay = report("android-play", "--artifact", file, "--evidence", evidence);
  assert.ok(replay.blockers.includes("evidence-binding"));
});
