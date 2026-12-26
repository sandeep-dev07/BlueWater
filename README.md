# BLUEWATER

Phase 01 is an interactive ocean prototype. It opens on the low Swell view. The separate [Phase 00 diagnostics](http://localhost:5173/diagnostics.html) remain available for the calibration sweep and device checks.

## Run on Windows

Use Node 24.13.0 and pnpm 11.25.0, the versions tested here. From the project directory in PowerShell run

```powershell
pnpm install --frozen-lockfile
pnpm dev
```

Open [localhost:5173](http://localhost:5173/) in Chrome or Edge. Choose Calm or Swell and switch between Surface and Drone with **C**. Space pauses and resumes when the canvas has focus. Scrub to freeze a moment. The speed control cycles through 1×, 2×, 0.25× and 0.5×. Press **H** to hide or restore the controls, or click the canvas to restore them.

| Reproducible view | Local link |
| --- | --- |
| Low surface | [Swell at 0 s](http://localhost:5173/?paused&t=0&clean) |
| High wave face | [Swell at 3 s](http://localhost:5173/?paused&t=3&clean) |
| Drone wide | [Swell at 3 s from above](http://localhost:5173/?paused&t=3&view=drone&clean) |
| Calm | [Calm at 0 s](http://localhost:5173/?paused&sea=calm&clean) |

## Verify

Run these commands from a second terminal with the development server active. The browser checks open temporary Chrome profiles on a visible desktop. Leave the page in the foreground during timing and recording.

| Command | Purpose |
| --- | --- |
| `pnpm test` | Check wave derivatives and determinism, frame statistics and adapter classification. |
| `pnpm build` | Check strict types and build both local pages in `dist/`. |
| `pnpm ocean:check` | Compare GPU floats to CPU samples, check repeatable pixels, refresh the three screenshots and exercise the WebGL2 path with WebGPU hidden. |
| `pnpm ocean:flow` | Measure 30 seconds at Balanced resolution and capture a separate live 30-second MP4. |
| `pnpm baseline` | Run the original 640 × 640 calibration on Chrome and Edge. |
| `pnpm test:browser` | Exercise the calibration page's WebGPU and WebGL2 loss and recovery. |

Use `pnpm preview` after building to serve the compiled site at [localhost:4173](http://localhost:4173/). Stop a local server with Ctrl+C.

## Project map

The shared waves, procedural textures, TSL graph and grid live in `src/ocean`. The prototype entry point is `src/prototype.ts`. The clock and profiling code are in `src/core`. The earlier diagnostic entry point is `src/main.ts`. See the [technical specification](docs/TECH_SPEC.md) and [phase record](docs/PHASE_STATUS.md) for scope, timings and visual evidence.
