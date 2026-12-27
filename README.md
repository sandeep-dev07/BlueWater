# BLUEWATER

Phase 06 opens on [S76 free ride](http://localhost:5173/) in Big Wave. Press **C** to change view or **Esc** for settings, controls and the optional ring run. The [Phase 03 inspector](http://localhost:5173/?boat), [Phase 02 breaker](http://localhost:5173/?sea=big), [Phase 01 Swell view](http://localhost:5173/?sea=swell&view=surface) and [Phase 00 diagnostics](http://localhost:5173/diagnostics.html) remain available.

## Run on Windows

Use Node 24.13.0 and pnpm 11.25.0, the versions tested here. From the project directory in PowerShell run

```powershell
pnpm install --frozen-lockfile
pnpm dev
```

## Free ride

[Calm](http://localhost:5173/?ride&sea=calm) · [Swell](http://localhost:5173/?ride&sea=swell) · [Big Wave](http://localhost:5173/?ride&sea=big)

Start with Calm to learn the handling. Hold W to accelerate. In Big Wave, reset and hold W to approach the breaking shoulder. The water can carry the boat even in neutral. The sea button cycles through all three presets over four simulation seconds. Use Esc to pause and see the controls.

| Input | Action |
| --- | --- |
| W or ↑ | Throttle |
| S or ↓ | Brake, then hold to reverse through neutral |
| A and D or ← and → | Steer left and right |
| Shift with throttle | Boost and trim assist |
| Space | Brake and brace against impact |
| C | Cycle Chase, Low chase, Helm and Drone |
| Drag or I/J/K/L | Orbit the drone around the boat |
| Wheel or −/+ | Zoom the drone |
| R | Reset trip, health, position and ocean clock in the selected mode and sea. Return to Chase. |
| Esc | Pause, resume or go back from Settings |
| H | Toggle the display |
| P | Toggle frame timing and rendering statistics |
| F | Enter or exit fullscreen |

Tab and Shift+Tab move through the menu. Use Enter or Space to activate a control and the arrow keys to adjust a selection or slider. Settings include camera selection, drone sensitivity, reduced motion, ring sound, debug instruments and fullscreen. Reduced motion levels the horizon, fixes FOV, softens pitch changes and disables lens drops. Camera sensitivity, reduced motion and ring sound are saved locally when available.

The chart is north-up. Cyan shows heading, the dotted line is your recent course and pale blue curves show nearby breaking crests. Each range ring is 50 m. The wave reading estimates the height between the local trough and crest. In **Ring run**, follow gold markers for 90 seconds. Each target reached within 10 m earns one point. Esc pauses the countdown and checkpoint sound. Choose **Return to free ride** in the menu to leave the challenge.

Free ride uses Rapier 3D WASM at 120 Hz. Try turning hard after five seconds of throttle in Calm to see the two wake arms follow the old course. Braking stops new prop wash. In Big Wave, hard landings briefly scatter water across the edges of the view. See the [phase record](docs/PHASE_STATUS.md) for tuning and verification.

The default [Balanced ride](http://localhost:5173/?ride) allows 2,000 active spray particles. [Safe](http://localhost:5173/?ride&quality=safe) allows 800 and [High](http://localhost:5173/?ride&quality=high) allows 4,000. WebGL2 uses Safe.

## Inspect the S76

Open the [model inspector](http://localhost:5173/?boat) in Chrome or Edge. Drag to orbit, right-drag to pan and scroll to zoom. Press **C** for Close, Side, Chase, Orbit and Helm views. **L** cycles automatic and forced detail levels. **H** toggles controls. Double-click the canvas to restore them. **Dry view** removes the water and unlocks the underside. **Test rig** animates steering, trim and the propeller while the hull stays fixed.

[Close](http://localhost:5173/?boat&camera=close) · [Side](http://localhost:5173/?boat&camera=side) · [Chase](http://localhost:5173/?boat&camera=chase) · [Helm](http://localhost:5173/?boat&camera=helm) · [Dry orbit](http://localhost:5173/?boat&camera=orbit&dry&lod=0)

The self-contained [S76.glb](assets/boat/S76.glb) contains three scenes. Edit the [generator](tools/boat/build.mjs) and its local modules, then run `pnpm boat:build`. The offline shading bake can take a minute. See the [asset manifest](assets/boat/LICENSES.md) and [phase record](docs/PHASE_STATUS.md) for the modelling conventions and timing results.

## Ocean study

Open the [ocean study](http://localhost:5173/?sea=big) for independent wave playback. Choose Calm, Swell or Big Wave. Each change takes four seconds. Press **C** to cycle through Surface, Drone, Wall, Edge, Behind and Fly. Fly follows a repeatable camera path across the crest. **P** toggles the profiler. Space pauses and resumes when the canvas has focus. Scrub to freeze a moment. The speed control cycles through 1×, 2×, 0.25× and 0.5×. Press **H** to hide or restore the controls, or click the canvas to restore them.

The default quality is Balanced. Use [Safe](http://localhost:5173/?quality=safe) or [High](http://localhost:5173/?quality=high) to change the resolution and mesh budgets. WebGL2 always uses Safe. The optional `heading` parameter sets the breaker direction in degrees from +Z toward +X.

| Reproducible view | Local link |
| --- | --- |
| Rising wall | [Big Wave at 3 s](http://localhost:5173/?sea=big&view=wall&paused&t=3&clean) |
| Crest edge | [Big Wave at 3 s](http://localhost:5173/?sea=big&view=edge&paused&t=3&clean) |
| Behind the wave | [Big Wave at 3 s](http://localhost:5173/?sea=big&view=behind&paused&t=3&clean) |
| Flythrough | [Follow the moving breaker](http://localhost:5173/?sea=big&view=fly) |
| Low surface | [Swell at 0 s](http://localhost:5173/?sea=swell&paused&t=0&clean) |
| High wave face | [Swell at 3 s](http://localhost:5173/?sea=swell&paused&t=3&clean) |
| Drone wide | [Swell at 3 s from above](http://localhost:5173/?sea=swell&paused&t=3&view=drone&clean) |
| Calm | [Calm at 0 s](http://localhost:5173/?paused&sea=calm&clean) |

## Verify

Run these commands from a second terminal with the development server active. The browser checks open temporary Chrome profiles on a visible desktop. Leave the page in the foreground during timing and recording.

| Command | Purpose |
| --- | --- |
| `pnpm test` | Check the model, waves, waterline, force limits, steering, collisions, recovery, ten minutes of simulated driving, frame pacing and rendering budgets. |
| `pnpm boat:check` | Rebuild in memory, compare the GLB byte-for-byte, inspect camera views, exercise the rig and measure all three LODs. |
| `pnpm ride:check` | Drive with keyboard events, check braking, reverse, pause, input clearing, reset, crest and landing, then profile a 20-second live run. |
| `pnpm ride:check --fallback` | Exercise the same controls on the reduced WebGL2 renderer. |
| `pnpm camera:check` | Reproduce four views, the 720p chase and pause/settings captures at the same Big Wave instant. |
| `pnpm camera:check --live` | Verify camera controls, keyboard menu, pause, ring sound, HUD, resize, fullscreen and driving controls. |
| `pnpm camera:check --fallback` | Check all fixed views on WebGL2, saving images under test-results. |
| `pnpm camera:check --touch --draft` | Exercise two simultaneous inputs in a touch-emulated Chrome viewport. |
| `pnpm wake:check` | Measure 30 seconds of Big Wave at Balanced with GPU timestamps when supported. |
| `pnpm wake:check --safe`, `--high` or `--fallback` | Time the other presets or WebGL2 on a ten-second Calm run under power. |
| `pnpm wake:check --shots --record` | Capture acceleration, a diagonal carve and a landing. Write the local canvas video to `test-results/bluewater-ride.mp4`. |
| `pnpm wake:check --retention` | Check renderer resources and post-collection heap samples separately from frame timing. |
| `node tools/bench/boat.mjs --fallback` | Run a short WebGL2 boat check with WebGPU hidden and save captures to test-results/. |
| `pnpm build` | Check strict types and build both local pages in `dist/`. |
| `pnpm breaker:check` | Compare CPU and GPU results at three headings, inspect six grid shifts, test fades and refresh the three Phase 02 screenshots and checks.json. |
| `pnpm breaker:flight` | Measure a continuous 90-second Big Wave flythrough, check memory and resource counts and write docs/phase-02/flight.json. |
| `pnpm breaker:flight --retention` | Collect 13 memory samples at 15-second intervals in a separate three-minute flight. |
| `pnpm ocean:check` | Check repeatable Swell pixels, float readback and the WebGL2 fallback. Write fresh captures to test-results/. |
| `pnpm ocean:flow` | Measure Swell at Balanced resolution and capture a separate 30-second MP4 in test-results/. |
| `pnpm baseline` | Run the original 640 × 640 calibration on Chrome and Edge. |
| `pnpm test:browser` | Exercise the calibration page's WebGPU and WebGL2 loss and recovery. |

Use `pnpm preview` after building to serve the compiled site at [localhost:4173](http://localhost:4173/). Stop a local server with Ctrl+C.

## Project map

Free ride starts in [ride.ts](src/gameplay/ride.ts). The [boat simulation](src/boat/Simulation.ts) reads [helm input](src/input/Helm.ts) at a [fixed rate](src/core/FixedStep.ts). The shared waves, procedural textures, TSL graph and grid live in `src/ocean`. The prototype entry point is `src/prototype.ts`. The earlier diagnostic entry point is `src/main.ts`. See the [technical specification](docs/TECH_SPEC.md) and [phase record](docs/PHASE_STATUS.md) for scope, timings and visual evidence.
