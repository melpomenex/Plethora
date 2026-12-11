## 1. Implementation
- [x] Reuse original PDF region capture with bounded crop and explicit preview.
- [x] Enforce destination and source policy; validate result and render accessible original-image callouts.

## 2. Verification
- [x] Cover crop geometry, validation, transport/privacy and visible reader flow.
- [x] Run strict OpenSpec validation.

## Manual test
- Open the ACS ChemMatters coffee PDF in the original PDF view and find the side-by-side brain-cell illustration on page 1.
- In the PDF toolbar, select **Explain figure** (frame icon, near OCR). Drag around the panels and caption, then select **Preview selected figure**. Check that the preview contains only the selected area.
- Choose a configured vision-capable model if necessary. Remote models display the destination and possible charge; select **Send crop and explain**. For a local model, select **Explain figure**.
- Verify that the picture isn't redrawn, numbered arrows match the list beneath **AI interpretation**, and hiding arrows restores the unobstructed source. Close with Escape. Repeat on an AI-excluded or Local-Only document using a remote model and verify that send is blocked.
