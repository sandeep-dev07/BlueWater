# BLUEWATER • Breaking-wave review

[Watch the live ride with sound](ride.mp4) · [Capture inputs and ticks](shots.json) · [Impact log](recording.json) · [Frame measurements](metrics.csv) · [Ten-minute run](soak.json)

## What changed

The useful comparison with [Leo’s public demonstration](https://agentplugins.pro/ai-games/claude-opus-5-6/big-wave-surfing/) is the moving wall beside a small subject, the change in light from trough to lip and the spray after a turn. The closest comparison here is the second approach at 22–24 seconds. The boat has a wider path and a heavier landing than a surfboard. [Wave Ride’s technical notes](https://github.com/StarKnightt/wave-ride#how-it-works) explain a curved breaker and transmission through water. BLUEWATER keeps its own parametric fold, analytic swells and approximate optical path length. All captures, mesh geometry, shaders and effects in this review come from the local build. No reference footage, source or soundtrack was used as game content.

- The face initially read as a uniform bright stripe. The inner wall now darkens as the surface turns away from the sun. The thinner lip transmits more light. Existing ripple samples vary optical thickness, and distant sun glints broaden as short ripples fade.
- Breaking foam now separates into patches. The stern mask fades on steep and overturned sheets so a vertical projection of the trail cannot paint the inside of the curl. Larger entrained mist spreads out from the original collision points. Particle pools and the force model are unchanged.
- The camera anticipates a breaker crossing the line from stern to eye. A second pass bounded the spring velocity after the first change put a 1.45 m step into the drone trace. On the same 60 Hz test the largest drone step fell to 0.38 m. Minimum sea clearance remained a hard limit. The helm sightline now shows more of the approach above the windscreen.

## Seeded frames

These are 1728 × 972 High canvas captures from Free Ride with a 60 Hz presentation clock, wave seed `0xb10e` and world seed `0x5ea76`. The still runner resets the ride, holds throttle, applies the steering intervals in [shots.json](shots.json) and uses the orbit controls. The vehicle pose always comes from physics. A–H are separate compositions. The recording and hardware runs use elapsed wall time.

| Scenario | Simulation time | What to inspect |
| --- | ---: | --- |
| [A · Low chase](A-calm.jpg) | 5.00 s | Calm waterline, prop wash and sun path |
| [B · Rising wall](B-wall.jpg) | 8.30 s | Curl on the port side, darker trough and translucent lip |
| [C · Carve](C-carve.jpg) | 7.30 s | Full right steering, diagonal climb and curved stern trail |
| [D · Flight](D-flight.jpg) | 7.70 s | Airborne state, exposed lower unit, prop and V hull |
| [E · Landing](E-impact.jpg) | 6.10 s | Spray fans from the chines following the tick 697 impact |
| [F · Drone](F-wide.jpg) | 7.00 s | Scale against successive ridges and the distant horizon |
| [G · Helm](G-helm.jpg) | 6.50 s | View from the model socket across the forward deck |
| [H · Sunset](H-sunset.jpg) · [Storm](H-storm.jpg) | 6.00 / 6.40 s | Warm glints and wake, then low cloud, distant foam, rain and reduced visibility |

## Motion and audio

The [recording](ride.mp4) contains two consecutive 15-second Free Ride passes, reset at the midpoint. The first holds W. The second holds W, adds D from 0.5 to 5.5 seconds and switches to drone after 10 seconds. The frame comes from the 1440 × 810 Balanced canvas. The stereo track comes from the post-limiter Web Audio graph at 48 kHz. The only material trimmed was encoder startup before the first input. There is no added music, post-generated water, retiming or frame interpolation.

The exported MP4 decoded at 1× for 30.08 s with 850 video frames. No frozen interval of 120 ms or more was detected. The longest video timestamp gap was 70.45 ms. Sequential frames showed forward motion through the shoulder, a changing waterline and spray dispersing after contact. No repeating tile boundary or sustained water across the cockpit was apparent in the reviewed frames. Sun glitter still scintillates on short waves. Near 24 s the moving overhang briefly hides the hull before it emerges. That is occlusion by a separate sheet. The camera stays above the water, with at least 1.76 m clearance in this run. Video encoding added load and the second pass dropped two catch-up ticks. Performance measurements below use independent runs.

All six qualifying impacts scheduled exactly one landing voice during the same physics tick. The first pass triggered at ticks 697, 1134 and 1584. The second triggered at 683, 893 and 1608. In the recording the motor rose from 760 to about 6,024 RPM and the normalized crest control varied from 0.11 to 1. Audio excerpts checked at startup, reentry and the breaking wall contained a rising motor, a short splash and a sustained wave roar. The exported mix measured −14.7 LUFS integrated and −2.9 dBTP. Device output latency, stereo imaging on headphones and speaker response remain unverified.

## Playable regression

- `pnpm build` passed with Vite’s existing large-bundle warning. `pnpm test --maxWorkers=4 --disableConsoleIntercept` passed 101 tests across 14 files. Coverage includes capsize, reset, launch, reentry, ten simulated minutes, buoy and coast collisions, ocean continuity, wake ageing, camera clearance and input replay. The same 120 Hz physics clock produces identical sampled poses and race traces with 30, 60, 120 and 144 Hz dispatch. A 60 Hz frame executes two normal substeps.
- [Start](play/start.jpg), [settings](play/settings.jpg), [fallback](play/fallback.jpg) and [recovery](play/lost.jpg) were exercised in Chrome. Checks included keyboard play, reverse, pause and resume, blur, fullscreen, resize, corrupt storage, mute persistence, all sources at zero, WebGPU device destruction and WebGL2 context loss. Ten restarts retained 109 geometries, 16 textures, 34 programs, two colliders, one audio graph, 29,601,030 tracked bytes and the same listener counts.
- [Time Trial](play/bend.jpg) validated all eight gates once per course. The three replay traces finished in [5,664](play/trial.json), [5,677](play/trial-2.json) and [5,710 ticks](play/trial-3.json). [First finish](play/finish.jpg)
- [Big Wave Challenge](play/challenge.jpg) reached [survival](play/survival.jpg) at 14,400 ticks with 4,856 points and 48 [input changes](play/wave.json). An idle attempt [lost](play/loss.jpg) at tick 1,997 with zero points. Restart cleared the previous score, energy loss, timer and wake.

## Hardware results

**Use Balanced at 1080p.** Headless Chrome 159.0.8154.113 used hardware WebGPU on the RTX 3050 A Laptop GPU with 4,094 MiB and driver 617.80. The 1920 × 1080 viewport ran on the Windows laptop described in the [Phase 12 baseline](../phase-12/REPORT.md). These are browser animation intervals. They do not establish panel presentation rates or guarantee identical performance in a foreground window.

Seven scenes used the same [input trace](../../tools/bench/perfTrace.js) with two seconds of warmup and eight scored seconds per scene. The table uses the last completed AC pass for each WebGPU profile. The Edge row is a separate hardware WebGL2 fallback on battery with WebGPU hidden. The comparison uses [previous measurements](../phase-12/metrics.csv). GPU time is the average of scene means. Frame interval columns give the worst scene p95.

| Profile | Internal pixels | Median FPS range | Worst 1% low | Prior → current p95 | Prior → current GPU time | Longest interval |
|---|---|---:|---:|---:|---:|---:|
| Safe | 1280 × 720 | 144.9 | 127.0 | 7.1 → 7.1 ms | 1.59 → 2.20 ms | 13.8 ms |
| Balanced | 1440 × 810 | 142.9–144.9 | 25.9 | 13.9 → 14.0 ms | 4.15 → 4.53 ms | 104.4 ms |
| High | 1728 × 972 | 131.6–142.9 | 22.1 | 13.9 → 21.0 ms | 4.53 → 5.96 ms | 125.2 ms |
| Edge Safe | 1280 × 720 | 142.9–144.9 | 30.3 | 13.9 ms current | unavailable | 76.3 ms |

The [full CSV](metrics.csv) keeps all 73 windows, including slow ones. `first-review` is the intermediate Balanced pass before the final steep-wake mask. `review` contains the final short runs and the AC soak. The first High run changed power state, so its 298.6 ms cockpit interval is excluded from the AC comparison. `repeat` ran on battery, as did `fallback-review`. `powered` contains fresh AC passes for Balanced and High. The original 132.1 ms wave-face stall did not repeat on Balanced. The harbor still had a 104.4 ms interval in the last plugged-in run. The measurements include changing CPU load and GPU clocks. They cannot isolate the cost of a single shader edit.

**Continuous run.** The [10-minute Balanced soak](soak.json) recorded 81,616 frames, 317 landings and 2,634 grid recenters while alternating weather and camera modes. At 600.41 seconds, mean FPS was 135.9, median 142.9, 1% low 48.4, p95 9.8 ms and p99 14.2 ms. No browser errors were reported. Renderer tracking peaked at 38.7 MiB and settled at 36.9 MiB. Geometries, textures, programs, buffers, colliders and audio graph counts stayed level or fell from minute six. NVIDIA reported up to 1,962 MiB across the whole adapter, including other processes.

**Open pacing issue.** Nine intervals exceeded 50 ms, four exceeded 100 ms and 49 catch-up ticks were discarded. Minute four contained the worst interval of 298.4 ms with measured frame CPU work peaking at 40.6 ms and sampled GPU work at 17.0 ms. The slowest interval immediately after a recenter was 61.6 ms. Each minute's post-recenter p95 was at most 14 ms. These data do not identify the cause of the large stalls. The sustained Balanced budget passed, but hitch-free play remains unverified. Physics timing, geometry and handling were preserved.

## Local reproduction

Run from the repository root with the locked dependencies installed. Each browser runner starts and closes a local production preview. Run sequentially. The performance runner requires NVIDIA hardware and records power state at both ends.

```powershell
pnpm build
pnpm test --maxWorkers=4 --disableConsoleIntercept
node tools/bench/regression.mjs
node tools/bench/review.mjs
node tools/bench/rideReview.mjs
node tools/bench/perf.mjs --tag=review --profiles=balanced,safe,high
node tools/bench/perf.mjs --tag=fallback-review --browser=msedge --webgl --profiles=safe
node tools/bench/perf.mjs --tag=powered --profiles=balanced,high
node tools/bench/perf.mjs --tag=review --soak --profiles=balanced
node tools/bench/perfReport.mjs --review
```

The recorder writes the source MP4, per-frame trace and impact summary to `test-results/review`. Remove the measured encoder pre-roll from both tracks together to reproduce the review video.

```powershell
$start=(Get-Content test-results/review/recording.json -Raw | ConvertFrom-Json).preRoll
ffmpeg -ss $start -i test-results/review/ride.mp4 -c:v libx264 -threads 4 -crf 20 -preset veryfast -pix_fmt yuv420p -fps_mode vfr -c:a aac -b:a 192k -movflags +faststart test-results/review/playback.mp4
```
