# BLUEWATER v1.0.0 — Local release

[Start and controls](../README.md) · [Audit](v1/README.md) · [Screenshot panel](v1/panel.html) · [Live game with sound](v1/gameplay.mp4) · [Credits](../public/NOTICES.txt)

The v1 ZIP contains the full local source, static build and Windows loopback launcher. Press **N** to cycle Free Ride destinations and **M** to mute. The earlier notes below preserve historical commands and measurements. Use the v1 instructions for the current launch address and controls.

# Phase 13 — Breaking-wave review

[Review and A–H captures](phase-13/README.md) · [30-second gameplay and audio](phase-13/ride.mp4) · [Measurements](phase-13/metrics.csv) · [Ten-minute soak](phase-13/soak.json)

Revised light transmission through the wall, distant glitter, foam, spray, wake projection and camera motion. The boat dynamics and controls are unchanged. The production build, 101 tests, all three Time Trial routes, challenge survival and loss, player settings, audio and hardware WebGL2 checks passed.

**Recommended profile remains Balanced.** On AC the RTX 3050 A ran the ten-minute WebGPU ride at 135.9 FPS mean, 48.4 FPS 1% low and 9.8 ms p95 in headless Chrome. Tracked resources stabilized. Four frame intervals exceeded 100 ms, including a 298.4 ms outlier. None immediately followed an ocean recenter. The cause remains open. This is a measured result with occasional hitches.

# Phase 12 — Laptop performance

[Before and after](phase-12/REPORT.md) · [86 measured windows](phase-12/metrics.csv) · [Ten-minute runs](phase-12/soak.json) · [Benchmark runner](../tools/bench/perf.mjs)

Use **Auto · Balanced** at 1080p on the measured RTX 3050 A laptop. Headless Chrome selected hardware WebGPU on AC. Across seven short scenes, Balanced's average draw count went from 136 to 77 and the worst p95 interval went from 21.0 to 13.9 ms. The 600-second Balanced ride averaged 143.7 FPS, with a 116.0 FPS 1% low and no discarded simulation ticks. Edge passed the same routes in hardware WebGL2.

All three ten-minute runs matched at every one-minute position. Tracked resources settled as the islands streamed out. The Safe run missed a strict 30 FPS minimum, with two intervals over 50 ms and a worst interval of 118 ms. Driver 617.80 was used throughout. The report records test conditions and limitations.

# Phase 11 — Start menu, settings and recovery

[Play locally](http://localhost:5173/) · [Start menu at 720p](phase-11/start.jpg) · [Start menu at 1080p](phase-11/menu-wide.jpg) · [Settings](phase-11/preferences.jpg) · [First ride](phase-11/guide.jpg)

The menu frames the existing S76 and ocean in the game engine with the simulation clock stopped. Choose **Big Wave Challenge**, **Free Ride** or **Time Trial** by clicking or using the arrow keys and Enter. Free Ride offers Calm, Swell, Big Wave and Storm. The timed events keep their own starting conditions.

**Esc** pauses the ride. From there you can [change settings](phase-11/settings.jpg), resume, restart or return to the main menu. **F** toggles fullscreen, **M** toggles mute and **P** shows frame timing and renderer counters. The first 30 seconds of simulation include brief navigation and handling hints. They disappear during a launch, heavy impact, capsize or dangerous wave encounter. **G** skips the guide. Re-enable it in Settings.

## Loading and local data

- The progress bar tracks renderer setup, local assets, physics, sound preparation, scene assembly and shader compilation. The first ride warms the chase view before the simulation clock starts. Preparing samples uses no audio context. Sound requires a trusted mode activation or a click in a direct ride.
- The version 1 browser record retains best scores, course rotation, sea state, graphics, accessibility, camera sensitivity, guide status, debug display, mute and six independent sound levels. Older records receive defaults for missing fields. Restore defaults keeps records and course rotation. When browser storage is blocked the current tab still works.
- The game uses local assets and requires no account. After the game and sound have loaded, the current tab continues to work offline. A new page load or a recovery reload needs the local server.

## Graphics and recovery

Auto selects Balanced for recognized high-performance WebGPU hardware and Safe for uncertain adapters. [WebGL2 fallback](phase-11/fallback.jpg) and software rendering are restricted to Safe. A profile switch rebuilds water and environmental detail and clears temporary spray and wake history. The boat, position, score, simulation clock and mixer stay intact.

On [graphics loss](phase-11/lost.jpg), the game stops the frame loop, releases listeners and audio, disposes the render and physics resources and offers a Safe retry. Save the input replay before retrying if a ride was in progress. When neither WebGPU nor WebGL2 can start, the recovery menu still explains the problem and shows the controls.

## Verification

| Check | Result |
| --- | --- |
| Build and unit tests | TypeScript and Vite passed. 99 tests passed across 14 files. Vite warns about the size of the graphics and physics bundles. |
| First run and preferences | Checked keyboard mode selection, mouse controls, click-gated sound, saved levels and settings, invalid JSON recovery, restoring defaults, skipping the guide and returning to the menu. |
| Audio regression | The 48 kHz run passed delayed startup, pause and resume, mute, reduced sound, engine-only playback, zeroed sources, checkpoint cues and saved mute after reload. The run peaked at −3.17 dBFS with up to eight simultaneous effects. |
| In a ride | Checked blur clearing throttle, keyboard focus outside the game, pausing, resuming, restarting, fullscreen and resizing between 1280 × 720 and 1920 × 1080. |
| Offline | Disabled the browser network after loading. Switched profiles while paused, verified unchanged tick and position, resumed driving, restarted and returned to the menu. No requests to external hosts. |
| Graphics | Headless Chrome reported hardware WebGPU on NVIDIA Lovelace. Auto chose Balanced. After switching to Safe, the initial 853 × 480 render at a 1280 × 720 viewport reported zero dropped simulation steps at 1.6 seconds. This short startup sample measures readiness only. |
| Slow frames | Injecting an extra 66 ms into each animation frame reduced the render scale from 0.75 to 0.70. |
| Recovery | Destroyed the active WebGPU device. With WebGPU hidden, drove on WebGL2 Safe, triggered the WebGL context loss extension and retried successfully. With both APIs disabled, the controls and browser guidance remained available. These were browser tests. No physical driver reset was attempted. |
| Ten restarts | After one warm restart the next ten left the same 168 geometries, 16 textures, 34 programs, 2 colliders, 1 audio graph and 31,684,624 tracked renderer bytes. Listener counts stayed at 24 on window, 4 on document and 5 on canvas. The counters cover tracked resources only and exclude system-wide VRAM usage. |

To reproduce from the project root, run the following in PowerShell.

```powershell
pnpm build
pnpm test --maxWorkers=4 --disableConsoleIntercept
pnpm preview
```

Keep the preview running and use another terminal for the [player checks](../tools/bench/player.mjs) and audio regression. Add `--capture` to the player command to refresh the screenshots in this report.

```powershell
pnpm player:check --preview
pnpm audio:check --preview
```

# Phase 10 — Reactive audio

[Play locally](http://localhost:5173/) · [Watch the 28-second stereo recording](phase-10/ride.mp4) · [Mixer](../src/audio/AudioMixer.ts) · [Browser test](../tools/bench/audio.mjs)

Choosing a mode unlocks sound. As of Phase 11, direct ride links wait for a click on that page. **M** toggles mute, **N** cycles Free Ride destinations and **Esc → Settings → Audio** controls six persistent levels and reduced sound. Pause and tab hiding quiet the mix and suspend the context. Use **P** for the tachometer and audio state.

## What drives the sound

- The 120 Hz simulation estimates shaft RPM from throttle, gear, speed, steering load, trim and propeller immersion. This readout has no effect on the forces. The six-cylinder outboard integrates its crank phase continuously. Its exhaust, ignition pulses, intake, gear whine and pitch change as the propeller loads or clears the water.
- Seven continuous sources run in an AudioWorklet. Bow hiss follows water-relative speed and contact at the six forward probes. Bubbles follow the recent stern track, so a camera turn moves spray and wash independently while the surrounding ocean stays wide. Contact speed drives slaps, landings drive larger splashes and the storm blend drives wind and rain. The helm softens high frequencies. Capsize or a submerged camera adds bubbles and cuts the sound above 490 Hz.
- Camera-relative stereo panning and distance attenuation follow the motor, crest, shoreline, buoy channel, active gates and local ambience. The waterfall near the arch, gulls, passing motor and porpoise are sound sources only. The scene and physics contain no new vessels or animals.
- All sound is synthesized locally from original code. There are no recordings in the sound bank, music, microphone input, paid services or new dependencies. The optional benchmark recorder captures the canvas and the post-limiter stereo bus.

## Verification

| Check | Result |
| --- | --- |
| Early pause | The browser test delays the first worklet load until the ride is paused. Sound stays silent in the pause menu, the starter plays once on resume, and the next pause and resume leave the engine running without a second start. |
| Live run | Headless Chrome, production bundle, 48 kHz. After two seconds of idle at 760 RPM the run reached 4,837 RPM under throttle and 5,192 RPM in a boosted turn. The storm leg registered five launches and five landings. |
| Levels | In-game peak −3.02 dBFS. The linked H.264/AAC capture measured −2.3 dBFS sample peak, −2.2 dBTP true peak and −14.3 LUFS integrated with FFmpeg. No normalization. No silent interval at or below −56 dBFS lasting 20 ms or longer. |
| Lifecycle | Mute, pause, resume, hidden-page handling, repeated restarts, a simulated device-change event, reverse, both camera mixes, reduced sound, countdown, gate and bell passed. The run used one graph. Eleven short effects overlapped during rapid resets, within the pool of 14. |
| Capsize | In a separate browser check a deliberately inverted Rapier hull triggered one dive cue. The filter returned from 490 Hz to 19.8 kHz on recovery. Failure and success stopped the motor and released all short voices. |
| Resources | Mono transient buffers total 1,496,160 bytes. The isolated 10 s synthesis test took 0.14 ms median, 0.24 ms p95 and 0.46 ms p99 per 128 samples at 48 kHz. Under concurrent test load Node p99 reached 3.49 ms, above the 2.67 ms block duration. These are wall times in Node, separate from Chrome's audio thread. |
| Listening limits | Reviewed downmixed excerpts and measured the stereo file. Physical headphones, hardware output switching and end-to-end device latency were unavailable. |

Run `pnpm test --maxWorkers=4 --disableConsoleIntercept` and `pnpm build`. With `pnpm dev` running, use `pnpm audio:check --record` to capture a new WebM under `test-results/`. For the built game use `pnpm preview` and `pnpm audio:check --preview --record`. Inspect the delivery file with the following commands.

```powershell
ffmpeg -hide_banner -i docs/phase-10/ride.mp4 -map 0:a -af volumedetect -f null NUL
ffmpeg -hide_banner -i docs/phase-10/ride.mp4 -map 0:a -af ebur128=peak=true -f null NUL
```

# Phase 09 — Atmosphere and sea states

[Daylight](http://localhost:5173/?ride&sea=calm) · [Sunset](http://localhost:5173/?ride&weather=sunset&sea=calm) · [Storm](http://localhost:5173/?ride&weather=storm)

Press **T** or click the sky icon during Free Ride. The eight-second transition follows simulation time, including pauses. A second change during the fade begins at the current lighting, wind and wave strength. Sunset keeps the selected sea. Storm raises the sea and **T** restores the earlier sea on return to Daylight. The sea button can also take Storm directly to Calm. Both timed events retain their original sea and daylight rules.

## Visual comparison

| Capture | What to look for |
| --- | --- |
| [Daylight entry](phase-09/daylight.jpg) | Layered clouds above Cape Sol, blue-green water and reflected sunlight off the starboard side. |
| [Backlit wall](phase-09/wall.jpg) | The survey camera faces a moving breaker at three seconds. Light passes through the curling lip and the foam retains texture against the sky. |
| [Sunset wake](phase-09/sunset.jpg) | At 36 knots the low sun casts a long reflection to the right of the stern. The wake takes on the warmer light. |
| [Storm sky](phase-09/squall.jpg) | Wind-driven rain crosses the chase view. The gray sky obscures the distant island as the boat launches. |
| [Storm spray](phase-09/storm.jpg) | The boat meets the next swell amid whitecaps and short bow spray. The controls and instruments remain readable. |

The [shot report](phase-09/shots.json) records fixed ticks, light direction, exposure, speed, particle counts and screenshot luminance. Across the five JPEG captures, fewer than 0.07% of pixels in each reached luma 252 or higher. Visual inspection found no obvious gradient bands or whiteout. JPEG histograms alone cannot establish display quality on every panel.

## Rendering and gameplay

- [Atmosphere](../src/environment/Atmosphere.ts) supplies linear light colours and a shared sun vector to the sky, reflected light, directional shadows and a local hull shadow on the waves. ACES filmic tone mapping compresses highlights. A compact environment probe still supplies indirect reflections on boat fittings.
- [Sky](../src/environment/Sky.ts) combines an angular cloud bank with moving projected layers, directional density samples for self-shadowing and a thin illuminated rim. The water samples a lower-detail version of the same sky. Distant land blends into the sky in its viewing direction to avoid flat cutouts in fog. All layers reuse the procedural ripple texture. No volumetric marching or screen-space reflections are enabled.
- [Rain](../src/environment/Rain.ts) renders one instanced, depth-tested draw. The camera follows a world-space volume with a soft outer fade. Safe, Balanced and High cap the streaks at 2,400, 5,200 and 7,800. A soft distant cloud glow lasts up to 1.68 seconds once per 23 seconds of storm time. **Esc → Settings → Reduce flashes** disables it and saves the setting locally.
- Storm raises the [shared wave gain](../src/ocean/WaveField.ts) to 1.32, compared with 1.14 in Big Wave. Both amplitude and the second harmonic use that gain. Wave phase, crest direction and dispersion continue unchanged. The existing 120 Hz solver, boat forces and flight rules remain intact. The input trace retains the original four entries for daylight and adds an optional sky choice for other conditions.
- [RenderBudget](../src/environment/RenderBudget.ts) trims raster resolution and rain count after two slow one-second windows and restores one step after eight windows with headroom. A controlled 20 Hz check lowered Balanced from 1440 × 810 to 1280 × 720 and restored 1440 × 810, with the same boat geometry, sea gain and expected physics ticks.

## Verification

- `pnpm weather:check` uses a controlled frame clock for the images. It checks pausing, weather controls, accessibility persistence and adaptive scale. The separate GPU readback matched 125 analytic samples, including half and full storm strength, within 0.000020 m for height, 0.000013 for normal vector error and 0.000105 m/s for velocity. Another 84 samples on the folded sheet matched within 0.0006 m.
- `pnpm weather:check --live` drives through nine weather changes with ordinary steering and throttle, including a switch midway into Storm. It uses real frame intervals at a 1920 × 1080 viewport in headless Chrome. The first two seconds and cold initialization are outside the timed sample. See the [WebGPU run](phase-09/live.json).

| Balanced WebGPU, 1440 × 810 | Average FPS | Frame p95 | Longest frame |
| --- | ---: | ---: | ---: |
| Daylight | 125.3 | 13.9 ms | 28.3 ms |
| Sunset | 120.8 | 13.9 ms | 27.6 ms |
| Storm | 110.5 | 14.0 ms | 34.8 ms |
| Transitions | 109.6 | 14.0 ms | 55.3 ms |
| Entire drive | 112.6 | 14.0 ms | 55.3 ms |

Chrome 159 reported NVIDIA Lovelace hardware. The GPU timer averaged 5.48 ms across 636 samples. The run reached 40.9 knots and recorded zero dropped simulation steps. The largest change in exposure per tick was 0.000188. The shadow direction and sun uniform agreed within 5 × 10⁻¹⁵. All logged pose, speed and weather values were finite. One transition frame took 55.3 ms. It was the only frame over 40 ms in 10,694 intervals. An earlier run showed a 222.7 ms outlier. Spray shaders now initialize during loading and that outlier did not recur in the final run. These timings cover this local drive and can vary with other workloads.

The [36-second WebGL2 fallback run](phase-09/webgl2.json) used the same laptop with Safe at 1280 × 720. Chrome reported hardware acceleration on the GeForce RTX 3050 A Laptop GPU. It averaged 132.6 FPS with a 13.7 ms p95. Six intervals exceeded 40 ms. A 115.7 ms sunset frame coincided with a six-step loss to the catch-up cap. These fallback hitches remain a limitation. Run `pnpm weather:check --live --fallback` to reproduce the check under `test-results/weather`.

`pnpm test --maxWorkers=4 --disableConsoleIntercept` and `pnpm build` cover the simulation regressions, prior replay fixtures, new atmosphere checks and strict production compilation.

# Phase 08 — 27 December 2026

[Free Ride in Calm](http://localhost:5173/?ride&sea=calm) · [Departure and GPS](phase-08/departure.jpg) · [Coast contact](phase-08/coast.jpg) · [WebGPU measurements](phase-08/world.json)

## Exploration

In Free Ride, Emerald Cay’s six yellow buoys move with the water and block the hull. A glancing strike can turn the bow away. The impact sound scales with the collision impulse and waits for 65 cm of separation before playing again. **Event sounds** controls playback. The timed modes keep their original gate and challenge rules.

Press **M** or click the destination above the compass in Free Ride. The arrow turns relative to the boat, the range is horizontal and the bearing is absolute. The north-up chart zooms from a 920 m radius offshore to 210 m near shore. The gold diamond marks the selected point even when it lies beyond the chart. The boat remains under manual control. Press **R** to recover at the original offshore spawn.

| Destination | Approach | Views |
| --- | --- | --- |
| Cape Sol | Red and white lighthouse on a stepped promontory with a sandy south beach. | [Wide](phase-08/cape-wide.jpg) · [Near](phase-08/cape-close.jpg) |
| Emerald Cay | Follow six amber buoys into the sheltered side of the crescent. Palms line the dunes. | [Wide](phase-08/cay-wide.jpg) · [Near](phase-08/cay-close.jpg) |
| The Narrows | Sail east or west through the opening under the basalt bridge. | [Wide](phase-08/arch-wide.jpg) · [Near](phase-08/arch-close.jpg) |

## World and resource budgets

- [WorldSeed](../src/world/WorldSeed.ts) uses `0x5ea76` for the world and independent island streams. The original ocean has its own seed. The three landmarks occupy the central part of a 5 × 5 km chart. Open water continues outside it. The benchmark camera can inspect the world without relocating the player.
- [ChunkManager](../src/world/ChunkManager.ts) assigns each whole island to one signed integer 500 m cell. The renderer adds an extent allowance of 200 m to a 1,450 m range and retains another 155 m before disposal. The physical stream uses 210 m plus the same extent and 120 m hysteresis. Rendering and simulation remain independent. Offshore, Rapier recentres on 2,048 m increments beyond 4,096 m local displacement. Wave queries, chart, camera and log keep their absolute coordinates.
- A 201 × 201 grid per island drives the terrain, simplified 4 m collision surface, GPS outlines and one 603 × 201 single-channel shore atlas. The water shader measures depth below the displaced surface and varies turquoise scattering and foamy wash along the wet edge. There is no separate flat beach overlay. The coast uses a submerged contact surface and a high-water stop contour. The bridge has separate overhead collision. Small decorative rocks and palm trunks are part of the island silhouette and use the coast collider.
- [IslandView](../src/world/IslandView.ts) builds returning terrain in strips of 12 rows. Instanced rocks and palms switch geometry with separate approach and departure thresholds. Distance fog and a dithered fade hide far removal. The three compact CPU source grids and shared prop templates remain cached. Released islands dispose of draw bindings, instance buffers and terrain geometry. Assets use one original 512 × 512 WebP atlas, 144,768 bytes on disk. See the [source manifest](../assets/environment/LICENSES.md).
- The placement caps are 108 palms and 108 rocks per island, with six floats at the cay. Balanced retains the existing ocean grid, 2,000-particle budget and 1440 × 810 internal resolution at a 1920 × 1080 viewport. No changes were made to wave parameters, motor thrust, steering, buoyancy or flight.

## Verification

The [Chrome harness](../tools/bench/world.mjs) uses a survey camera to stress the stream beyond the chart and the ordinary helm for a live Calm run from spawn to Cape Sol. It records the moving ride after the first two seconds. Results are local measurements on the RTX 3050 A Laptop GPU. They are separate from cold initialization and do not establish a worst case for every combination of weather and quality.

| Check | Balanced WebGPU | Safe WebGL2 |
| --- | ---: | ---: |
| Internal resolution | 1440 × 810 | 1280 × 720 |
| Average ride FPS | 99.3 | 143.6 |
| Frame p95 | 14.2 ms | 7.1 ms |
| Worst measured ride frame | 48.5 ms | 14.0 ms |
| Highest draw count | 142 | 81 |
| Highest visible triangle count | 346,707 | 194,411 |
| Peak approach speed | 41.2 kn | 41.2 kn |

- `pnpm world:check --headless` used hardware WebGPU in Chrome 159. Headless mode kept the final timed run independent of window focus after a foreground check paused. Across 126 GPU samples the mean was 5.95 ms and the peak was 14.29 ms. The final drive still saw three frame intervals over 40 ms with no pending terrain. The initial cold render took about 515 ms. The [hardware fallback check](phase-08/webgl2.json) used `pnpm world:check --fallback` in visible Chrome. The first cold render took about 1.99 s on WebGL2. GPU timer data was unavailable there.
- Four WebGPU streaming loops loaded 1,918 cells and released 1,864, leaving 54 around the same observer position. All four returns had exactly 38,268,516 renderer-tracked bytes, 148 uniform buffers and 13 textures. Frame intervals on island entry were at most 7.1 ms. Post-collection JavaScript heap increased from 17.89 to 18.30 MB and backing storage increased by 75 bytes. Longer-term heap behavior remains unverified.
- Initial tests exposed a 1,152-byte per-loop draw binding leak. The fix releases the streamed mesh render objects alongside the geometry. An [earlier approach](phase-08/before.json) had a 285 ms pause. [Follow-up measurements](phase-08/diagnostic.json) placed it near a GPS zoom change. Keeping the buoy markers in a fixed, clipped SVG layer eliminated that repeated pause in both the direct and full-route retests. The final render path also switches detail by index range within an existing buffer.
- `pnpm test --disableConsoleIntercept` checks the entire suite, including deterministic generation, a 5.2 km continuous powered crossing, repeated disposal, safe respawn, impacts against all three islands, passage under the arch and offshore rebasing. The Phase 07 replay fixtures still match. `pnpm build` runs strict TypeScript and Vite. The graphics and Rapier bundles retain the previous size warning.

---

# Phase 07 — 27 December 2026

[Play locally](http://localhost:5173/) · [Mode selector](phase-07/menu.jpg) · [Challenge](phase-07/challenge.jpg) · [Buoys](phase-07/buoys.jpg) · [Turn](phase-07/bend.jpg) · [Time splits](phase-07/finish.jpg) · [Survival](phase-07/survival.jpg) · [Loss](phase-07/loss.jpg)

## Choose a ride

The [mode manager](../src/gameplay/ModeManager.ts) owns Boot, Menu, Loading, Playing, Paused, Results and Recovery. The game initializes the renderer, boat and physics once. Loading resets the boat, simulation clock, wake, spray, camera, trip and input recording, then renders the starting position. Selecting a mode from the keyboard or with a pointer enters the same ride loop. Esc pauses and resumes. R starts another attempt. Returning to the selector ends the current attempt.

**Free Ride** starts on the first simulation tick, with open steering, braking, reverse and the sea selector. It has no course, countdown, forced route or end time. The direct [Free Ride](http://localhost:5173/?ride) link still works. Timed modes use a three-second start sequence on the fixed clock. The boat, water and scoring wait for all 360 ticks. Pausing stops countdown, simulation, scoring and sound. A fresh frame origin excludes time spent paused.

**Big Wave Challenge** lasts 14,400 gameplay ticks. The shoulder arrow points towards an oncoming breaker. The changing hull contact, slope, crest distance, yaw rate and relative direction decide which actions qualify. Momentum is an arcade resource separate from the existing hull health. Steep faces, crests, staying ahead of whitewater and clean landings replenish it. Idle drift, whitewater and leaving the breaker field drain it. The run ends on lost momentum, a disabled hull or two minutes of survival.

- Forward travel under control earns 0.55 points per metre of water contact and 9 points per m/s of new top speed. Passive drift, braking and reverse do not earn those points.
- Wet, upright riding on a steep face earns 43 points per second, rising to 135 on a breaking shoulder. Crest riding earns another 160 per second. Staying in front of the moving wash earns 95 per second.
- Sustained steering with real yaw on a steep face or crest earns a carve bonus with a two-second cooldown. Air time counts only when an upright takeoff leads to a controlled landing after at least 0.32 seconds. Linking these actions within six seconds builds up to a 3× multiplier.
- A capsize costs 350 points and 28 momentum once per inversion. A severe tilted landing costs 180 points and 16 momentum. Both break the combo. The existing hull assistance handles physical recovery. Spray alone never triggers a crash. The boat, wave, engine, trim, gravity and righting force implementations are unchanged.

**Time Trial** replaces the short ring exercise. The first numbered gate is 72 m away. Seven 116 m legs follow, with 30 m between buoy centres across each gate. Each pair rotates to bisect the incoming and outgoing directions. Cross between the orange markers in order, heading forward through the gate plane. Teal floats preview the next turn. A swept segment test uses the same orientation and span as the marker geometry. A miss requires another forward approach. The final valid crossing wins even on the last tick of the 60-second limit.

Three sets of curved legs rotate on each new attempt, including R and Play again. Pause keeps the current course. The selector and HUD do not display course names or a route picker. All three courses have 884 m between start and finish through the gate centres and share a single fastest-time record.

## Local saves and verification

Settings, the next course, the best successful survival score and the fastest completed race stay in the versioned `bluewater.rides` browser record. The loader validates fields, migrates earlier camera settings and falls back to in-memory defaults if storage fails. There is no network leaderboard. Graphics loss stops input and audio, retains access to the current replay and offers a fresh start.

The **Save input replay** button exports the initial sea, wave and course seeds, input changes indexed by fixed tick, event log and final state. The [test driver](../tests/simulation/replay.test.mjs) re-runs the physics and compares the results. It requires exact input changes, events, scores, ticks and outcomes. Continuous measurements allow rounding differences below 0.0000000005 between Chrome and Node. See [replay instructions](../README.md#reproduce-a-run).

The [browser check](../tools/bench/modes.mjs) sends key events and uses controlled frame timestamps to reproduce the same 120 Hz simulation. Its steering logic is confined to tests. Chrome on hardware WebGPU produced these captures from seed `0xb10e`.

| Replay | Ticks | Outcome |
| --- | ---: | --- |
| [Time Trial](phase-07/trial.json) | 5,664 | 8 gates in 47.20 s |
| [Time Trial](phase-07/trial-2.json) | 5,677 | 8 gates in 47.31 s |
| [Time Trial](phase-07/trial-3.json) | 5,710 | 8 gates in 47.58 s |
| [Big Wave Challenge](phase-07/wave.json) | 14,400 | 4,856 points with 48 input changes |

An intentional idle attempt lost momentum at tick 1,997 with zero points. Restart restored full health, full momentum, zero score, no wake and a fresh countdown. Tests also covered pausing during the start and after a gate, duplicate crossings, malformed saves and record persistence.

## Verification on this laptop

- `pnpm modes:check --live` held W and D through a separate full challenge with the normal browser clock. It finished at tick 14,400 with 13,242 points, 32.7 momentum and 123.61 wall seconds including the three-second countdown. The fixed-step cap dropped 87 ticks in the first 30 seconds and none after that. The clock counted only simulated ticks. The restart check passed.
- `pnpm modes:check --fallback` identified the RTX 3050 A through hardware WebGL2, completed the first course at tick 5,664, reproduced the idle loss and recovered from an induced WebGL context loss. The WebGPU run exercised the recovery UI with a synthetic loss event. Physical GPU removal was not tested.
- `pnpm camera:check --live --draft` checked four views, drone orbit, both turns, reverse, resize, fullscreen, keyboard navigation, pause, gate sound and resume. Browser checks reported no page or console errors.
- `pnpm test --disableConsoleIntercept` passed 70 tests in nine files. These include all four saved input logs, a controlled capsize and physical recovery, force and camera regressions, and identical race timing at 30, 60 and 144 FPS.
- `pnpm build` passed strict TypeScript and Vite. The existing large bundle warning remains for the shared graphics code and the ride bundle containing Rapier.

---

# Phase 06 — 27 December 2026

[Free ride](http://localhost:5173/) · [1280 × 720 HUD](phase-06/chase-720.jpg) · [Pause menu](phase-06/menu.jpg) · [Settings](phase-06/settings.jpg) · [Debug instruments](phase-06/debug.jpg) · [Ring run](phase-06/rings.jpg)

## Four views of the same ride

Press **C** to cycle views and **R** to reset the current sea and mode to the start in Chase. **Esc** opens the pause menu. In Drone, drag to orbit and use the wheel for distance. I/J/K/L and −/+ provide keyboard equivalents. Drone movement changes the camera alone.

| Capture | Camera | Minimum eye clearance in the motion test |
| --- | --- | ---: |
| [Chase](phase-06/chase.jpg) | Stabilized trailing arm with the wake and horizon in view | 1.99 m |
| [Low chase](phase-06/close.jpg) | Lower and closer to the transom, with a wider view | 1.71 m |
| [Helm](phase-06/helm.jpg) | The S76 HelmCamera socket behind the starboard console, with a vertical safety override near the water | 0.68 m |
| [Drone](phase-06/drone.jpg) | Adjustable 12–34 m orbit, independent of steering | 10.06 m |

The [capture harness](../tools/bench/camera.mjs) uses Big Wave seed `0xb10e`, throttle from reset and right steering from 1.4 to 3.6 s. It advances browser animation timestamps at 60 Hz, then holds them at tick 796. Interpolation displays 6.625 s. Every view has the same measured boat position and quaternion. The [capture record](phase-06/views.json) includes camera transforms, clearance and field of view. The test does not reposition the boat or override any forces.

The [camera rig](../src/gameplay/CameraRig.ts) uses critically damped springs for the arm, elevation, orientation, field of view and helm clearance. View changes cut between rigs so the camera never travels through the hull. Exterior cameras trace the line to the stern and sample the upper surface at the eye and either side of it. An early test found a 6.04 m jump as the folded lip reached the helm. Looking ahead up to half a second near the breaker brought that down to 0.37 m for the same trace. A crest can still briefly obscure the boat. There is no terrain or solid scenery in this sea.

Speed widens the chase field of view by up to four degrees and the helm by up to two. Reduced motion fixes the field of view, levels the helm, softens pitch and suppresses lens drops. It defaults to the system preference. The menu retains that preference, drone sensitivity and the checkpoint sound setting locally.

## Instruments and rules

The north-up chart shows 50 m range rings, recent ground track, moving breaker lines and boat bearing. The current world contains open water with no coastline to plot. The sea reading estimates local crest-to-trough height from 21 samples along the dominant wavelength. Trip distance integrates horizontal displacement and best speed uses horizontal ground speed.

Free ride displays elapsed time. The optional **Ring run** gives 90 seconds to reach sequential gold markers. The active target has a 10 m horizontal capture radius. The map shows the next two markers and keeps the active target at the edge if it is out of range. Only the challenge shows hull health and capsize state. The timer and scoring run on the 120 Hz clock. Pausing clears controls, stops the clock, cancels the short Web Audio checkpoint cue and suspends its context. A fresh frame origin on resume excludes the time spent paused.

**H** hides the overlay. **P** shows actual internal dimensions, rolling FPS and p95 over up to 180 frames, adapter, preset, draw calls, triangles, tracked resource estimates and dropped steps. This memory counter excludes allocations outside the renderer. **F** toggles fullscreen. The native dialog supports keyboard focus, Tab navigation, arrow keys for settings, Enter, Space and Esc. Coarse pointers expose extra steering and throttle buttons.

## Verification

- `pnpm test --disableConsoleIntercept` passed 57 tests across seven files. A 32-second, 60 FPS camera test over the moving breaker checked clearance, hull framing, bounded FOV, roll and frame-to-frame motion. No eye went underwater on that trace. Matched boats with and without camera switching and orbit input had identical simulation state snapshots. Previous physics and wake tests passed, including 72,000 steps of varied input.
- `pnpm camera:check` and `pnpm camera:check --fallback` passed the four fixed views on hardware WebGPU and WebGL2 in Chrome 159 on the RTX 3050 A laptop. The two backends returned the same eye positions and clearance. The helm uses the socket for the active model detail level.
- `pnpm camera:check --live` passed in Chrome at 1920 × 1080 and 1280 × 720. Balanced resized from 1440 × 810 to 960 × 540 internally. The test exercised full viewport coverage, fullscreen entry and exit, keyboard settings, orbit, zoom, HUD controls, both turns, braking, reverse, reset and clearing input on synthetic focus events. The ring test crossed a real target, paused during its cue and verified unchanged ticks, distance, score, health, particles, pose and view. It checked the audio context suspended and resumed without replaying the cue.
- `pnpm ride:check --fallback` passed the previous driving checks. `pnpm camera:check --touch --draft` verified simultaneous throttle and steering followed by release in Chrome touch emulation at 896 × 414. No physical touch device was tested.
- `pnpm build` passed strict TypeScript and Vite. The existing shared graphics and Rapier-containing ride bundles still trigger the size warning.

---

# Phase 05 — 27 December 2026

[Drive the S76](http://localhost:5173/) · [Calm acceleration](phase-05/acceleration.jpg) · [Diagonal carve](phase-05/carve.jpg) · [Landing](phase-05/landing.jpg)

The steering, throttle, chase camera, Rapier body, force equations and fixed-step clock are unchanged. Each of the original ten hull probes now also reports the point on the surface, immersion, water rise, closing speed and sideways and forward water-relative speeds. These values feed the effects after the simulation step. They never apply forces.

## Motion review

I inspected the three captures and a 33.24-second, 1440 × 810 canvas recording. The recording uses keyboard input and two resets between scenarios. Generate it with `pnpm wake:check --shots --record`. The local MP4 stays in `test-results/bluewater-ride.mp4` outside Git.

- In Calm the S76 accelerates from rest to about 35 knots in the first shot. Two broken lines of whitewater spread away from a narrower propeller stream. The trail keeps its earlier course during a hard turn.
- In Big Wave a right turn from roughly 1.4 to 3.6 seconds brings the boat diagonally up the face. A curling crest can briefly pass between the chase camera and the stern. The contact mask keeps the nearer water out of the cockpit while retaining that foreground occlusion.
- After the second reset the boat is airborne at 12.65 seconds. A hard landing at about 13.2 seconds creates a short fan of spray, churned foam and a few lens drops. Earlier versions had round clouds of mist, an overly solid white trail and a straight water edge across the bow. Breaking up the mist, separating the wash and projecting the mask onto the deck improved those shots.
- In [Leo’s published surfing clip](https://agentplugins.pro/ai-games/claude-opus-5-6/big-wave-surfing/), spray forms a brighter, denser veil near the breaking lip and the board cuts a narrow streak across the face. BLUEWATER keeps the crest spray lighter for chase visibility. The larger powered hull produces a wider V and prop wash. The comparison is visual. No reference assets or code were used.

## Water contact

- [WakeTrail](../src/ocean/WakeTrail.ts) uses 192 preallocated stern samples at 30 Hz. Each stores position, heading, speed, throttle, energy and simulation time. Samples expire after 5.5 s. Braking and dry contact immediately stop new deposits. Eight additional slots preserve short landing disturbances even after the boat leaves the impact site.
- Up to 60 times per simulation second the trail updates two channels in a reusable 80 m density map. Safe, Balanced and High use 320², 480² and 640² texels. Whole-metre shifts are exact multiples of the texel spacing. [Ocean shading](../src/ocean/Ocean.ts) reads density at the final displaced world position on the same triangles as the swells and curl. All foam follows those vertices, including the clipmap morph. The map holds no geometry or height. Reused ripple channels break up the edges, and the near-hull shadow and reflection remain local approximations.
- [Spray](../src/ocean/Spray.ts) emits from wet contacts and from the moving steep crests, lip and whitewater. A landing burst follows new wet contacts for up to 0.32 s. Only impacts over 11 m/s can wet the lens, for at most 0.68 s. [SprayView](../src/ocean/SprayView.ts) evaluates gravity and wind drag at the interpolated simulation time. It culls distant, near-eye and off-camera drops and batches visible sprites in one instanced draw with depth fading. The particle pool, scratch samples, map and upload buffers are allocated once. No full-screen splash layer is drawn.

## Verification on the RTX 3050 A laptop

Chrome 159.0.8154.113 used a 1920 × 1080 viewport. The WebGPU adapter identified NVIDIA Lovelace hardware. The hardware WebGL2 run identified the RTX 3050 A directly. Balanced ran for 30 seconds on Big Wave. Safe, High and WebGL2 ran on Calm for ten seconds each. The rows describe separate runs, with no screenshots or video encoding inside the timing windows.

| Profile | Render size | Peak active / cap | Mean FPS | p95 | Worst | Mean GPU | Dropped steps |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| [Safe](phase-05/safe.json) | 1280 × 720 | 612 / 800 | 144.0 | 7.1 ms | 7.6 ms | 1.35 ms | 0 |
| [Balanced](phase-05/balanced.json) | 1440 × 810 | 1,708 / 2,000 | 109.2 | 14.0 ms | 20.9 ms | 6.61 ms | 0 |
| [High](phase-05/high.json) | 1920 × 1080 | 3,247 / 4,000 | 75.9 | 20.9 ms | 104.2 ms | 7.05 ms | 4 |
| [WebGL2 Safe](phase-05/webgl.json) | 1280 × 720 | 647 / 800 | 140.3 | 7.1 ms | 76.7 ms | 2.82 ms | 1 |

GPU time covers the full scene, sampled via Three.js GPUTimer about once every 15 frames after warm-up. The mean GPU cost and p95 frame intervals supported keeping the requested limits. The slowest High and WebGL2 frames exceeded the fixed-step catch-up cap. These short tests do not establish extended thermal performance.

Balanced completed 3,600 simulation steps at 0.316 ms per step including effects updates. It logged 78 clipmap recenters, 12 launches, 12 landings and 11 impact bursts. The final frame used 135 draws. GPU timing used 190 samples. The renderer's memory counter measures tracked allocations and does not include all device or browser memory.

`pnpm test --disableConsoleIntercept` passed 51 tests across six files. The [effects tests](../tests/unit/wake.test.ts) cover idle, throttle, braking, cornering, age, caps, reset, landing foam, lens decay, moving spray positions and matching world-space texels after recentering. Two simulations driven by the same input, one with effects and one without, yielded identical state snapshots every second over ten seconds. The Phase 04 ten-minute physics trace still completed 72,000 steps with 192 launches and 192 landings. `pnpm build` passed strict TypeScript and Vite with bundle size warnings for shared graphics and the Rapier-containing ride.

The [retention check](phase-05/retention.json) measures eight post-collection samples spaced by five simulation seconds. Between the first and last samples the clipmap recentered 117 times. All samples reported 40,394,372 tracked bytes, 92 geometries, 12 textures and 22 programs. The JavaScript heap fluctuated by about 0.2 MiB and ended 149,320 bytes above its starting value. Backing storage changed by 18 bytes. There was no growth in tracked rendering resources over this interval. Browser instrumentation, the existing simulation and renderer still allocate temporary objects. A finite check cannot exclude all long-term leaks.

`pnpm ocean:check` verified 75 swell samples and 84 folded surface samples against GPU readback, with maximum errors of 0.000018 m and 0.000595 m respectively. Both renderers advanced. `pnpm ride:check --fallback` passed the original acceleration, steering, boost, brake, reverse, pause, input clearing, reset and crest checks on WebGL2. Focus events in that test are synthetic.

---

# Phase 04 — 27 December 2026

[Free ride](http://localhost:5173/) starts the S76 in Big Wave. [Calm](http://localhost:5173/?ride&sea=calm) is useful for steering practice. Hold W from reset to encounter a traveling crest. The boat is free to turn away. The chase camera follows the interpolated hull heading and samples water along its line of sight to clear waves behind the stern.

Use W/↑ for throttle, A/D or ←/→ for steering, S/↓ to brake then reverse, Shift with throttle for boost and trim, and Space to brake and brace. R returns to the starting position, selected sea, full health and zero time. Esc pauses or resumes. Losing focus pauses the ride. Both focus changes clear held controls. H hides the HUD. The sea button changes wave energy over four simulation seconds.

[Approach](phase-04/approach.jpg) · [Launch](phase-04/launch.jpg) · [Crossing](phase-04/crossing.jpg) · [Water contact](phase-04/contact.jpg) · [Browser profile](phase-04/profile.json)

## Boat and wave model

- [BoatConfig](../src/boat/BoatConfig.ts) holds game tuning in SI units. The S76 origin is the loaded centre of mass, with +Y up, −Z forward and +X starboard. Rest height is 0.29 m above the water, placing the keel about 0.54 m below it. Mass is 1,650 kg. Principal moments are 5,400, 6,400 and 1,420 kg·m² around X, Y and Z. Rapier 3D WASM 0.21.0 integrates a dynamic body with a convex V-hull proxy and continuous collision detection.
- Each [simulation step](../src/boat/Simulation.ts) queries the existing WaveField at five port/starboard pairs. Their areas in m² balance the vessel's weight at rest in 1,025 kg/m³ water under 9.81 m/s² gravity. A probe displaces its area times positive depth, capped at 2.85 times its share of static displacement. Loads sum as forces in N and torques about the centre in N·m.
- Each contact sees the body's linear velocity plus angular velocity crossed with its lever arm. Normal approach speed includes surface motion and travel along the slope. Horizontal resistance uses local orbital velocity, with stronger drag sideways. Heave damping starts at 12 s⁻¹ and increases on fast entry. Planing lift rises with squared forward water speed up to 7.1 m/s² near 19.5 m/s before the trim and fore-aft weighting. Upward load per point is limited to 135 N/kg times the point's mass share.
- Forward thrust reaches 10,100 N, with up to 1.24× boost. Holding the brake below 0.55 m/s forward for 0.22 s engages reverse, limited to 4,200 N and tapering to zero at 8 m/s astern. Steering applies lateral force at the motor with a speed-dependent target up to 0.78 rad/s. Steering wheel, outboard, trim and propeller follow the controls.
- [BreakerFrame.support](../src/ocean/BreakingWave.ts) inverts the same displaced cross-section used by the shader. Point height relative to the underside selects the upper or lower surface in the fold. Independent lip and whitewater volumes apply surge, downward loading, extra drag and thrust loss. This is an approximation of contact with the moving sheet. It preserves the air gap under the lip.
- Loss of all wet contact removes thrust and water support. After 50 ms dry the HUD reports flight. Gravity drives descent. Re-entry adds at most 5,610 N·s of vertical impulse. Closing speeds above 17 m/s damage the hull. Bracing reduces damage. Inversion costs eight health points and triggers assisted righting torque. Zero health cuts engine power until reset. Only spawn and manual reset place the body directly.
- [FixedStep](../src/core/FixedStep.ts) runs at 120 Hz with at most eight steps per frame. Excess whole steps after a stall are counted and discarded for both boat and ocean. The substep fraction interpolates position, orientation, joints, sea strength and wave time between consecutive [BoatState](../src/boat/BoatState.ts) snapshots.

## Checks and limits

`pnpm test` passed 42 tests across five files. [Ride tests](../tests/unit/ride.test.ts) include force directions, pressure limits, heave and roll damping, a flat-water drop and the moving Calm waterline. After settling for five seconds in Calm, the mean height error stayed within 5 cm over 15 seconds, with no launches. Other tests cover both turns, braking through neutral, reverse, reset, capsize recovery, braced impacts, continuous collision with a fixed test wall and a breaking lip striking a dry hull at three headings.

- A 20-second input trace produced identical position, orientation, speed and health samples every second under repeated 60 FPS and artificial 30 and 144 FPS frame pacing. Each run executed 2,400 steps. These tests vary the accumulator input, independent of the monitor's refresh rate.
- The ten-minute simulation completed 72,000 finite steps with 192 launches and 192 landings. Peak speed was 23.21 m/s and peak angular speed was 2.17 rad/s. This test ran without rendering. The separate 18-second crest trace reached 2.28 s in the air with a peak relative entry speed of 20.14 m/s and maximum single-step increase in vertical speed of 3.48 m/s.
- `pnpm ocean:check` passed. The maximum matched CPU/GPU error was 0.000018 m in height over 75 swell samples and 0.000595 m in position over 84 folded samples. The original pause, seek, camera and WebGL2 checks passed. `node tools/bench/boat.mjs --draft` verified the separate inspector, orbit, rig and all three LODs.
- `pnpm build` passed strict TypeScript and Vite. Vite warned about the shared graphics bundle (877 kB) and the free ride bundle with embedded Rapier WASM (4,348 kB, 1,676 kB gzip). The ride loads separately from the earlier studies.

`pnpm ride:check` drove the boat using keyboard input in Chrome 159.0.8154.113 on the RTX 3050 A laptop. WebGPU reported NVIDIA Lovelace hardware. The 1920 × 1080 viewport used Balanced at 0.75 scale, rendering 1440 × 810 with LOD0. The final 20-second Big Wave run held W with no steering input. It covered 126.3 m of net horizontal displacement with seven launches and six landings, ending in flight.

| Frame intervals | Mean FPS | Median | p95 | Worst | Physics steps | Dropped | Mean CPU time per step |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 2,475 | 123.75 | 7.0 ms | 13.9 ms | 62.6 ms | 2,400 | 0 | 0.357 ms |

CPU time measures elapsed time around the fixed-step loop including water sampling and Rapier. Frame intervals come from browser animation callbacks. This short run includes a long frame and does not establish sustained thermal performance. The 120 Hz simulation fit its 8.33 ms step budget, so a separate 60 Hz physics fallback was unnecessary and remains untested.

`pnpm ride:check --fallback` hid WebGPU and exercised the same controls and crest passage at 1280 × 720 on NVIDIA hardware WebGL2 with LOD1. Both paths checked throttle, boost, steering, brace, brake, reverse, pause, clearing held input and reset. Playwright keeps tabs focused, so the test dispatched browser blur and focus events directly. OS-level Alt+Tab remains unverified.

---

# Phase 03 — 27 December 2026

The [S76 inspection](http://localhost:5173/?boat) opens by default. [Ocean study](http://localhost:5173/?sea=big) keeps the independent Phase 02 cameras and wave playback. This phase ends at visual and rig inspection. There is no hull integration, thrust, wake or steering simulation.

## Camera comparison

| Capture | Review |
| --- | --- |
| [Close](phase-03/close.png) | The pointed stem, lifting strakes, coloured flanks, rail and raked glass frame the lounge and two bucket seats. The windshield clears the twin consoles. |
| [Side](phase-03/side.png) | The keel enters the water ahead of the cockpit and the stern sits low at the transom. The chine, curved sheer and trim remain legible along the full hull. |
| [Chase](phase-03/chase.png) | The outboard sits between teak swim platforms. The helm, seat backs, foredeck and horizon remain visible over the cowling. |

[Helm instruments](phase-03/helm.png) · [Orbit](phase-03/orbit.png) · [Dry side](phase-03/dry.png) · [Port underside](phase-03/underside.png) · [Distant silhouette](phase-03/distance.png)

Inspection caught reversed triangles on the lower hull, overlapping motor trim and partially hidden instrument ticks. The geometry now uses explicit winding along the strakes, separated cowling trim and gauge faces aligned to their bezels. The dry views expose the propeller, gear case and trim tabs below the waterline.

## Model and rig

- The [editable generator](../tools/boat/build.mjs) directly builds indexed meshes. Run `pnpm boat:build` to write [S76.glb](../assets/boat/S76.glb). The binary is 1,649,448 bytes. It includes three scenes, four-second test animations, 25 metallic-roughness materials and local occlusion baked into the two nearer meshes. No texture images, external services or KTX2 decoders are needed for the model. See the [asset manifest](../assets/boat/LICENSES.md).
- The shell is 7.10 m from stem to transom. Overall rest bounds including the outboard are 7.947 m long, 2.473 m wide and 2.042 m tall. Metres, +Y up, −Z forward and +X starboard. The origin is an estimated loaded centre of mass. A mass distribution and hydrostatic equilibrium have yet to be calculated.
- The static inspection uses the Phase 02 Calm surface at 43 s. The root sits 0.29 m above the sampled centre height. This puts the keel about 0.54 m below water. The test checks a grid of water samples against the designed waterline within 4 cm. A near-hull shading approximation provides local darkening and a broken reflection. No boat shadow is applied in the independent ocean demo.
- The `S76` root is in the default `LOD0` scene. Other scenes use node suffixes `_L1` and `_L2`. `Motor` trims around X, `Rudder` yaws the entire outboard around Y, and `Propeller` spins around local Z. `SteeringWheel` turns about its tilted column. The optional `DriveTest0`, `DriveTest1` and `DriveTest2` clips exercise those joints. The far scene retains the wheel pivot and omits the fine rim. `TabPort` and `TabStarboard` have independent hinges.
- `BowSprayPort`, `BowSprayStarboard`, `SternWakePort`, `SternWakeStarboard` and `HelmCamera` are local attachment points with direction metadata. The Helm view uses the camera socket. The seats, gauges, throttle and chartplotter are visual details only.

## Results

`pnpm test` passed 28 tests across four files, including parsing the GLB, node names, rig motion, bounds, orientation, finite normals, triangle budgets and water contact. `pnpm build` passed strict TypeScript and Vite with the existing shared Three.js chunk size warning (877.48 kB minified). `pnpm boat:check` rebuilt the file byte-for-byte, exercised orbit and rig controls, switched LOD manually and by zoom, and captured the views above. No page, asset or console errors occurred. Chrome warned that it ignores the adapter power preference on Windows. The active backend reported NVIDIA Lovelace hardware WebGPU.

[Profile data](phase-03/profile.json) from Chrome 159.0.8154.113 on the RTX 3050 A laptop at 1920 × 1080. Each forced detail level used the same static side view for five seconds and 720 frame intervals. Draws include the water, sky and shadows. Automatic switching uses distance from the camera to the root with hysteresis around 16–18 m and 41–44 m.

| Scene | Boat triangles | Steady draws | Mean FPS | p95 interval |
| --- | ---: | ---: | ---: | ---: |
| LOD0 | 29,218 | 134 | 144.0 | 7.0 ms |
| LOD1 | 12,986 | 102 | 144.0 | 7.0 ms |
| LOD2 | 4,306 | 52 | 144.0 | 7.0 ms |

These short presentation measurements cover static inspection only. `node tools/bench/boat.mjs --fallback` also passed on NVIDIA hardware WebGL2 at 1152 × 648 with WebGPU hidden. `pnpm ocean:check` passed the original ocean sampling, pause, seek, camera and fallback tests.

---

# Phase 02 — 27 December 2026

Completed the clipmap and traveling breaker on top of Phase 01. Open [Big Wave](http://localhost:5173/) or the [repeatable flight](http://localhost:5173/?sea=big&view=fly). **C** cycles cameras and **P** displays a rolling 240-frame profiler. The [original Swell camera](http://localhost:5173/?sea=swell&view=surface) remains available. Work stops before the boat and gameplay.

## View comparison

These browser captures show the same wave at 3 s, heading 27°, Balanced, with the controls hidden.

| View | What to look for |
| --- | --- |
| [Rising wall](phase-02/wall.png) | A steep green-blue face, broken highlights, a brighter thin lip and whitewater at the foot. |
| [Crest edge](phase-02/edge.png) | The sheet curves back under the lip, leaving a visible air gap and an open shoulder. |
| [Behind the wave](phase-02/behind.png) | The long back of the swell rounds into the crest and blends into the surrounding sea without a separate patch edge. |

No exposed grid gaps, hard ring boundaries or obvious texture repeats were visible in these shots. I also checked the wall at −65° and 118°. The two low cameras now account for crossing swells. Edge follows the bend in the crest and pulls forward as the curl opens during a preset change.

## Surface and contact model

- The original eight-component spectrum, deep-water frequencies and seed `0xb10e` remain in `WaveField`. Calm, Swell and Big Wave gains are 0.145, 1 and 1.14. A four-second cubic fade changes gain and curl strength without restarting the phase or moving the crest origin. A preset change also completes while simulation time is paused.
- `OceanClipmap` builds the indexed centre and surrounding bands once. Their common origin snaps to the coarsest world lattice. Odd vertices morph onto matching coarse samples between 68% and 91% of each level's half-width. The last band stretches to 1,650 m per side from the centre, beyond full horizon fog. Each 90-second flight stayed within roughly 1 km of the origin. World rebasing was unnecessary for the tested routes. Precision at very large world coordinates remains untested.
- `BreakingWave` folds the central mesh using animated Hermite cross-sections along a traveling crest. Its continuation shares the ring vertex program. The section returns to zero offset and slope at both ends and tapers across the shoulder. The horizontal fold fades from 38 to 85 m from the camera. The extra lift fades from 92 to 235 m. The horizontal tangent reverses twice. Parametric tangents give normals on the underside. Estimated optical thickness and viewing angle control green transmission. Foam moves with the wave. No FFT or full fluid solver is required.
- Use `WaveField.sample(x,z,t)` for the major swells, `BreakerFrame.point(s,q,t,train)` for the local folded sheet in the full-detail zone and `BreakerFrame.hazards(x,y,z,t)` for independent lip and whitewater weights. The folded sheet can have several heights at the same horizontal location. The hazard weights approximate contact volumes. Hull forces and collision response are outside this phase.

## Quality budgets

Each level count includes the inner surface. Caps apply to ocean triangles. These resolutions are the maxima at a 1920 × 1080 viewport. WebGL2 selects Safe.

| Quality | Internal resolution | Levels | Near cell | Snap | Triangles | Cap |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Safe | 1280 × 720 | 3 | 0.625 m | 2.5 m | 88,832 | 100,000 |
| Balanced | 1440 × 810 | 4 | 0.5 m | 4 m | 201,728 | 210,000 |
| High | 1920 × 1080 | 4 | 0.375 m | 3 m | 325,760 | 335,000 |

## Verification

- `pnpm test` passed 17 tests in 3 files. Coverage includes matching boundaries on all sides, reuse across 1,001 camera positions per quality, seed determinism, join slopes, overhang and hazard separation, interrupted fades, camera clearance and forward motion.
- `pnpm build` passed strict TypeScript and Vite. The shared Three.js chunk still triggers a size warning at 835.82 kB minified, 227.29 kB gzip.
- `pnpm ocean:check` matched paused and seek-back pixels and verified the Swell, Calm and camera controls. With WebGPU hidden, the Big Wave scene advanced through hardware WebGL2 at 1280 × 720.
- `pnpm breaker:check` exercised −65° on Safe, 118° on High and 27° on Balanced and verified both preset transitions. Each run compared 75 major swell samples across three presets and 84 folded points at four times through 91 s. The worst absolute height difference was 0.000018 m. Maximum vector errors were 0.000011 for normals, 0.0000871 m/s for velocity and 0.000595 m for folded positions. The comparison uses the shared analytic functions before raster interpolation, distant filtering and fragment detail. Floating-point results agree within tolerance.
- The same check located six actual grid shifts along the flight and compared the frames immediately before and after each at 640 × 360. The largest mean absolute green-channel change was 0.0142 out of 255. No sampled pixel changed by more than 20 levels. This tests representative shifts, with all ring joins checked separately in geometry tests. [Sampling and shift data](phase-02/checks.json)

## Laptop flight results

`pnpm breaker:flight` ran twice on 26 December in foreground Chrome 159.0.8154.113 on Windows. WebGPU reported NVIDIA Lovelace hardware and ANGLE identified the GeForce RTX 3050 A Laptop GPU. Both runs used Big Wave, Balanced at 0.75 scale, a 1920 × 1080 viewport and a 1440 × 810 buffer. The scripted camera varies altitude, bearing and distance, crossing the traveling crest from both sides. Each measurement followed six seconds of warm-up. Traveled distances and shifts come from periodic samples.

| Flight | Duration | Travel | Shifts | Frames/s | Median | p95 / p99 | Longest | Over 33.33 ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| [Initial](phase-02/flight-initial.json) | 90.001 s | 1,312 m | 406 | 143.42 | 6.9 ms | 7.1 / 7.1 ms | 187.8 ms | 3 |
| [Final](phase-02/flight.json) | 90.002 s | 1,322 m | 410 | 143.42 | 6.9 ms | 7.1 / 7.1 ms | 41.8 ms | 2 |

Both runs passed the Balanced thresholds of at least 45 FPS and p95 at most 22.2 ms. There was no sustained slowdown. The initial long hitch did not recur and its cause is unknown. The final run had isolated 41.8 and 34.7 ms intervals at 26.35 and 52.32 s. These are presentation intervals including browser scheduling. The highest sampled rolling mean CPU time in the final run was 1.45 ms. GPU execution time and physical VRAM residency were not measured.

The final run held four draw calls, four geometries, five textures, six programs and 21,435,638 tracked bytes (20.44 MiB) across 179 samples. After forced collection at the endpoints, JavaScript heap use was 153,360 bytes higher and backing storage was unchanged.

A separate [three-minute retention run](phase-02/retention.json) on 27 December used `pnpm breaker:flight --retention`. It forced garbage collection before each of 13 samples about 15 seconds apart. Across 860 grid shifts, renderer counts, tracked graphics bytes and backing storage stayed fixed. The JavaScript heap rose from 7,458,612 to 7,613,644 bytes in the first 90 seconds, then fluctuated and finished at 7,694,368 bytes (+230 KiB overall). No growing clipmap or graphics allocation was observed. The cause of the small heap increase is unresolved, so long-term JavaScript heap stability remains unverified.

---

# Phase 01 — 26 December 2026

Ocean prototype complete on the Phase 00 foundation. The default page renders the ocean. The original calibration and recovery tests now target `diagnostics.html`. Work stops here before Phase 02.

## Visual record

[Low surface at 0 s](phase-01/surface.png) · [High face at 3 s](phase-01/face.png) · [Drone at 3 s](phase-01/drone.png) · [Live canvas recording](phase-01/flow.mp4)

The three Swell captures come from the browser at 1920 × 1080 with the controls hidden. The live silent MP4 came from the 1440 × 810 drawing buffer at normal speed. FFprobe decoded 1,666 H.264 frames in 30.202 seconds. The encoder uses variable frame times. These are separate from the performance runs.

I reviewed the published [Leo video via AgentPlugins](https://agentplugins.pro/ai-games/claude-opus-5-6/big-wave-surfing/) and the [Wave Ride technical notes](https://github.com/StarKnightt/wave-ride#how-it-works). The comparison focused on the change from a dark trough to a large turquoise face, broken sun highlights and white streaks at the crest. The surfaces here are smoother than Leo's breaking water. Wave Ride describes a curved overhanging sheet and volumetric light integration. BLUEWATER currently uses a single-valued surface and an optical thickness approximation. Curl geometry, flying spray, props and gameplay are outside this phase. No reference assets or source were imported.

Review of the low and drone shots and sampled frames of the recording showed continuous swells, no visible grid seams and glints aligned with the sky's sun. Iterations reduced blown-out sky highlights, replaced distant faceting with wavelength filtering, eased vertical camera clearance, and added short wind ripples and finer foam breakup. The surface camera holds its horizontal position and heading, rising only for water clearance. The drone position is an analytic function of the same clock.

## Implementation and verification

- One continuous mesh has 128 × 128 central cells at 0.5 m spacing and stretched outer strips, totaling 352 × 352 cells. The shader fades short wavelengths at distance to avoid undersampling. A 512 × 512 sky probe supplies reflection and background lighting. A second procedural mipmapped map supplies fine detail.
- Eight seeded directional waves share amplitude, phase, direction, wavelength and deep-water angular frequency. The CPU sampler returns height, analytical normal, surface velocity, foam potential and steepness. The horizontal velocity estimates orbital motion. The vertical component is the exact time derivative. Visual ripples and foam do not displace the hull surface.
- This phase evaluates the analytic solution directly at elapsed simulation seconds. No rigid-body integration is active. The future fixed simulation can evaluate the same function at each tick.
- `pnpm test` passed 6 tests across 2 files. These cover finite values, unit normals, finite-difference derivatives, seeded reproducibility, time controls and Phase 00 diagnostics.
- `pnpm build` passed strict type checking and built both pages. Vite flagged the shared Three.js chunk at 834.38 kB minified, 226.65 kB gzip.
- `pnpm ocean:check` passed. Chrome reproduced identical PNG pixels while paused and after seeking back. It also switched presets and cameras. With WebGPU hidden on an isolated test page, the reduced WebGL2 path advanced on NVIDIA hardware at 1280 × 720.
- The opt-in float readback reuses the TSL swell function and compares 5 positions at 5 times in both sea states. The 50 comparisons gave maximum absolute height error 0.00001644 m, maximum normal vector error 0.00000969 and maximum velocity vector error 0.00007430 m/s. This checks the analytic field before raster interpolation, distant filtering or fragment detail. There is no per-frame GPU readback in the demo.

## Laptop measurements

Chrome 159.0.8154.113 in a headed temporary profile on Windows, WebGPU enabled. The WebGPU device reported NVIDIA Lovelace and ANGLE reported GeForce RTX 3050 A Laptop GPU. Balanced used a 1920 × 1080 viewport, 1440 × 810 internal rendering and 0.75 scale. Measurements use foreground animation frame intervals after a two-second warmup with controls hidden. They include browser scheduling and presentation. GPU execution time, VRAM residency and AC power state were not measured.

| Run | Intervals | Mean FPS | Median | p95 | p99 | Longest |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `pnpm ocean:flow` | 4,265 in 30.723 s | 138.82 | 6.9 ms | 7.1 ms | 7.4 ms | 770.8 ms |
| `pnpm ocean:flow --time-only` | 4,315 in 30.001 s | 143.83 | 6.9 ms | 7.1 ms | 7.1 ms | 34.7 ms |

Each run had one interval above 33.33 ms. The severe first-run stall did not recur. Its cause is unknown. These figures cover only the Swell surface view. The recording was a separate real-time run after the first measurement. Future gameplay performance remains unmeasured.

---

# Phase 00 — 26 December 2026

Passed on the target laptop. Work stopped at the diagnostic baseline. The folder D:\MyProjects\BlueWater already existed with only 18 temporary PDF renders in tmp/pdfs. There was no project or parent Git repository. Git was initialized here and tmp/ stays ignored. All files are local.

## Evidence and limits

[Chrome capture](chrome.png) and [Edge capture](msedge.png) show the actual diagnostic canvas at the end of each sample. Playwright used separate, fresh, headed profiles, a 1280 × 800 viewport and the Vite development server. The diagnostic uses a 640 × 640 drawing buffer. The normal high-performance preference is a hint. No GPU blocklist overrides, forced WebGPU or software switches were used. The Playwright SwiftShader opt-in was excluded.

Both active WebGPU devices exposed NVIDIA Lovelace. Chromium's GPU reports independently showed enabled compositing and WebGPU with the RTX 3050 A as the ANGLE renderer. Windows listed one video controller. This supports hardware rendering on the target laptop. WebGPU withheld the full model name. Personal browser profile preferences, AC power state, temperatures and GPU execution time were not measured.

The timer counts consecutive requestAnimationFrame intervals after a two-second warmup. FPS = intervals × 1000 / elapsed milliseconds. Median and p95 use nearest rank. Mean CPU submission measures elapsed time around the JavaScript draw call. It excludes the HUD, most browser work and asynchronous GPU execution. A 10-second sample of one calibration draw cannot establish gameplay FPS.

## Host checks

PowerShell commands and observed output follow. Spacing is normalized. The OS memory figures are in KiB, module capacity and disk space in bytes. Installed memory was 12 GiB, with about 649 MiB free at the initial reading. D had 53.48 GiB free and C had 11.12 GiB free.

```text
> nvidia-smi --query-gpu=name,driver_version,memory.total,memory.free --format=csv
name, driver_version, memory.total [MiB], memory.free [MiB]
NVIDIA GeForce RTX 3050 A Laptop GPU, 617.80, 4094 MiB, 1828 MiB

> Get-CimInstance Win32_VideoController | Select-Object Name,DriverVersion,CurrentHorizontalResolution,CurrentVerticalResolution,CurrentRefreshRate
Name                        : NVIDIA GeForce RTX 3050 A Laptop GPU
DriverVersion               : 32.0.16.1780
CurrentHorizontalResolution : 1920
CurrentVerticalResolution   : 1080
CurrentRefreshRate          : 144

> Get-CimInstance Win32_Processor | Select-Object Name,NumberOfCores,NumberOfLogicalProcessors
Name                   NumberOfCores NumberOfLogicalProcessors
----                   ------------- -------------------------
AMD Ryzen 5 7235HS                 4                         8

> Get-CimInstance Win32_OperatingSystem | Select-Object Caption,Version,TotalVisibleMemorySize,FreePhysicalMemory
Caption                                   Version    TotalVisibleMemorySize FreePhysicalMemory
-------                                   -------    ---------------------- ------------------
Microsoft Windows 11 Home Single Language 10.0.26300               12260064             664476

> Get-CimInstance Win32_PhysicalMemory | Measure-Object -Property Capacity -Sum
Count             : 1
Average           :
Sum               : 12884901888
Maximum           :
Minimum           :
StandardDeviation :
Property          : Capacity

> Get-PSDrive -Name D,C | Select-Object Name,Free,Used
Name        Free         Used
----        ----         ----
D    57426804736 161615474688
C    11937243136 278741651456

> node --version
v24.13.0
> npm --version
11.6.2
> pnpm --version
11.25.0
> git --version
git version 2.53.0.windows.1
> git init -b main
Initialized empty Git repository in D:/MyProjects/BlueWater/.git/
```

## Installation and gate output

Terminal colors, the package-manager update banner and intermediate download progress are omitted. The test scripts are in package.json. The lockfile pins transitive packages. Rapier is not used in application code.

```text
> pnpm install
Packages: +49
Progress: resolved 95, reused 0, downloaded 49, added 49, done

dependencies:
+ three 0.188.0

devDependencies:
+ @types/three 0.188.0
+ @webgpu/types 0.1.74
+ playwright 1.66.1
+ typescript 7.1.2
+ vite 8.4.6
+ vitest 5.1.2

Done in 25.1s using pnpm v11.25.0

> pnpm install --frozen-lockfile
Already up to date
Done in 930ms using pnpm v11.25.0

> pnpm dev
$ vite --host localhost --port 5173 --strictPort

  VITE v8.4.6  ready in 553 ms

  ➜  Local:   http://localhost:5173/

> Invoke-WebRequest -Uri 'http://localhost:5173/' -TimeoutSec 5 | Select-Object StatusCode
StatusCode
----------
       200

> pnpm test
$ vitest run

 RUN  v5.1.2 D:/MyProjects/BlueWater

 Test Files  1 passed (1)
      Tests  3 passed (3)
   Start at  21:58:58
   Duration  1.22s (transform 46%, import 39%, worker 9%, tests 6%)

> pnpm build
$ tsc --noEmit && vite build
vite v8.4.6 building client environment for production...
transforming...
✓ 12 modules transformed.
rendering chunks...
computing gzip size...
dist/index.html                   2.14 kB │ gzip:   0.92 kB
dist/assets/index-BJHsxoHd.css    2.35 kB │ gzip:   1.06 kB
dist/assets/index-BOcR2aof.js   836.29 kB │ gzip: 227.46 kB

[plugin builtin:vite-reporter]
(!) Some chunks are larger than 500 kB after minification. Consider:
- Using dynamic import() to code-split the application
- Use build.rolldownOptions.output.codeSplitting to improve chunking: https://rolldown.rs/reference/OutputOptions.codeSplitting
- Adjust chunk size limit for this warning via build.chunkSizeWarningLimit.
✓ built in 926ms

> pnpm baseline
$ node tools/bench/baseline.mjs
chrome 159.0.8154.113 {
  "webgpuStatus": "enabled",
  "compositing": "enabled",
  "glRenderer": "ANGLE (NVIDIA, NVIDIA GeForce RTX 3050 A Laptop GPU Direct3D11 vs_5_0 ps_5_0, D3D11-32.0.16.1780)",
  "api": "WebGPU",
  "name": "nvidia lovelace",
  "acceleration": "Hardware",
  "webgpu": "Active",
  "frames": 1436,
  "elapsedMs": 10000.2,
  "fps": 143.597,
  "medianMs": 6.9,
  "p95Ms": 7.1,
  "cpuMeanMs": 0.978
}
msedge 159.0.4402.78 {
  "webgpuStatus": "enabled",
  "compositing": "enabled",
  "glRenderer": "ANGLE (NVIDIA, NVIDIA GeForce RTX 3050 A Laptop GPU Direct3D11 vs_5_0 ps_5_0, D3D11-32.0.16.1780)",
  "api": "WebGPU",
  "name": "nvidia lovelace",
  "acceleration": "Hardware",
  "webgpu": "Active",
  "frames": 1404,
  "elapsedMs": 10000.1,
  "fps": 140.399,
  "medianMs": 6.9,
  "p95Ms": 7.2,
  "cpuMeanMs": 1.255
}

> pnpm test:browser
$ node tools/bench/recovery.mjs
WebGPU loss cleared sample and retry resumed rendering
WebGL2 loss cleared sample and retry resumed rendering
```

## Observations

The initial restricted shell could not access CIM or resolve the package registry. The first server inside that shell timed out from both browsers. The Windows queries, dependency installation and loopback server succeeded in the host context. The final checks above used that reachable server.

The build reported one bundle-size warning. The baseline needs the Three.js renderer immediately. Review loading and chunk boundaries as the game grows. The recovery check used Chrome fault injection in separate pages, including simulated WebGPU absence for the WebGL2 path. The normal baseline pages used unmodified browser APIs.
