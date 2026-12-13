//! OS keychain gating + keyring IO abstraction.
//!
//! The macOS/Windows/Linux keychain is **opt-in**. When disabled (the default),
//! the app never touches the OS keychain — it stores secrets in an
//! encrypted-on-disk fallback instead (see `ai_key_store.rs`,
//! `cloud::auth_store.rs`). This avoids the OS keychain unlock prompt that
//! blocks app startup for users who never configured a keychain password.
//!
//! Enable by setting the `PLETHORA_USE_KEYCHAIN=1` environment variable
//! (legacy `INCREMENTUM_USE_KEYCHAIN=1` still accepted) before launching the
//! app.
//!
//! All keychain access in the codebase MUST go through [`keychain_enabled`]
//! and the [`KeyringIo`] trait rather than reading the env var or constructing
//! `keyring::Entry` directly, so the gating stays consistent and tests can
//! substitute an in-memory keyring.

use std::sync::Arc;

/// Read an environment variable, falling back to its legacy `INCREMENTUM_*`
/// name for one release after the rebrand (env prefix `PLETHORA_*`).
pub fn env_or_legacy(name: &str) -> Option<String> {
    if let Ok(value) = std::env::var(name) {
        return Some(value);
    }
    let legacy = format!(
        "INCREMENTUM_{}",
        name.strip_prefix("PLETHORA_").unwrap_or(name)
    );
    std::env::var(&legacy).ok()
}

/// Test-only override so keychain read-through logic can be exercised
/// without mutating process environment variables (which would race other
/// parallel tests).
#[cfg(test)]
thread_local! {
    static TEST_FORCE_KEYRING: std::cell::Cell<bool> = const { std::cell::Cell::new(false) };
}

/// Returns `true` when running in an isolated reading-continuation preview
/// sandbox, which must never touch the OS keychain, sibling legacy data, or
/// production sync accounts.
pub fn isolated_preview_enabled() -> bool {
    std::env::var("PLETHORA_ISOLATED_PREVIEW").as_deref() == Ok("1")
}

/// Always enabled on native mobile. Desktop users explicitly opt into OS keychain use
/// via `PLETHORA_USE_KEYCHAIN=1` (legacy `INCREMENTUM_USE_KEYCHAIN=1`
/// accepted). Defaults to `false`. Always `false` in isolated preview mode.
pub fn keychain_enabled() -> bool {
    #[cfg(test)]
    {
        if TEST_FORCE_KEYRING.get() {
            return true;
        }
    }
    if isolated_preview_enabled() {
        return false;
    }
    cfg!(any(target_os = "ios", target_os = "android"))
        || env_or_legacy("PLETHORA_USE_KEYCHAIN").as_deref() == Some("1")
}

/// Force-enable the keychain path for the scope of a test on the current
/// thread. The guard restores the prior value when dropped, so one test cannot
/// opt later tests into the operating system keychain.
#[cfg(test)]
pub fn force_keyring_for_tests() -> TestKeyringOverride {
    let previous = TEST_FORCE_KEYRING.replace(true);
    TestKeyringOverride { previous }
}

#[cfg(test)]
pub struct TestKeyringOverride {
    previous: bool,
}

#[cfg(test)]
impl Drop for TestKeyringOverride {
    fn drop(&mut self) {
        TEST_FORCE_KEYRING.set(self.previous);
    }
}

#[cfg(test)]
mod tests {
    use super::{force_keyring_for_tests, TEST_FORCE_KEYRING};

    #[test]
    fn test_keyring_override_is_scoped_and_restored() {
        assert!(!TEST_FORCE_KEYRING.get());
        {
            let _override = force_keyring_for_tests();
            assert!(TEST_FORCE_KEYRING.get());
        }
        assert!(!TEST_FORCE_KEYRING.get());
    }
}

/// The OS keychain operations the secret stores need, behind a trait so unit
/// tests can run against an in-memory fake instead of the real keychain.
pub trait KeyringIo: Send + Sync {
    fn set(&self, service: &str, username: &str, value: &str) -> Result<(), String>;
    fn get(&self, service: &str, username: &str) -> Result<String, String>;
    fn delete(&self, service: &str, username: &str) -> Result<(), String>;
}

/// Real OS keychain backend (`keyring` crate).
pub struct OsKeyring;

/// Android's keyring crate default backend lacks persistent Keystore storage.
/// Keep missing entries distinct from an unavailable or locked vault.
pub fn credential_io(
    service: &str,
    username: &str,
    operation: &str,
    value: Option<&str>,
) -> Result<Option<String>, String> {
    #[cfg(target_os = "android")]
    {
        plethora_credential_vault::access(service, username, operation, value)
    }
    #[cfg(not(target_os = "android"))]
    {
        let entry = keyring::Entry::new(service, username)
            .map_err(|_| "Credential storage unavailable")?;
        let result = match operation {
            "get" => entry.get_password().map(Some),
            "set" => entry.set_password(value.ok_or("Missing credential")?).map(|_| None),
            "clear" => entry.delete_credential().map(|_| None),
            _ => return Err("Invalid credential operation".into()),
        };
        match result {
            Ok(value) => Ok(value),
            Err(keyring::Error::NoEntry) if operation != "set" => Ok(None),
            Err(_) => Err("Credential storage operation failed".into()),
        }
    }
}

impl KeyringIo for OsKeyring {
    fn set(&self, service: &str, username: &str, value: &str) -> Result<(), String> {
        credential_io(service, username, "set", Some(value)).map(|_| ())
    }

    fn get(&self, service: &str, username: &str) -> Result<String, String> {
        credential_io(service, username, "get", None)?
            .ok_or_else(|| "keyring get: No matching entry found in secure storage".into())
    }

    fn delete(&self, service: &str, username: &str) -> Result<(), String> {
        credential_io(service, username, "clear", None).map(|_| ())
    }
}

/// In-memory keyring for tests. Records every (service, username) write.
#[cfg(test)]
pub mod testing {
    use super::KeyringIo;
    use std::collections::BTreeMap;
    use std::sync::Mutex;

    #[derive(Default)]
    pub struct MemoryKeyring {
        entries: Mutex<BTreeMap<(String, String), String>>,
    }

    impl MemoryKeyring {
        pub fn new() -> std::sync::Arc<Self> {
            std::sync::Arc::new(Self::default())
        }

        pub fn seed(&self, service: &str, username: &str, value: &str) {
            self.entries.lock().unwrap().insert(
                (service.to_string(), username.to_string()),
                value.to_string(),
            );
        }

        pub fn contains(&self, service: &str, username: &str) -> bool {
            self.entries
                .lock()
                .unwrap()
                .contains_key(&(service.to_string(), username.to_string()))
        }
    }

    impl KeyringIo for MemoryKeyring {
        fn set(&self, service: &str, username: &str, value: &str) -> Result<(), String> {
            self.entries.lock().unwrap().insert(
                (service.to_string(), username.to_string()),
                value.to_string(),
            );
            Ok(())
        }

        fn get(&self, service: &str, username: &str) -> Result<String, String> {
            self.entries
                .lock()
                .unwrap()
                .get(&(service.to_string(), username.to_string()))
                .cloned()
                .ok_or_else(|| "keyring get: not found".to_string())
        }

        fn delete(&self, service: &str, username: &str) -> Result<(), String> {
            self.entries
                .lock()
                .unwrap()
                .remove(&(service.to_string(), username.to_string()));
            Ok(())
        }
    }
}

/// Convenience alias for the shared keyring backend handle.
pub type SharedKeyring = Arc<dyn KeyringIo>;
