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
