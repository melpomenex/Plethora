// Compiled into the Cargo build script, independent of the packaging wrapper.
use serde_json::Value;
use std::{env, fs, path::PathBuf};

fn json(path: &str) -> Value {
    println!("cargo:rerun-if-changed={path}");
    serde_json::from_slice(&fs::read(path).unwrap_or_else(|_| panic!("Missing {path}")))
        .expect("invalid distribution metadata")
}

pub fn configure() -> (&'static str, Vec<&'static str>) {
    for key in [
        "PLETHORA_DISTRIBUTION",
        "PLETHORA_BUILD_PROFILE",
        "TAURI_CONFIG",
    ] {
        println!("cargo:rerun-if-env-changed={key}");
    }
    let os = env::var("CARGO_CFG_TARGET_OS").unwrap();
    let release = env::var("PROFILE").unwrap() == "release";
    let channel = env::var("PLETHORA_DISTRIBUTION").unwrap_or_else(|_| {
        if os == "ios" && release {
            panic!("iOS release requires explicit distribution");
        }
        match env::var("PLETHORA_BUILD_PROFILE").as_deref() {
            Ok("sideload") if os == "android" => "android-sideload".into(),
            Ok("sideload") => os.clone(),
            _ => "development".into(),
        }
    });
    let policy = json("../policy/distribution.json");
    let row = &policy["channels"][&channel];
    let profile = env::var("PLETHORA_BUILD_PROFILE").unwrap_or_else(|_| "development".into());
    assert!(
        row["profile"] == profile && (row["os"] == "any" || row["os"] == os),
        "Distribution, OS and profile must agree"
    );
    let store = profile == "store";
    println!("cargo:rustc-check-cfg=cfg(plethora_store)");
    if os == "ios" && release {
        assert!(store, "iOS release requires store profile");
    }
    let mut active_cfgs = Vec::new();
    if store {
        active_cfgs.push("plethora_store");
        println!("cargo:rustc-cfg=plethora_store");
        let arch = env::var("CARGO_CFG_TARGET_ARCH").unwrap_or_default();
        assert!(release, "Store profile requires release build");
        assert!(
            matches!(os.as_str(), "ios" | "android"),
            "Store profile requires iOS or Android target"
        );
        assert!(
            matches!(arch.as_str(), "aarch64" | "arm"),
            "Store profile requires arm/arm64 device architecture"
        );
        assert!(
            env::var_os("CARGO_FEATURE_CUSTOM_PROTOCOL").is_some(),
            "Store profile requires custom-protocol"
        );
        assert!(
            env::var_os("CARGO_FEATURE_DEVTOOLS").is_none(),
            "Devtools forbidden in store profile"
        );
        assert!(env::var_os("CARGO_FEATURE_NATIVE_HEALTHKIT").is_none());
        assert!(env::var_os("CARGO_FEATURE_STARTUP_BENCH").is_none());
        let meta = json("../dist/plethora-build-metadata.json");
        let bundle_digest = meta["bundleDigest"].as_str().unwrap_or_default();
        let git_sha = meta["gitSha"].as_str().unwrap_or_default();
        assert!(
            meta["distribution"] == channel
                && meta["profile"] == profile
                && meta["target"] == "tauri"
                && meta["version"] == env!("CARGO_PKG_VERSION")
                && bundle_digest.len() == 64
                && bundle_digest.bytes().all(|b| b.is_ascii_hexdigit())
                && !git_sha.is_empty()
                && git_sha != "unknown",
            "Rebuild matching store frontend before compiling native code"
        );
        let overlay = json(&format!("tauri.{os}.conf.json"));
        let overrides: Value =
            serde_json::from_str(&env::var("TAURI_CONFIG").unwrap_or_else(|_| "{}".into()))
                .unwrap();
        for key in ["externalBin", "resources"] {
            let effective = overrides
                .pointer(&format!("/bundle/{key}"))
                .unwrap_or(&overlay["bundle"][key]);
            assert!(
                effective.as_array().is_some_and(Vec::is_empty),
                "Unexpected store {key}"
            );
        }
        for forbidden in [
            "/identifier",
            "/build/frontendDist",
            "/app/windows",
            "/plugins",
            "/app/security",
        ] {
            assert!(
                overrides.pointer(forbidden).is_none(),
                "Store {forbidden} override forbidden"
            );
        }
    }
    let grants = row["grants"]
        .as_array()
        .expect("missing distribution grants");
    for (grant, flag) in [
        ("desktopCli", "plethora_cli"),
        ("localMcp", "plethora_local_mcp"),
        ("remoteMcp", "plethora_remote_mcp"),
        ("apkInstall", "plethora_apk"),
    ] {
        println!("cargo:rustc-check-cfg=cfg({flag})");
        if grants.iter().any(|v| v == grant) {
            println!("cargo:rustc-cfg={flag}");
            active_cfgs.push(flag);
        }
    }

    // Build-specific ACLs live outside the checkout so simultaneous targets don't
    // rewrite each other's plugin permissions.
    let out = PathBuf::from(env::var_os("OUT_DIR").unwrap()).join("distribution-acl");
    fs::create_dir_all(&out).unwrap();
    for stale in fs::read_dir(&out).unwrap().flatten() {
        let p = stale.path();
        if p.extension().and_then(|v| v.to_str()) == Some("json") {
            let _ = fs::remove_file(p);
        }
    }
    println!("cargo:rerun-if-changed=capabilities");
    for file in fs::read_dir("capabilities").unwrap() {
        let file = file.unwrap();
        let path = file.path();
        if path.extension().and_then(|v| v.to_str()) != Some("json") {
            continue;
        }
        let mut cap = json(path.to_str().unwrap());
        cap["permissions"]
            .as_array_mut()
            .unwrap()
            .retain(|permission| {
                let raw = permission
                    .as_str()
                    .or_else(|| permission.get("identifier").and_then(|v| v.as_str()))
                    .unwrap_or_default();
                let name = raw.split(':').next().unwrap_or_default();
                if store && raw == "plethora-folder-import:allow-install-apk" {
                    return false;
                }
                match name {
                    "plethora-healthkit" => env::var_os("CARGO_FEATURE_NATIVE_HEALTHKIT").is_some(),
                    "updater" | "process" => !matches!(os.as_str(), "ios" | "android"),
                    "plethora-playbilling" | "plethora-storekit" | "shell" => !store,
                    _ => true,
                }
            });
        if store {
            cap.as_object_mut().unwrap().remove("remote");
        }
        fs::write(
            out.join(file.file_name()),
            serde_json::to_vec(&cap).unwrap(),
        )
        .unwrap();
    }
    (
        Box::leak(
            out.join("*.json")
                .to_string_lossy()
                .into_owned()
                .into_boxed_str(),
        ),
        active_cfgs,
    )
}
