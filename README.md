# BLUEWATER

Open [BLUEWATER](http://localhost:5173/) and choose a ride with the arrow keys and Enter or click a mode. Press **C** to change view or **Esc** to pause, see the controls and change settings. The [Phase 03 inspector](http://localhost:5173/?boat), [Phase 02 breaker](http://localhost:5173/?sea=big), [Phase 01 Swell view](http://localhost:5173/?sea=swell&view=surface) and [Phase 00 diagnostics](http://localhost:5173/diagnostics.html) remain available.

## Run on Windows

Use Node 24.13.0 and pnpm 11.25.0, the versions tested here. From the project directory in PowerShell run

```powershell
pnpm install --frozen-lockfile
pnpm dev
```

## Start a ride

On the [main menu](http://localhost:5173/) choose the Free Ride sea, choose a graphics profile and select a mode. Up and Down move between modes. Enter launches the selected ride. The timed events keep their own sea states. [Settings](docs/phase-11/preferences.jpg) includes motion and flash reduction, six audio controls, the guide and debug instruments. **Restore defaults** keeps best scores.

**Auto** selects Balanced for recognized higher-performance WebGPU adapters and Safe for uncertain or lower-power hardware. WebGL2 and software fallback use Safe. Switch profiles from the menu or while paused. A change rebuilds local ocean detail and clears temporary spray and wake history. It preserves position, score and the simulation clock.

The first 30 seconds of riding include short hints. Press **G** or click **Skip** to dismiss them. Replay them by enabling **30-second guide** in Settings. Press **Esc → Return to main menu** to quit a ride. To exit completely, close the tab. No account is required. Best scores and preferences are saved only in the current browser on this local address.

For the local release run `pnpm build` and `pnpm preview`, then open [the production game](http://localhost:4173/). Keep the server running for new tabs and reloads. After the game and audio have loaded, a ride can continue offline. If graphics stop, use **Retry in Safe graphics**. You can save the current input replay before retrying.

## Modes

**Big Wave Challenge** gives you two minutes to keep the hull and momentum intact. Hold W and steer towards the shoulder arrow. Use Shift to build speed up the face. Brace with Space on hard entries. Carve across steep water and link clean landings within six seconds to build a multiplier up to 3×. Leaving the breakers, idling and getting caught in whitewater drain momentum. The results show your scored distance, top speed, face and crest time, controlled air, landings and crashes.

**Time Trial** gives you 60 seconds to pass eight numbered gates in order. Pass between the orange buoys in the forward direction. Look for the teal pair to plan your next turn. Circle back to the approach side if you miss. The clock starts after the three starting lights. Each restart rotates the course automatically.

**Free Ride** starts immediately. Pick a heading, explore, reverse, or change the sea whenever you want.

### Audio

Click a mode or select it with Enter to start sound. With a direct ride link, click the water first. **M** mutes everything. **Esc → Settings → Audio** has separate sliders for master volume, engine, ocean and wake, weather, wildlife and coast, and interface. **Reduced sound** softens impacts, thunder and high frequencies. Press **P** for engine RPM and audio status.

Try carving past a breaker, then switch from chase to the helm with **C** twice. The windshield softens the wind. Switch again to orbit in the drone and listen as the motor changes sides. [Watch a recorded ride with stereo audio](docs/phase-10/ride.mp4).

### Weather in Free Ride

Press **T** or click the sky icon to cycle [Daylight](http://localhost:5173/?ride&sea=calm), [Sunset](http://localhost:5173/?ride&sea=calm&weather=sunset) and [Storm](http://localhost:5173/?ride&weather=storm). Each change takes eight seconds of game time. Sunset keeps the current sea. Storm builds a heavier, steeper sea with breaking crests, rain and windblown spray. Press **T** again to return to daylight and your previous sea, or use the sea button during a storm to return to Calm.

**Esc → Settings → Reduce flashes** disables the distant cloud glow. The preference stays in this browser. The two timed events keep daylight and their original sea states.

### Explore the islands

Start in [Calm](http://localhost:5173/?ride&sea=calm) for a clear view of the coastline. Press **N** or click the name above the compass to cycle destinations. Follow the gold arrow relative to the bow. The numeric range points to a specific landmark, and the chart zooms in automatically.

- **Cape Sol** has a striped lighthouse high above the cliffs. Slow down before reaching the beach.
- **Emerald Cay** has a palm-lined lagoon. Steer around the six yellow buoys in Free Ride. They stop or deflect the hull on contact. Their bells get louder as you approach. A hit makes a hollow knock.
- **The Narrows** has a natural rock arch. Approach from the east or west and stay near the middle of the opening.

There is open water beyond the 5 × 5 km chart. If the S76 runs aground, press **R** to return to deep water. [Island views and performance checks](docs/PHASE_STATUS.md)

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
| G | Skip the 30-second guide |
| H | Toggle the display |
| M | Mute or restore sound |
| N | Cycle the Free Ride destination |
| T | Cycle Daylight, Sunset and Storm in Free Ride |
| P | Toggle frame timing and rendering statistics |
| F | Enter or exit fullscreen |

Tab and Shift+Tab move through the menu. Use Enter or Space to activate a control and the arrow keys to adjust a selection or slider. Settings include camera selection, drone sensitivity, reduced motion, audio levels, debug instruments and fullscreen. Reduced motion levels the horizon, fixes FOV, softens pitch changes and disables lens drops. Successful records, camera sensitivity, reduced motion and audio preferences stay in this browser.

The chart is north-up. Cyan shows heading, the dotted line is your recent course and pale blue curves show nearby breaking crests. Free Ride uses a variable scale. Timed modes keep the 50 m range rings. The wave reading estimates the height between the local trough and crest. Esc pauses the countdown and audio. Select **Return to main menu** to choose another ride.

Free ride uses Rapier 3D WASM at 120 Hz. Try turning hard after five seconds of throttle in Calm to see the two wake arms follow the old course. Braking stops new prop wash. In Big Wave, hard landings briefly scatter water across the edges of the view. See the [phase record](docs/PHASE_STATUS.md) for tuning and verification.

The [Balanced ride](http://localhost:5173/?ride&quality=balanced) allows 2,000 active spray particles. [Safe](http://localhost:5173/?ride&quality=safe) allows 800 and [High](http://localhost:5173/?ride&quality=high) allows 4,000. WebGL2 uses Safe.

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

For the RTX 3050 A laptop, leave **Auto · Balanced** selected at 1080p. See the [Phase 12 report](docs/phase-12/REPORT.md) for measured frame times, the [scene data](docs/phase-12/metrics.csv) and reproduction instructions. The performance runner starts and closes its own production server on port 4173. Run `pnpm build` first. Use `pnpm perf --tag=after` for the seven scenes or `pnpm perf --tag=after --soak --profiles=balanced` for one continuous ten-minute run. It checks the hardware adapter before driving.

Run these commands from a second terminal with the development server active. The browser checks open temporary Chrome profiles on a visible desktop. Leave the page in the foreground during timing and recording.

| Command | Purpose |
| --- | --- |
| `pnpm test` | Check the model, waves, waterline, force limits, steering, collisions, recovery, ten minutes of simulated driving, frame pacing and rendering budgets. |
| `pnpm player:check` | Check the player menus, persistence, navigation, graphics recovery and ten restarts. Add `--preview` to run against the built game and test offline play. |
| `pnpm audio:check` | Run the headless Chrome sound checks. Add `--record` to save the live game canvas and stereo mix to `test-results/bluewater-audio.webm`. |
| `pnpm boat:check` | Rebuild in memory, compare the GLB byte-for-byte, inspect camera views, exercise the rig and measure all three LODs. |
| `pnpm ride:check` | Drive with keyboard events, check braking, reverse, pause, input clearing, reset, crest and landing, then profile a 20-second live run. |
| `pnpm ride:check --fallback` | Exercise the same controls on the reduced WebGL2 renderer. |
| `pnpm camera:check` | Reproduce four views, the 720p chase and pause/settings captures at the same Big Wave instant. |
| `pnpm camera:check --live --draft` | Verify camera controls, keyboard menu, pause, gate sound, HUD, resize, fullscreen and driving controls. |
| `pnpm modes:check` | Exercise all modes with controlled browser frame times. Refresh screenshots and replay fixtures in docs/phase-07. |
| `pnpm modes:check --live` | Run two minutes of survival on the browser clock and check restart. |
| `pnpm modes:check --fallback` | Check a gate race, idle loss and WebGL context loss in hardware WebGL2. |
| `pnpm world:check --headless` | Capture six island views, test streaming and drive to the coast on hardware WebGPU without a visible window. Add `--draft` to leave the saved test fixtures untouched. |
| `pnpm world:check --fallback` | Check the same scenery and physical approach using WebGL2 Safe. |
| `pnpm world:atlas` | Regenerate the original compressed island material atlas locally. |
| `pnpm weather:check` | Verify CPU and GPU wave parity, paused transitions, saved flash settings and adaptive quality. Capture five views. Add `--draft` to keep captures under test-results. |
| `pnpm weather:check --live` | Drive 95 seconds in headless Chrome through nine weather changes. Add `--fallback` for a 36-second WebGL2 run. |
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

## Reproduce a run

Use **Save input replay** in Pause or Results. The JSON contains the initial sea, seeds, fixed-tick input changes, event log and final measurements. For a local replay, set the file path in PowerShell and run the simulation test. It reconstructs the ride from controls and checks the events and outcome.

```powershell
$env:BLUEWATER_REPLAY = 'docs/phase-07/trial-2.json'
pnpm test tests/simulation/replay.test.mjs
Remove-Item Env:BLUEWATER_REPLAY
```

## Project map

The game starts in [ride.ts](src/gameplay/ride.ts). The [mode manager](src/gameplay/ModeManager.ts) handles transitions and input recording. The [voyage rules](src/gameplay/Voyage.ts) track scores and gate crossings. The [boat simulation](src/boat/Simulation.ts) reads [helm input](src/input/Helm.ts) at a [fixed rate](src/core/FixedStep.ts). The shared waves, procedural textures, TSL graph and grid live in `src/ocean`. The prototype entry point is `src/prototype.ts`. The earlier diagnostic entry point is `src/main.ts`. See the [technical specification](docs/TECH_SPEC.md) and [phase record](docs/PHASE_STATUS.md) for scope, timings and visual evidence.
