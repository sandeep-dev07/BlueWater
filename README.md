# BLUEWATER

Phase 03 opens on the S76 powerboat in a fixed Calm sea. The [Phase 02 breaker](http://localhost:5173/?sea=big), [Phase 01 Swell view](http://localhost:5173/?sea=swell&view=surface) and [Phase 00 diagnostics](http://localhost:5173/diagnostics.html) remain available.

## Run on Windows

Use Node 24.13.0 and pnpm 11.25.0, the versions tested here. From the project directory in PowerShell run

```powershell
pnpm install --frozen-lockfile
pnpm dev
```

## Inspect the S76

Open [localhost:5173](http://localhost:5173/) in Chrome or Edge. Drag to orbit, right-drag to pan and scroll to zoom. Press **C** for Close, Side, Chase, Orbit and Helm views. **L** cycles automatic and forced detail levels. **H** toggles controls. Double-click the canvas to restore them. **Dry view** removes the water and unlocks the underside. **Test rig** animates steering, trim and the propeller while the hull stays fixed.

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
| `pnpm test` | Check the exported model, pivots, sockets, seam and waterline tests, wave math, rendering budgets, timing and adapter classification. |
| `pnpm boat:check` | Rebuild in memory, compare the GLB byte-for-byte, inspect camera views, exercise the rig and measure all three LODs. |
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

The shared waves, procedural textures, TSL graph and grid live in `src/ocean`. The prototype entry point is `src/prototype.ts`. The clock and profiling code are in `src/core`. The earlier diagnostic entry point is `src/main.ts`. See the [technical specification](docs/TECH_SPEC.md) and [phase record](docs/PHASE_STATUS.md) for scope, timings and visual evidence.
