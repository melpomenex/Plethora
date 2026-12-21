# Spatial lab

With the root npm dependencies installed and Node 26, run `npm run dev:visual-3d` and visit http://127.0.0.1:5273. Keep the development server on loopback. Explore the structured scene gallery or supply a diagram to preview. Use `npm run visual3d:test` for the renderer and mock provider tests. Browser tests require Chromium, configurable through `PLETHORA_TEST_CHROMIUM`.

Hosted generation can send prompts and images to the selected provider and may incur charges. Use synthetic prompts, review the payload before sending and enter only your own provider credentials. Treat saved comparisons, screenshots and exported reports as private.

## Optional Dust experiment

The sandbox requires Linux x86-64, user namespaces, Bubblewrap with --disable-userns, a C compiler, libseccomp headers, system graphics libraries, Socket Firewall and uv. As a non-root user run `npm run visual3d:dust:setup` to install a pinned Python runtime and geometry libraries under ~/.cache/plethora-dust. Check isolation with `npm run visual3d:dust:doctor`. Never execute model-generated programs outside the sandbox. Model weights are separate.

Select a loopback model server you control. Additional trusted local API bases can be explicitly enabled with DUST_ENDPOINTS. Review the forwarding policy of any server you choose. Vision review is optional and requires DUST_VISION_ENDPOINTS. Keep credentials out of URLs and prompts. Records are stored in browser IndexedDB and can be deleted in the gallery.
