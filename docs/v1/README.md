# BLUEWATER v1.0.0 • Local release checks

[Open the screenshot panel](panel.html) · [Play the 18-second recording](gameplay.mp4) · [Read the recorded values](summary.json) · [Launch instructions](../../README.md)

## Requirements audit

This release preserves the Phase 13 gameplay engine. The audit covered the [technical specification](../TECH_SPEC.md), the [phase record](../PHASE_STATUS.md), the 17 earlier checkpoints from `ed2a32f` through `23ed440`, the capture and replay data, and both [Phase 12](../phase-12/REPORT.md) and [Phase 13](../phase-13/README.md) hardware reports. The release adds a Windows loopback launcher, a clear direct-file message, source packaging, credits, and browser checks. No runtime service, external music, account or publication is involved.

| Requirement | Implementation and evidence |
| --- | --- |
| Ocean and breaking crests | Shared seeded analytic swells, displaced clipmap, explicit traveling curl, separate lift and hazard regions. [GPU comparison](../phase-02/checks.json) and [wall](../phase-13/B-wall.jpg). |
| Powerboat and controls | Original [S76](../../assets/boat/LICENSES.md), dynamic Rapier hull, ten probes, planing, trim, steering, real airborne state, reentry and recovery. [Carve](../phase-13/C-carve.jpg) and [flight](../phase-13/D-flight.jpg). |
| Three playable modes | [Start screen](start.jpg), [live challenge](challenge.jpg), [gate](gate.jpg). Prior complete tests covered the 120-second challenge, loss and all three eight-gate paths. [Replays](../phase-13/play/wave.json). |
| Wake, foam and spray | Surface-coupled stern history, contact and crest emitters, pooled droplets and mist. [Reentry](../phase-13/E-impact.jpg). |
| Cameras, world and HUD | Chase, low chase, helm and orbit. Three streamed island groups, collision proxies, buoy route, landmark navigation and a north-up chart. [Streaming checks](../phase-08/world.json). |
| Water and sky settings | Calm, Swell and Big Wave plus storm conditions. Daylight, sunset and storm transitions preserve the simulation clock. [Atmosphere checks](../phase-09/live.json). |
| Sound and accessibility | User-activated Web Audio, speed and RPM response, impacts, spatial coast and weather, mute, six gain controls, reduced motion, sound and flashes. [Impact timings](../phase-13/recording.json). |
| Settings and recovery | Versioned local saves, keyboard menus, pause, reset, recovery and WebGL2 fallback. [Prior regression evidence](../phase-13/README.md). |
| Performance | Three quality profiles and adaptive rendering. [Measurements](../phase-13/metrics.csv) and [ten-minute soak](../phase-13/soak.json) on the RTX 3050 A. |

## Build and local verification

The production build and 101 tests passed on Windows. The Vite size warning is expected for the shared graphics code and bundled Rapier WASM. The renderer and ride bundles retain the Phase 13 identifiers. The long timing runs predate the packaging changes. Their frame rates are evidence for those test conditions only. Occasional slow frames remain, including four intervals over 100 ms in the latest ten-minute soak.

The [release check](../../tools/release/check.mjs) opened the root page and drove the actual boat in Chrome. It blocked service workers and denied nonlocal requests from the start. After loading the diagnostic instrumentation on the same build and starting sound, it set the browser context offline, including local HTTP. Real keyboard and mouse actions exercised acceleration, steering in both directions, brake then reverse, the four cameras, mute, pause, resume, reset, the challenge countdown and score, and a validated trial gate. It checked that restart cleared the score and wake and that audio used one graph. There were zero external request attempts, failed loads, console errors or uncaught exceptions. This is an application-level network test. The Windows network adapter stayed enabled.

The v1 recording comes from the running 1440 × 810 Balanced game canvas and its 48 kHz stereo Web Audio mix. The recorder starts with a short idle warmup, then a reset, throttle, a right turn and live camera changes. Only the encoder warmup was trimmed. The exported file measured −14.2 LUFS and −2.4 dBTP. The run logged seven water contacts classified as landings and six landing cues. A separate cue requires sufficient impact. The clip shows clean canvas output. The new HUD captures are from the corresponding interactive browser checks. Other panel frames are marked by their links to the earlier seeded review. No reference footage or generated trailer frames are included.

## Inventory and limits

The [notices](../../public/NOTICES.txt) and license texts in `public/licenses` are also in the compiled site. The [boat](../../assets/boat/LICENSES.md) and [environment](../../assets/environment/LICENSES.md) manifests document all files under `assets`. The remaining visual surfaces and audio are synthesized locally. The project does not grant a public distribution license.

Use the supplied launcher for the game. The panel can be opened directly. Settings and best scores are isolated per browser and address. The local launcher is unsigned, and device-specific browser policies may restrict execution or graphics. No visual parity, fixed frame rate, permanent memory bound or physical speaker calibration is claimed.
