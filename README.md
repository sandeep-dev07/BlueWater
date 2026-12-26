# BLUEWATER

Phase 00 is a local graphics diagnostic for the planned powerboat game. It draws a single Three.js TSL calibration sweep and measures foreground frame intervals. The ocean, gameplay and audio are future work.

## Run on Windows

Use Node 24.13.0 and pnpm 11.25.0, the versions tested here. From the project directory in PowerShell run

```powershell
pnpm install --frozen-lockfile
pnpm dev
```

Open [localhost:5173](http://localhost:5173/) in Chrome or Edge. Leave the tab visible for 12 seconds. A complete run stops the sweep and holds the result. **Run again** reloads the page with a new graphics context. A hidden tab discards an unfinished sample. If a graphics context is lost, **Retry graphics check** starts over.

## Verify

Run these commands from a second terminal while the development server is active.

| Command | Purpose |
| --- | --- |
| `pnpm test` | Check timing, adapter classification and label cleanup in Vitest. |
| `pnpm build` | Check strict types and build the local site into `dist/`. |
| `pnpm baseline` | Run the installed Chrome and Edge sequentially with Playwright, print hardware evidence and frame statistics, and save screenshots under `test-results/`. |
| `pnpm test:browser` | Exercise WebGPU device loss and WebGL2 fallback, context loss and retry in isolated Chrome pages. |

Both browser checks use temporary profiles and require a visible desktop. The scripts close their own browser windows on exit. The target laptop check expects NVIDIA WebGPU and RTX 3050 A evidence. A different GPU or a browser hiding its model can render the page while leaving this specific check unconfirmed. No browser flags enable unsupported GPU features.

Use `pnpm preview` after building to serve the compiled site at [localhost:4173](http://localhost:4173/). Stop a local server with Ctrl+C.

## Project map

- `src/core` contains timing and adapter classification. `src/render` contains the calibration draw. `src/main.ts` manages foreground sampling, failures and the UI in `index.html` and `src/ui`.
- Module directories reserve space for input, ocean, boat, world, gameplay and audio. Asset, tool and test directories are organized by purpose.
- [Technical specification](docs/TECH_SPEC.md) records the future game requirements. [Phase 00 record](docs/PHASE_STATUS.md) includes machine readings, commands, output and screenshots.
