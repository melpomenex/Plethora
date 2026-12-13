#!/usr/bin/env python3
"""Offline store qualification. Inspect supplied files only. Never upload."""
import argparse
from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path
import plistlib
import re
import subprocess
import tempfile
import xml.etree.ElementTree as ET
import zipfile

ROOT = Path(__file__).resolve().parents[1]
TAURI = ROOT / "src-tauri"
POLICY = ROOT / "policy/distribution.json"
APP = "com.plethora.app"
ANDROID = "{http://schemas.android.com/apk/res/android}"


class Missing(Exception):
    """Evidence or tool unavailable."""


def require(value, message):
    if not value:
        raise ValueError(message)


def run(*args):
    try:
        result = subprocess.run(args, cwd=ROOT, capture_output=True, timeout=300)
    except FileNotFoundError:
        raise Missing(f"Install {Path(args[0]).name}") from None
    # Never echo process arguments, stderr or signing material.
    require(result.returncode == 0, f"{Path(args[0]).name} exited {result.returncode}")
    return result.stdout


def digest(path):
    h = hashlib.sha256()
    with path.open("rb") as handle:
        for block in iter(lambda: handle.read(1024 * 1024), b""):
            h.update(block)
    return h.hexdigest()


def tree_digest(path):
    files = []
    for item in sorted(path.rglob("*")):
        require(not item.is_symlink(), "Unexpected symbolic link in evidence")
        if item.is_file():
            files.append([item.relative_to(path).as_posix(), digest(item)])
    require(files, "Empty evidence directory")
    return hashlib.sha256(json.dumps(files).encode()).hexdigest()


def merge(base, patch):
    # JSON Merge Patch: an array replaces the prior value, null deletes a key.
    if not isinstance(patch, dict):
        return patch
    merged = dict(base) if isinstance(base, dict) else {}
    for key, value in patch.items():
        if value is None:
            merged.pop(key, None)
        else:
            merged[key] = merge(merged.get(key), value)
    return merged


def config(channel):
    os_name = "ios" if channel == "ios-app-store" else "android"
    policy = json.loads(POLICY.read_text())
    row = policy["channels"][channel]
    require(row["profile"] == "store" and row["os"] == os_name and not row["grants"],
            "Store grants or platform changed, review qualification policy")
    merged = merge(json.loads((TAURI / "tauri.conf.json").read_text()),
                   json.loads((TAURI / f"tauri.{os_name}.conf.json").read_text()))
    require(merged["identifier"] == APP and re.fullmatch(r"\d+\.\d+\.\d+", merged["version"]),
            "Unexpected identifier or version")
    require(merged["build"]["frontendDist"] == "../dist"
            and merged["build"]["beforeBuildCommand"] == "npm run build:tauri",
            "Unexpected frontend input")
    require(not any(merged["bundle"].get(key) for key in
                    ("resources", "externalBin", "createUpdaterArtifacts")),
            "Unexpected mobile resources, updater or sidecars")
    return merged["version"]


def preflight(channel):
    for name, expected in {"PLETHORA_BUILD_PROFILE": "store", "PLETHORA_TAURI": "1",
                           "PLETHORA_DISTRIBUTION": channel}.items():
        require(os.getenv(name, expected) == expected, f"Inconsistent {name} for {channel}")
    for name in ("TAURI_CONFIG", "TAURI_DEV_HOST", "TAURI_DEV_SERVER_URL",
                 "VITE_DEV_SERVER_URL", "CARGO_BUILD_TARGET"):
        require(not os.getenv(name), f"Unexpected store override {name}")
    return config(channel)


def resources(names):
    forbidden = re.compile(r"(?:^|/)(?:notebooklm(?:-runtime)?|plethora-tts-daemon|needle|"
                           r"whisper|sherpa-(?:onnx|online))(?:/|$)|\.(?:exe|msix|py|p8|jks|keystore|sh)$", re.I)
    for name in names:
        require(not forbidden.search(name), "Review unexpected executable, sidecar or credential")
    return f"{len(names)} package paths checked"


def entries(z):
    names = z.namelist()
    require(len(names) == len(set(names)), "Duplicate archive members")
    for info in z.infolist():
        name = info.filename
        require(not name.startswith("/") and ".." not in name.split("/") and "\\" not in name
                and (info.external_attr >> 16) & 0o170000 != 0o120000, "Unsafe archive path")
    return resources(names)


def manifest(xml, version):
    root = ET.fromstring(xml)
    require(root.get("package") == APP and root.get(ANDROID + "versionName") == version,
            "Wrong Android identity or version")
    code = int(root.attrib[ANDROID + "versionCode"])
    require(0 < code <= 2100000000, "Invalid versionCode")
    sdk = root.find("uses-sdk")
    require(int(sdk.attrib[ANDROID + "targetSdkVersion"]) >= 36
            and int(sdk.attrib[ANDROID + "minSdkVersion"]) == 26, "Unexpected Android SDK")
    app = root.find("application")
    require(app.get(ANDROID + "debuggable", "false") == "false"
            and app.get(ANDROID + "usesCleartextTraffic") == "false", "Debug or cleartext enabled")
    permissions = sorted(node.attrib[ANDROID + "name"] for node in root
                         if node.tag.startswith("uses-permission"))
    require(not any(p.endswith((".REQUEST_INSTALL_PACKAGES", ".INSTALL_PACKAGES"))
                    for p in permissions), "Install permission in Play manifest")
    require("com.android.vending.BILLING" not in permissions and not any(
        n.get(ANDROID + "name", "").startswith(("com.android.billingclient.",
                                                "com.google.android.play.billingclient."))
        for n in root.iter()), "Unqualified Play Billing in manifest")
    return {"versionCode": code, "permissions": permissions}


def bundletool(*args):
    jar = os.getenv("BUNDLETOOL_JAR")
    if jar:
        return run("java", "-jar", jar, *args)
    return run("bundletool", *args)


def signing(aab):
    result = run("jarsigner", "-J-Duser.language=en", "-verify", aab)
    require(b"jar verified." in result and b"unsigned entries" not in result,
            "Missing or incomplete AAB signature")
    cert = run("keytool", "-J-Duser.language=en", "-printcert", "-jarfile", aab)
    match = re.search(rb"SHA256:\s*([A-F0-9:]+)", cert)
    require(match and b"Android Debug" not in cert, "Unexpected signing certificate")
    pin = os.getenv("PLETHORA_PLAY_UPLOAD_SHA256", "").replace(":", "").lower()
    if not pin:
        raise Missing("Set PLETHORA_PLAY_UPLOAD_SHA256 from Play Console")
    require(pin == match[1].decode().replace(":", "").lower(), "Wrong upload certificate")
    return pin


def native_libs(z, temp):
    libs = [p for p in z.namelist() if p.endswith(".so")]
    require(libs and all("/arm64-v8a/" in p for p in libs), "Unexpected Android ABI")
    for lib in libs:
        path = temp / "library.so"
        path.write_bytes(z.read(lib))
        require(b"AArch64" in run("readelf", "-h", path), "Invalid arm64 library")
        loads = [line.split()[-1] for line in run("readelf", "-lW", path).splitlines()
                 if line.strip().startswith(b"LOAD")]
        require(loads and all(int(align, 0) >= 16384 for align in loads),
                f"16 KB ELF alignment failed for {lib}")
    return libs


def play_package(aab, version):
    bundletool("validate", f"--bundle={aab}")
    result = manifest(bundletool("dump", "manifest", f"--bundle={aab}", "--module=base"), version)
    with tempfile.TemporaryDirectory() as work, zipfile.ZipFile(aab) as z:
        temp = Path(work)
        result["resources"] = entries(z)
        result["libraries"] = native_libs(z, temp)
        require({name.split("/")[0] for name in z.namelist()
                 if name.endswith("/manifest/AndroidManifest.xml")} == {"base"},
                "Unexpected Play module, inspect its manifest")
    return result


def derived_apk(aab, version):
    with tempfile.TemporaryDirectory() as work:
        temp = Path(work)
        output = temp / "candidate.apks"
        bundletool("build-apks", f"--bundle={aab}", f"--output={output}", "--mode=universal")
        apk = temp / "universal.apk"
        with zipfile.ZipFile(output) as apks:
            apk.write_bytes(apks.read("universal.apk"))
        run("apksigner", "verify", apk)
        run("zipalign", "-c", "-P", "16", "4", apk)
        result = manifest(run("apkanalyzer", "manifest", "print", apk), version)
        with zipfile.ZipFile(apk) as z:
            result["resources"] = entries(z)
            result["libraries"] = native_libs(z, temp)
        result["derivedUniversalApkSHA256"] = digest(apk)
        return result


def apple_bundle(folder, version, team, extension=False):
    info = plistlib.loads((folder / "Info.plist").read_bytes())
    identifier = APP + (".ShareExtension" if extension else "")
    require(info["CFBundleIdentifier"] == identifier and info["CFBundleShortVersionString"] == version,
            "Incorrect Apple app identity or version")
    require(info["DTPlatformName"] == "iphoneos" and int(info["DTXcode"]) >= 2600 and
            int(info["DTSDKName"].removeprefix("iphoneos").split(".")[0]) >= 26,
            "Expected Xcode 26 and iOS 26 SDK or newer")
    require(info["MinimumOSVersion"] == "14.0", "Review changed minimum deployment target")
    require(re.fullmatch(r"[1-9]\d*", info["CFBundleVersion"]), "Invalid build number")
    run("codesign", "--verify", "--strict", "--deep", folder)
    entitlements = plistlib.loads(run("codesign", "-d", "--entitlements", ":-", folder))
    profile = plistlib.loads(run("security", "cms", "-D", "-i", folder / "embedded.mobileprovision"))
    require(not profile.get("ProvisionedDevices") and not profile.get("ProvisionsAllDevices")
            and profile["ExpirationDate"].replace(tzinfo=timezone.utc) > datetime.now(timezone.utc),
            "Incorrect or expired provisioning")
    for claims in (entitlements, profile["Entitlements"]):
        require(not claims.get("get-task-allow") and claims["application-identifier"] == f"{team}.{identifier}",
                "Debug entitlement or wrong team")
    require(not any(k.startswith("com.apple.developer.healthkit") for k in entitlements),
            "Unqualified HealthKit entitlement")
    require(entitlements.get("com.apple.security.application-groups") == ["group." + APP],
            "Inconsistent app groups")
    if extension:
        require(info["NSExtension"]["NSExtensionPointIdentifier"] == "com.apple.share-services",
                "Invalid Share extension")
    else:
        require(not any(k.startswith("NSHealth") for k in info), "Unexpected HealthKit disclosure")
        privacy = plistlib.loads((folder / "PrivacyInfo.xcprivacy").read_bytes())
        require(isinstance(privacy.get("NSPrivacyAccessedAPITypes"), list), "Missing privacy API inventory")
    binary = folder / info["CFBundleExecutable"]
    require(binary.parent == folder and run("lipo", "-archs", binary).strip() == b"arm64",
            "Expected arm64 device executable")
    linked = [line.strip().split(" (")[0] for line in run("otool", "-L", binary).decode().splitlines()[1:]]
    return {"bundle": identifier, "build": info["CFBundleVersion"], "binary": digest(binary),
            "frameworks": linked, "entitlementKeys": sorted(entitlements),
            "purposes": sorted(k for k in info if k.endswith("UsageDescription"))}


def apple_app(root, version):
    team = os.getenv("APPLE_TEAM_ID")
    if not team:
        raise Missing("Set APPLE_TEAM_ID for provision checks")
    apps = list(root.glob("*.app"))
    require(len(apps) == 1, "Expected one iOS app")
    app = apps[0]
    extensions = list(app.rglob("*.appex"))
    require(len(extensions) == 1, "Expected one embedded Share extension")
    main = apple_bundle(app, version, team)
    share = apple_bundle(extensions[0], version, team, True)
    require(main["build"] == share["build"], "Share extension build mismatch")
    if os.getenv("IOS_BUILD_NUMBER"):
        require(main["build"] == os.environ["IOS_BUILD_NUMBER"], "Wrong build number")
    manifests = list(app.rglob("PrivacyInfo.xcprivacy"))
    for path in manifests:
        require(isinstance(plistlib.loads(path.read_bytes()), dict), "Invalid privacy manifest")
    return {"app": main, "extension": share, "privacyManifests": len(manifests),
            "resources": resources([p.relative_to(app).as_posix() for p in app.rglob("*")])}


def ipa_package(ipa, version):
    with tempfile.TemporaryDirectory() as work, zipfile.ZipFile(ipa) as z:
        entries(z)
        z.extractall(work)
        return apple_app(Path(work) / "Payload", version)


def frontend(channel, version, commit):
    dist = ROOT / "dist"
    metadata = json.loads((dist / "plethora-build-metadata.json").read_text())
    require(metadata.get("distribution") == channel and metadata["target"] == "tauri"
            and metadata["version"] == version and metadata["profile"] == "store"
            and metadata["gitSha"] in (commit, commit[:12]), "Wrong or stale frontend metadata")
    require((dist / "index.html").is_file(), "No built frontend")
    return tree_digest(dist)


def evidence_item(record, root):
    require(isinstance(record, dict) and record.get("status") in {"PASS", "FAIL"},
            "Expected explicit PASS or FAIL")
    path = (root / record["file"]).resolve()
    require(root in path.parents and path.is_file() and path.stat().st_size > 0
            and digest(path) == record["sha256"], "Missing or changed evidence file")
    require(record["status"] == "PASS", "Recorded check failed")
    return {"file": record["file"], "sha256": record["sha256"]}


def report(args):
    channel = args.channel
    ios = channel == "ios-app-store"
    checks = []
    tools = {}
    identity = {"distribution": channel, "configuration": "release", "profile": "store",
                "architecture": "arm64", "commit": None, "policySHA256": None,
                "artifactSHA256": None, "frontendSHA256": None, "archiveSHA256": None}

    def check(name, fn):
        try:
            evidence = fn()
            checks.append({"check": name, "status": "PASS", "evidence": evidence})
            return evidence
        except (Missing, FileNotFoundError) as error:
            outcome = "UNVERIFIED"
            detail = str(error) if isinstance(error, Missing) else f"Missing {Path(error.filename).name}"
        except Exception as error:
            outcome = "FAIL"
            detail = str(error) if type(error) is ValueError else type(error).__name__
        checks.append({"check": name, "status": outcome, "evidence": detail})
        return None

    def clean():
        require(not run("git", "status", "--porcelain", "--untracked-files=normal").strip(),
                "Use a clean release checkout for final verification")
        return "git status --porcelain"

    def package():
        if not args.artifact:
            raise Missing("Supply --artifact with the release file")
        require(args.artifact.suffix == (".ipa" if ios else ".aab"), "Wrong artifact type")
        return digest(args.artifact)

    def archive():
        if not args.archive or not args.archive.is_dir():
            raise Missing("Supply --archive with the corresponding XCArchive")
        require(args.archive.suffix == ".xcarchive", "Wrong archive type")
        return tree_digest(args.archive)

    commands = {"node": ["node", "--version"], "rustc": ["rustc", "--version"],
                "tauri": [ROOT / "node_modules/.bin/tauri", "--version"]}
    if ios:
        commands["xcodebuild"] = ["xcodebuild", "-version"]
    else:
        commands["java"] = ["java", "--version"]
    for key, cmd in commands.items():
        tools[key] = check(key, lambda: run(*cmd).decode().strip().splitlines()[0])
    if not ios:
        tools["bundletool"] = check("bundletool", lambda: bundletool("version").decode().strip())
    identity["commit"] = check("revision", lambda: run("git", "rev-parse", "HEAD").decode().strip())
    identity["policySHA256"] = check("policy-version", lambda: digest(POLICY))
    version = check("merged-config", lambda: config(channel))
    identity["frontendSHA256"] = check("frontend", lambda: frontend(channel, version, identity["commit"]))
    identity["artifactSHA256"] = check("artifact", package)
    if not ios:
        merged_manifest = TAURI / "gen/android/app/build/intermediates/merged_manifest/universalRelease/processUniversalReleaseMainManifest/AndroidManifest.xml"
        check("gradle-merged-manifest", lambda: manifest(merged_manifest.read_bytes(), version))
    if ios:
        identity["archiveSHA256"] = check("archive", archive)
        if identity["archiveSHA256"]:
            original = check("archive-app", lambda: apple_app(args.archive / "Products/Applications", version))
        if identity["artifactSHA256"]:
            exported = check("ipa", lambda: ipa_package(args.artifact, version))
            if identity["archiveSHA256"] and exported and original:
                check("archive-version", lambda: compare_builds(original, exported))
    elif identity["artifactSHA256"]:
        check("upload-certificate", lambda: signing(args.artifact))
        check("bundle", lambda: play_package(args.artifact, version))
        check("derived-apk", lambda: derived_apk(args.artifact, version))
    if identity["artifactSHA256"]:
        check("artifact-stability", lambda: stable(args.artifact, identity["artifactSHA256"]))

    inspection_passed = all(row["status"] == "PASS" for row in checks)
    check("clean-source", clean)
    records = {}
    if args.evidence:
        def load():
            data = json.loads(args.evidence.read_text())
            require(data["identity"] == identity and identity["artifactSHA256"],
                    "Evidence identity mismatch or missing artifact")
            require(isinstance(data["checks"], dict), "Invalid evidence format")
            records.update(data["checks"])
            return digest(args.evidence)
        check("evidence-binding", load)
    required = ["source-policy-tests", "dependency-licenses", "compiled-commands", "packaged-frontend",
                "security-privacy", "functional-regressions", "migration", "device-accessibility",
                "signing-and-version", "manual-submission", "manual-legal-and-disclosures"]
    required += ["iphone", "ipad", "extension", "xcode-privacy"] if ios else ["android", "play-delivered-splits"]
    for name in required:
        if name in records:
            check(name, lambda: evidence_item(records[name], args.evidence.parent))
        else:
            status = "MANUAL_REVIEW_REQUIRED" if name.startswith("manual-") else "UNVERIFIED"
            checks.append({"check": name, "status": status, "evidence": "Provide candidate-bound evidence"})
    blockers = [row for row in checks if row["status"] != "PASS"]
    status = next((s for s in ("FAIL", "UNVERIFIED", "MANUAL_REVIEW_REQUIRED")
                   if any(row["status"] == s for row in blockers)), "PASS")
    data = {"identity": identity, "tools": tools, "checks": checks, "status": status,
            "blockers": [row["check"] for row in blockers],
            "generated": datetime.now(timezone.utc).isoformat()}
    args.out.mkdir(exist_ok=True, parents=True)
    output = args.out / channel
    output.with_suffix(".json").write_text(json.dumps(data, indent=2) + "\n")
    lines = [f"# {channel} qualification — {status}", "", "Engineering evidence only. Store review remains separate.", ""]
    lines.extend(f"* {name} — {value}" for name, value in identity.items())
    lines += ["", "## Checks", ""]
    for row in checks:
        lines.append(f"* {row['status']} — {row['check']} — {json.dumps(row['evidence'])}")
    output.with_suffix(".md").write_text("\n".join(lines) + "\n")
    print(f"{channel} {status} — {output}.json ({len(blockers)} blockers)")
    return inspection_passed if args.inspect else status == "PASS"


def compare_builds(original, exported):
    for target in ("app", "extension"):
        require(original[target]["build"] == exported[target]["build"]
                and original[target]["frameworks"] == exported[target]["frameworks"],
                "Archive and IPA metadata differ")
    return "Build numbers and linked frameworks match"


def stable(path, expected):
    require(digest(path) == expected, "Artifact changed during inspection")
    return expected


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("channel", choices=["ios-app-store", "android-play"])
    parser.add_argument("--artifact", type=lambda p: Path(p).resolve())
    parser.add_argument("--archive", type=lambda p: Path(p).resolve())
    parser.add_argument("--out", type=Path, default=TAURI / "target/store-qualification")
    parser.add_argument("--evidence", type=lambda p: Path(p).resolve())
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--preflight", action="store_true")
    mode.add_argument("--inspect", action="store_true", help="Build-stage exit code only. Report still lists all gaps.")
    args = parser.parse_args()
    if args.preflight:
        try:
            preflight(args.channel)
        except Exception as error:
            parser.error(str(error))
    else:
        raise SystemExit(0 if report(args) else 1)
