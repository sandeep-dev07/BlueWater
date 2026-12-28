# BLUEWATER — Big Wave Run

## Scope

Phase 00 established the browser graphics check and repeatable timing baseline. The following requirements guide development. See [Phase status](PHASE_STATUS.md) for the current playable build, measured results and outstanding limits.

BLUEWATER is a local single-player desktop game for Windows. Serve a static build over localhost with no accounts, telemetry, paid assets, paid services or publishing. Use original code and art. [Leo's demo](https://x.com/Leo_Elory/status/2135137966590984366) is a visual reference. [Wave Ride](https://github.com/StarKnightt/wave-ride) is a technical reference. No code or assets from either were incorporated. Retain applicable notices and document any future licensed adaptations.

## Player and presentation

The player pilots a detailed 7–8 m V-hull powerboat on moving water. Use a low, stable chase camera, a helm view and a drone view. Show translucent backlit emerald crests, reflective deep water, fine ripples, natural sun and sky, horizon haze, a curved wake, whitewater and windblown spray. Keep water out of the deck except for intentional splashes. Give the hull real geometry, a cockpit, glass, fittings and an animated motor.

Prioritize a controllable boat on a convincing ocean before adding streamed islands. Throttle, steering, braking through neutral into reverse and trim must work independently of camera movement. Support free exploration, timed big-wave survival with scoring for clean turns and landings, and a numbered buoy time trial. Keep speed, heading, distance, minimap and mode information legible. Pause and clear input on focus loss.

## Rendering and simulation

Use strict TypeScript, Vite, pnpm and Three.js WebGPURenderer with TSL. Keep a reduced WebGL2 path. Inspect the active backend after initialization. Handle device loss by suspending work, invalidating samples and offering reinitialization. Revisit Rapier 3D WASM during collision work.

- Advance input, wave sampling, marine forces, collisions and rules on a fixed 120 Hz clock. Cap catch-up work and interpolate poses for display. Validate a 60 Hz fallback separately if needed. Never couple scoring or input to render rate.
- Feed CPU and GPU the same world coordinates, seed, time, directions, wavelengths, phases, amplitudes and frequencies for 4–8 major waves. Use metres, seconds, kilograms and radians. Compare heights and normals at matched positions and times. Limit shader-only detail to visual ripples.
- Return surface height, normal, velocity, foam and steepness from the CPU sampler. Start with 20–70 m wavelengths and 1–6 m wave heights. Use stitched, camera-centred levels of detail. Model overhanging lips with separate traveling geometry and physical hazard regions.
- Distribute 8–12 buoyancy samples along the hull. Apply bounded buoyancy, water-relative drag, damping, thrust and planing forces at their contact points. Allow natural launches, gravity in the air, bounded re-entry impulses, capsize and recovery. Attach wake and spray to actual surface contact and impacts.

## Graphics budgets

The acceptance machine is a Windows RTX 3050 A laptop with 4 GB VRAM. Keep the HUD at display resolution. These starting budgets apply to a 1920 × 1080 viewport. See the [Phase 12 hardware measurements](phase-12/REPORT.md).

| Preset | Internal rendering | Initial effects budget | Frame goal |
| --- | --- | --- | --- |
| Safe | 1056 × 594 to 1280 × 720 | 3 levels, 800 spray particles, shadows off | ≥30 fps, p95 ≤33.3 ms |
| Balanced | Start at 1440 × 810, adapt within 0.67–0.75 of display | 4 levels, 2,000 spray particles, 768 shadow | 45–60 fps median, p95 ≤22.2 ms if practical |
| High | 1440 × 810 to 1728 × 972 | 4 levels, 4,000 spray particles, 1024 shadow | ≥45 fps preferred |

Track ≤1.2 GB GPU resources on Balanced and ≤1.6 GB on High. Start Balanced at ≤150 draw calls, 200–350k visible triangles, 4–6 ms CPU work and 13–16 ms GPU work. Measure actual intervals. Reduce secondary effects, distant detail and resolution before wave motion, hull shape or responsiveness. After 2 s consistently slow, lower scale in 0.05 steps. Restore only after 8 s of headroom. Reserve film settings for offline captures.

Benchmark a repeatable 10-minute gameplay run on AC power, recording active adapter, preset, render scale, frame percentiles, 1% lows, CPU and GPU measurements where available, and memory trends. The Phase 00 canvas measures only a calibration draw.

## Sound

Start Web Audio on user interaction. Use original procedural engine RPM and load layers, impact and hull slap transients, wake, wind, surf, weather, spatial environmental cues and UI feedback. Drive effects from simulation events. Support pause, mute, independent volume controls, pooled voices, smooth ramps and limiting to a target peak ≤−1 dBFS. Budget ≤64 MB of active audio memory. Leave music off by default.
