## 1. Fix and verification
- [x] 1.1 Reproduce in the actual lesson dialog.
- [x] 1.2 Fix lesson width without regressing responsive layouts.
- [x] 1.3 Run the browser and type checks.
- [x] 1.4 Build, verify and install the corrected AppImage.

The regression opens the real plan editor and clicks its Start lesson toolbar action. It verifies the inner frame width against the dialog, whole-word heading layout, a visible reasoning box, and no horizontal overflow at 390, 1366, and 1920 px. The regression harness supplies a correctly shaped empty study-trail response.
- [x] Verify focus entry, keyboard containment, restoration, and nested drawer dismissal via Escape and the app Back dispatcher at phone width.
