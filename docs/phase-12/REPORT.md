# Phase 12 · RTX 3050 A performance

**Use Auto · Balanced at 1080p.** The measured scenes stayed at 1440 × 810 internally with a full-resolution HUD. The worst p95 frame interval was 13.9 ms against the 22.2 ms target. Safe is the fallback for reduced headroom. High renders at 1728 × 972 on this display.

[Per-scene and per-minute measurements](metrics.csv) · [Continuous runs](soak.json) · [Input trace](../../tools/bench/perfTrace.js) · [Runner](../../tools/bench/perf.mjs)

## Machine and test conditions

- Windows 11 Home Single Language, build 26300. AMD Ryzen 5 7235HS, four cores and eight logical processors. Windows reported 11.69 GiB usable RAM.
- The display was set to 1920 × 1080 at 144 Hz with the Windows Balanced power plan. The initial runs were on AC with 100% charge. After an interruption, Windows reported the laptop back on AC and charging at 33% before the remaining runs. Power plan and driver settings were left unchanged.
- NVIDIA GeForce RTX 3050 A Laptop GPU, 4,094 MiB reported by NVIDIA. Driver 617.80 was installed and working. NVIDIA lists [a newer Windows release](https://www.nvidia.com/download/driverResults.aspx/289069/en-us/1000/). These results apply to 617.80. The newer driver was not installed or tested.
- Production Vite build on localhost. Playwright opened a fresh headless Chrome 159.0.8154.113 session for each profile at a 1920 × 1080 CSS viewport and device pixel ratio 1. Chrome reported WebGPU hardware on NVIDIA Lovelace. The browser GPU process identified the RTX 3050 A. The runner rejects unverified, software or non-NVIDIA rendering. Headless frame delivery can differ from a foreground window, particularly under other desktop load.
- Live Free Ride simulation, 120 Hz fixed steps, real rendering and HUD, Web Audio unlocked by clicking Free Ride. World seed `0x5ea76`, wave seed `0xb10e`. No FPS cap override or synthetic time dilation. The trace sets controls before each simulation tick. The benchmark never substitutes prerecorded poses for motion.

## Before and after

Each row covers seven scenes. Median FPS is shown as the range of the seven scene medians. The low is the weakest scene's 1% low. p95 and p99 are the largest corresponding scene values. CPU, GPU, draw and triangle columns average the scene means equally. The reference build is the instrumented checkpoint `e0d394f`.

| Build | Profile | Median FPS range | 1% low FPS | p95 ms | p99 ms | CPU ms | GPU ms | Draws | Triangles |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Before | Safe | 142.9 | 38.9 | 14.2 | 21.2 | 5.85 | 1.44 | 76 | 165,988 |
| After | Safe | 144.9 | 111.9 | 7.1 | 7.2 | 3.14 | 1.60 | 55 | 159,011 |
| Before | Balanced | 71.9–142.9 | 12.6 | 21.0 | 27.9 | 9.43 | 6.41 | 136 | 323,814 |
| After | Balanced | 142.9–144.9 | 62.6 | 13.9 | 14.1 | 5.13 | 4.15 | 77 | 314,581 |
| Before | High | 48.3–72.5 | 24.0 | 27.8 | 34.7 | 12.93 | 8.48 | 137 | 452,898 |
| After | High | 142.9–144.9 | 49.4 | 13.9 | 14.4 | 5.65 | 4.53 | 77 | 441,420 |

Balanced's baseline island transit included a 215.1 ms frame. The baseline recorded six intervals over 50 ms across the three profiles and 31 discarded catch-up ticks during the measured windows. The optimized short runs had none of either. The CSV separates warm-up drops. Frame intervals near the display cadence often round to 6.9 or 7.0 ms, producing medians near 145 or 143 FPS. Those values do not imply the panel exceeds 144 Hz.

The two passes took place at different times. Safe and Balanced baseline data survived an interruption, and High was measured again on the unchanged baseline before optimization. GPU clocks, temperature and other desktop activity varied. For example, the High pass averaged about 1,851 MHz before and 2,527 MHz after. The draw-count reduction is directly attributable to the draw list. Treat differences in elapsed times as observations on this laptop. Safe GPU time increased slightly.

### Memory and utilization

MiB use binary units. Texture, geometry and total are independent peak estimates from Three.js during the short scenes. Geometry includes active vertex and index attributes. Total includes other tracked resources. NVIDIA dedicated memory is the peak for the entire adapter, including Windows, the browser and other processes. It cannot be assigned to the game alone.

| Build | Profile | Texture MiB | Geometry MiB | Total tracked MiB | Dedicated MiB | GPU utilization |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Before | Safe | 25.17 | 4.64 | 29.97 | 2,374 | 37.7% |
| After | Safe | 25.17 | 4.51 | 29.84 | 1,893 | 36.5% |
| Before | Balanced | 33.15 | 8.03 | 41.36 | 2,370 | 36.1% |
| After | Balanced | 31.40 | 7.81 | 39.38 | 1,928 | 36.0% |
| Before | High | 47.34 | 10.78 | 58.30 | 2,159 | 32.3% |
| After | High | 41.33 | 10.51 | 52.00 | 2,038 | 39.6% |

### Scenarios

Each short scene runs for 1,200 simulation ticks. The first two seconds allow the camera and effects to settle. Measurements cover the next eight seconds. Each profile starts from the same sea, position and tick schedule. Results were checked against the other profiles and the baseline at tick 1,200 to the stored precision of 0.0001 m.

| Scene | Route |
| --- | --- |
| Calm harbor | Start on the approach to the existing Emerald Cay buoy channel. Accelerate, brake and coast. |
| Face | Power from the open-water spawn toward the advancing Big Wave shoulder. |
| Spume | Boost into the breaker with the low chase camera. The trace produced two landings in each measured window. |
| Island | Pass Cape Sol under boost from the eastern approach. |
| Storm | Start in established heavy weather and boost into the waves. |
| Cockpit | Replay the face trace at the helm socket. |
| Drone | Orbit the live boat and steer right for one second. |

### What changed

- Batch compatible fixed opaque S76 primitives once per load by material and shadow participation. Retain separate glass, transformed geometry, steering wheel, motor, rudder, propeller and camera sockets. The inspector retains the original model hierarchy.
- Cap High at 0.90 of the viewport. Balanced starts at 0.75 and can drop to 0.67. The shadow map uses 768 pixels per side on Balanced and 1024 on High. Safe keeps shadows disabled. The existing reflection uses a static environment and analytical sky. There is no separate per-frame scene reflection or refraction render to throttle.
- Reduce only the outer fog strip from 24 to 18 cells. Preserve the 1,650 m horizon, all shared ring edges, close displacement, color, physical contact sampling, controls and simulation.
- Skip dry rain draws after warm-up, cull tiny droplets before shading and reuse the existing particle pools. Clip each wake stamp to the covered disc and skip pixels where it cannot raise the density. Keep the existing local material atlas and instanced vegetation.
- Require two consecutive slow one-second windows to lower internal scale by 0.05, clamped at the preset floor. Require eight consecutive fast windows with at least 20% headroom to raise it again. The actual output resolution is also capped by the 1080p viewport budget.

## Sustained workload

Each profile has one continuous ride of 72,000 physics steps. The trace holds throttle, applies boost for 32 seconds per minute and alternates daylight and storm. The camera switches through chase, helm, orbit and close chase while the boat travels past the islands and offshore. The clock and boat stay live across all ten one-minute windows. Every minute records the boat position, camera, sea state, wake impacts, memory and rendering counters. The report compares endpoints across profiles, checks for a single active audio graph and checks that tracked resources do not grow between minutes six and ten. The final three snapshots must also agree.

### Ten-minute results

| Profile | Frames | Mean FPS | Median FPS | 1% low FPS | p95 ms | p99 ms | Worst ms | Dropped ticks |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Safe | 86,322 | 143.9 | 144.9 | 125.8 | 7.1 | 7.2 | 118.0 | 7 |
| Balanced | 86,223 | 143.7 | 144.9 | 116.0 | 7.1 | 7.2 | 34.5 | 0 |
| High | 84,730 | 141.2 | 144.9 | 71.0 | 7.1 | 13.9 | 28.0 | 0 |

| Profile | CPU ms | GPU ms | Draws | Triangles | Peak tracked MiB | End tracked MiB | Peak dedicated MiB | GPU use | Peak °C |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Safe | 2.64 | 1.86 | 49 | 122,037 | 29.12 | 27.32 | 1,600 | 43.2% | 41 |
| Balanced | 3.57 | 3.53 | 71 | 275,290 | 38.66 | 36.86 | 1,954 | 37.8% | 50 |
| High | 5.11 | 4.88 | 71 | 401,703 | 51.28 | 49.48 | 1,666 | 58.0% | 54 |

The FPS and interval figures use the full frame sample. CPU, GPU, draw count, triangles and utilization average the ten one-minute means. All three profiles completed 317 landings, matched at every minute and held their starting scale. No hangs or console errors were recorded. Each profile released offshore resources and the tracked bytes, geometry, texture, program, uniform buffer, collider and audio graph counts were unchanged at the final three checkpoints. This check covers tracked resources only. Neither whole-adapter VRAM nor JavaScript heap is a per-game allocation audit.

Safe met the p95 target, but four intervals exceeded 33.34 ms. Two exceeded 50 ms in minute nine. The worst was 118 ms. The longest measured CPU callback that minute was 8.6 ms and the longest sampled GPU pass was 4.65 ms. The trace cannot attribute the full delay. A strict 30 FPS minimum was not achieved. Balanced had no intervals over 50 ms. Its 1% low and the extra resolution make it the recommended profile for this configuration. The interrupted nine-minute Safe attempt was discarded and the full ten minutes rerun from tick zero.

## Edge fallback

Playwright hid WebGPU in Edge 159.0.4402.78. The active renderer reported NVIDIA WebGL2 through ANGLE Direct3D 11 on the RTX 3050 A. Both runs used Safe at 1280 × 720 internally. The same seven simulation endpoints matched Chrome. The WebGPU timing column is blank for Edge.

| WebGL2 pass | Worst 1% low FPS | Worst p95 ms | Longest frame ms | Dropped ticks in measured windows | Warm-up drops |
| --- | ---: | ---: | ---: | ---: | ---: |
| Initial | 17.2 | 14.8 | 395.8 | 39 | 114 |
| With first-frame completion checks | 137.0 | 7.1 | 7.7 | 0 | 2 |

The initial run included a hitch approaching the wave face. The fallback now uses a WebGL2 fence during preview and first-ride loading. It polls without blocking the UI and keeps the game clock stopped while waiting. It performs no synchronous readback in gameplay. The hitch did not recur on the second run. Caches and changing background load could also contribute to the difference. The WebGPU path was unchanged between these runs.

## Measurement definitions

A frame interval is the difference between successive browser animation timestamps. Median FPS is 1,000 divided by the median interval in milliseconds. The 1% low uses the mean interval of the slowest 1% of frames, rounded up to a whole frame. Percentiles use nearest ranks. CPU time is the wall time inside the frame callback through rendering submission, HUD and audio updates, excluding the statistics collector. It can include driver waits. The physics column covers the fixed-step loop and its effects. CPU and GPU measurements can overlap.

The runner samples asynchronous GPU pass timings approximately every fifteenth frame when the active device advertises `timestamp-query`. Only one result can be pending. Unsupported timings are blank. NVIDIA utilization, dedicated memory, power, graphics clock and temperature come from time-aligned `nvidia-smi` samples at 500 ms intervals. The CSV lists the sample counts and frames over 33.34, 50 and 100 ms. A discarded tick indicates the fixed-step catch-up cap intervened.

## Regression checks

The strict TypeScript and Vite build passed with the existing bundle-size warning. All 101 unit tests passed. The new checks compare the S76 before and after batching, including material coverage, bounds, joints and sockets. Simulated slow and fast windows exercised the two-second drop and eight-second recovery on every profile. In a separate Chrome browser check, injected slow frames lowered Balanced from 0.75 to 0.70. No scale changes occurred in the sustained rides.

On the final production build, device loss, WebGL2 fallback, offline play, quality switching, resize and fullscreen passed. After ten restarts, the original 109 geometries, 16 textures, 34 programs, two colliders, one audio graph and 29,600,256 tracked bytes were still present. Listener counts remained at 24 on window, four on document and five on the canvas.

## Reproduce locally

Use the Windows project setup in the [README](../../README.md). The performance commands launch and close their own Vite preview server on localhost port 4173. Close other benchmarks first and keep the laptop on AC. Output goes to `test-results/perf/<tag>`. Runs with identical tags and profiles replace the corresponding local measurement files.

```powershell
.\tools\bench\conditions.ps1
pnpm install --frozen-lockfile
pnpm build
pnpm test --maxWorkers=4 --disableConsoleIntercept
pnpm perf --tag=after --profiles=balanced,safe,high
pnpm perf --tag=fallback-warmup --webgl --browser=msedge
pnpm perf --tag=after --soak --profiles=balanced,safe,high
node tools/bench/perfReport.mjs
```

For the separate player regression, run `pnpm preview`, then `pnpm player:check --preview` in a second terminal. Close the preview before running another performance pass.

For the original baseline, build an isolated checkout of `e0d394f` with the same dependencies and run `pnpm perf --tag=before`. Copy the resulting `test-results/perf/before` directory into the optimized checkout before running the report command. The command includes the earlier WebGL2 run if available. Use `node tools/bench/perfReport.mjs --short` to regenerate just the six WebGPU comparisons. To repeat one profile, use `--profiles=balanced` in place of the list. Each soak takes at least ten real minutes.
