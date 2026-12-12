## 1. Development and qualification
- [x] Stage an isolated Antigravity CLI session and provider model/effort discovery behind a disabled-by-default preview flag.
- [x] Add independent chat/diagram roles and model/effort controls in AI Settings.
- [x] Test no-tool and no-fallback behavior, cancellation, thought vs visible output, and responsive controls.
- [ ] Qualify the existing Google sign-in inside the isolated session without exposing the desktop bus or unrelated keyring entries. The current sandbox cannot access this desktop’s cached Antigravity authorization.
- [ ] Package the local Linux AppImage and verify clean startup after authentication qualification.
- [ ] Qualify a live signed-in CLI turn before claiming live generation works.
