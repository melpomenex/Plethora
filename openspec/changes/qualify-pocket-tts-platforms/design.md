## Decisions

- Gate the official desktop artifact by OS, architecture and the x86-64-v3 feature requirements. Verify each supported package with its real executable. Report missing distribution coverage, including macOS Gatekeeper requirements.
- Expose CPU f32 and upstream int8 with an automatic recommendation based on supported platform, model, CPU resources and memory evidence. Pass bounded `RAYON_NUM_THREADS` only when the user overrides defaults. Keep explicit model choices and distinguish playback speed from synthesis.
- Direct mobile integration requires a statically packaged Rust library or a maintained mobile inference runtime with compatible operators, models and voice states. Test Android NDK and iOS FFI viability and preserve current mobile speech while support is unverified. Do not dynamically execute desktop artifacts on mobile.
- Run a small real-inference test suite independently of normal CI. The benchmark harness records runtime release, weights, workload, threads, quantization, timing, size, peak memory and output health under identical conditions. Report unmeasured platforms and metrics explicitly.
- Depends on the runtime, catalog and narration changes. Reconcile superseded requirements and close tasks only with implementation evidence.

## Risks

Upstream throughput numbers come from different machines and cannot substantiate a Plethora speedup. Model quality and mobile compatibility need per-model qualification. Packaging smoke tests must preserve unrelated native sidecars.
