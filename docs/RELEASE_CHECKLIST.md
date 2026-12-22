# Plethora Open-Source Release Checklist

Pre-release verification checklist for public open-source releases of Plethora.

---

## 1. Identity & Build Target Configuration
- [ ] **Bundle IDs & Application Identifiers**:
  - iOS / macOS: `com.plethora.app`
  - Android: `com.plethora.app`
- [ ] **Version Alignment**:
  - `package.json`, `src-tauri/Cargo.toml`, and `src-tauri/tauri.conf.json` share identical `version`.
  - Android `versionCode` monotonically incremented when building mobile artifacts.
- [ ] **Store Build Flags**:
  - `REQUEST_INSTALL_PACKAGES` stripped from store Android builds.
  - Sideload self-updater disabled in store builds; platform stores manage binary updates.

---

## 2. Privacy, Security & Licensing
- [ ] Confirm no secrets, `.env*` files, local filesystem paths, device serials, or private network addresses are tracked.
- [ ] Verify `NOTICE` and `docs/THIRD_PARTY_NOTICES.md` (including GPLv3 notices for bundled FFmpeg / GStreamer components) are current and included in release artifacts.
- [ ] Verify local-first reading, highlighting, offline search, and spaced repetition review work completely offline without accounts.

---

## 3. Pre-Release Smoke Verification
- [ ] Desktop smoke test (Linux / macOS / Windows as applicable).
- [ ] Mobile smoke test on Android / iOS when shipping mobile artifacts.
- [ ] Offline airplane-mode reader and card review verification.
- [ ] All automated checks green (`npm run test:run`, `cargo test`, `npm run bench:check`, `npm run build:check`, `npm run test:scripts`).
