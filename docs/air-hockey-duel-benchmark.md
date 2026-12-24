# Air Hockey Duel headless benchmark

The benchmark imports the same shared controller and fixed-step physics used by Air Hockey Duel. It runs in Node without a browser, rendering loop, network, or alternate physics implementation.

## Run it

```sh
node shared/air-hockey-duel/benchmark.mjs --seed 42 --trials 200
```

The CLI writes one JSON object to stdout. `--seed` is a nonnegative safe integer and `--trials` is a positive integer; both are optional (`1` and `200` by default). Invalid arguments or an engine error produce a nonzero exit status. The report includes the root seed, each scripted trial's derived seed and launch vector, drill/self-play scores, tick counts, and a measured throughput sample.

The exported `runScriptedShotDrill` API accepts an optional `difficulty` profile ID (`casual`, `club`, `competitive`, `expert`, or `unbeatable`) to run the same deterministic drill against a selected bot profile. Omitting it preserves the original full-limit baseline. Repeating a run with the same seed, profile, configuration and horizon reproduces the drill output; it is headless regression evidence, not browser gameplay validation.

## Determinism and scenario boundaries

Each incoming-shot trial starts from a fresh match. A small seeded PRNG chooses a lane within the puck-radius-adjusted top goal opening, a bounded horizontal velocity, and an upward-moving incoming speed toward the top goal (clamped by the configured puck speed). The launch vector and derived trial seed are included in `drills.scenarios`, so a reported drill can be reconstructed. A save is counted once when a shot that entered the bot half is returned across center into the player half. The stationary player mallet remains in the drill so a return can still be blocked by the shared physics.

Self-play runs `chooseBotCommand` for the top bot against the same controller applied to a reflected bottom-side state. The reflection mirrors puck and mallet y positions about `centerY`, negates vertical velocities, swaps mallet roles and score perspective, and reflects the bottom command's y velocity back before passing it as `humanVelocityTarget`. `selfPlay.mirrorInitialState` records the initial transformed state for auditing. Self-play is bounded to 3,600 ticks per point-to-win target (at least 3,600 ticks); `completed` and `termination` disclose whether a match ended naturally or hit the cap.

The scripted-drill default horizon is 1,800 ticks (15 seconds at 120 Hz) per incoming trial with the standard configuration. It is derived from table height and the slowest scripted speed, with a hard cap of 20,000 ticks; it is a finite observation horizon, not a guarantee that the trajectory reached a goal. A trial without a goal by the cap terminates with `termination: "tick-limit"` and `completed: false`. The optional `maxTicksPerTrial`, `maxTicks`, and `initialState` arguments on the exported runners are bounded regression-test hooks; the CLI uses the default limits. The PRNG and observed metrics are deterministic for the same seed, configuration, and limits. Wall-clock throughput is intentionally not deterministic.

## Metric definitions

The top-level report includes raw counts alongside rates:

- `incoming`: scripted incoming-shot trials.
- `saves`: incoming trials returned across center into the player half, counted at most once per trial; `saveRate = saves / incoming`.
- `attempts`: every bot offensive crossing into the opposing half (drill returns plus both self-play sides, including a self-play serve leaving center). Multiple returns in one drill trial each count as an attempt; `drills.scenarios[].attempts` exposes that per-trial count. `drills.completedTrials` counts trials that observed a goal before termination; `drills.horizonLimitedTrials` counts those that reached their tick limit without a goal. Per-trial `completed` and `termination` fields make the distinction explicit. `goals` is the goals observed; attempts and goals are observed only up to each trial's termination, not estimates of eventual totals. `shotAccuracy = goals / attempts` uses those observed counts.
- A scenario's `outcome: "saved-no-goal"` means a save occurred but no goal was observed before the trial terminated; it is not a goal-completed trial. Check `completed` and `termination` to distinguish goal completion from a horizon-limited result.
- `ownGoals` / `selfGoalCount`: goals into a bot's own opening when that bot was the last mallet contact attributed by the benchmark's swept state-segment check. Conceded goals are also visible in drill and self-play scores and are not automatically labeled own-goals.
- `score.drills` reports `bot` and `opponent`; `score.selfPlay` reports `topBot` and `bottomBot`.
- `ticks` is the total number of ticks actually advanced by drills and self-play. `ticksPerSecond` is measured in a separate mirrored controller-plus-physics loop for that many ticks; it does not change game metrics.

If a rate has a zero denominator, the JSON value is `null`, not `NaN` or infinity. The first baseline has no gameplay-quality pass threshold.

## 2D interception check and difficulty snapshot

Incoming interception candidates now pass a bounded 2D check rather than relying only on one-dimensional arrival time. The check advances a no-contact puck forecast through the shared fixed-step physics, advances the bot toward a bounded approach waypoint with the selected profile's speed and acceleration caps, and requires a swept puck/mallet-circle contact before the predicted crease crossing. The candidate search is capped at 240 ticks per controller decision. The predictor and the actual-state own-goal guard are unchanged. The forecast omits player contact, so this remains headless controller evidence rather than a complete match model.

On 2026-12-21, 100 trials for each of seeds 71, 202, and 2401 produced the following per-profile aggregates, with an 1,800-tick cap per trial:

| Profile | Saves / 300 | Attempts | Goals | Own goals | Goal-completed | Horizon-limited |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Casual | 252 | 407 | 102 | 7 | 109 | 191 |
| Club | 252 | 416 | 102 | 9 | 113 | 187 |
| Competitive | 253 | 455 | 113 | 7 | 123 | 177 |
| Expert | 252 | 503 | 98 | 9 | 111 | 189 |
| Unbeatable | 252 | 499 | 142 | 7 | 150 | 150 |

Save totals are nearly flat and not monotonic across difficulty. Attempts and horizon-limited counts also vary, so this matrix does not establish a reliable difficulty ranking, match quality, or invincibility. The shots are synthetic and do not represent human-play distributions.

The updated seed-42 full-limit baseline recorded 169 saves from 200 incoming trials, 318 drill crossings, 103 self-play crossings, 421 total attempts, 98 goals, and 3 own goals. Its drill terminated with 98 goal-completed and 102 horizon-limited trials; the self-play match completed 7–0 in 21,259 ticks. These counts replace the earlier benchmark snapshot and remain finite-horizon evidence, not gameplay validation.

## Forecast reuse microbenchmark

The controller now creates one lazy no-contact puck forecast per decision and reuses its segments across incoming-crossing candidates. Candidate-specific bot movement and swept-contact checks remain separate. The forecast uses the production puck integrator; the actual-state own-goal guard and analytical predictor are untouched.

A local Node diagnostic compared five timed rounds of 60 paths × 30 fixed steps for the previous full `stepSimulation` plus farthest-corner ghost-mallet path against `createPuckForecaster`. Median forecast-step speedups were 4.74× for straight travel, 5.56× for the bank case, and 5.28× for the off-axis case. These figures isolate the puck forecast kernel and are not whole-controller or browser frame-time measurements.

After the optimization, rerunning the same three-seed, 1,500-trial difficulty matrix reproduced every aggregate in the table above exactly. That supports unchanged seeded benchmark behavior, not a gameplay-quality claim.

## Browser frame-pacing diagnostic

**Unoptimized browser baseline (2026-12-21).** The first Chromium attempt at `http://127.0.0.1:5173/` failed with `net::ERR_CONNECTION_REFUSED` while Vite listened only on `[::1]:5173`. Vite was restarted with an IPv4 host binding before the successful retry. In a new Ardia tab, the visible catalog’s **Air Hockey Duel → Play game** control opened the game; the same tab used `?duelPerf=1`.

Ardia Chromium **159.0.8154.112** (DevTools `Browser.getVersion`), host **macOS 27.4** (`sw_vers`), **2,546 × 1,184 CSS px** viewport at DPR **1**, and **Unbeatable** selected before Start. Physical display refresh rate was not verified. The automated play window lasted **65.086 s** without a restart: basic puck tracking for the first 12 s, then aimed strikes through normal board clicks. Read-only game-state samples recorded 10 fast incoming crossings into the bot half (speed ≥600 and upward component ≥350 table units/s at the first observed sample after crossing). The match was still in progress at **You 3–Bot 4**. This verified real in-game movement and crossings from automated play, not natural human gameplay.

| Hook metric | Returned value |
| --- | ---: |
| Sample count | 3600 |
| Frame interval p50 / p95 (ms) | 16.69999999999709 / 18.59999999999127 |
| Callback work p50 / p95 (ms) | 0.10000002384185791 / 0.30000001192092896 |
| Controller p50 / p95 (ms) | 0 / 0.20000001788139343 |
| Render p95 (ms) | 0.10000002384185791 |
| Over-budget callbacks (>16.7 ms) | 0 |
| Mean controller share of over-budget work | `null` (no over-budget callbacks) |
| Capped catch-up callbacks / maximum fixed steps | 0 / 3 |

The hook retains at most 3,600 callbacks, so the metrics describe the retained end-of-run window, not the entire 65.086 s. Frame interval and callback work are different measurements: a frame-interval p95 above the callback budget does not imply an over-budget callback.

**Task 5 controller decision.** Across 3,600 retained samples, controller-work p95 per RAF callback was 0.2000000179 ms, below the >2 ms trigger. Zero callbacks exceeded the 16.7 ms callback-work budget, so `controllerShareOfOverBudgetWork` was `null`; the ≥0.25 share trigger requires at least one over-budget sample. Neither branch qualified. The controller was not the measured limiting path in this instrumented local development-browser run. This is not a cross-device or whole-game guarantee.

**Ardia CPU profile (Duel renderer, sampled leaf self-time).** `requestAnimationFrame` (718.549 ms), Duel’s `frame` callback (131.635 ms), `setTimeout` (10.509 ms), and `run` (5.733 ms) led the named renderer self-time samples. The next named Duel functions were `advancePuck` (2.884 ms), `applyDragAndDamping` (2.178 ms), `correctPuckPosition` (2.050 ms), and `drawMallet` (1.935 ms). The largest buckets were `(idle)` (62,028.731 ms) and `(program)` (2,282.452 ms). Temporary trace outside Git: `/var/folders/c0/6ppkflzj5sbf0c98svxykkcm0000gn/T/duel-task2.zb9bKL/air-hockey-duel-before.json` (959,270 trace events).

This is one local, instrumented Vite development run. Profiling and automation can affect timings; this is not proof of smooth gameplay, physical refresh rate, or cross-device performance.

## Future PPO wrapper boundary (notes only)

No learning code belongs in the benchmark module. A later adapter can observe normalized puck position relative to table bounds, puck velocity relative to `puck.maxSpeed`, mallet positions relative to their half-table bounds, mallet velocities relative to `mallet.maxSpeed`, normalized score, and a clipped/finite spin feature. Keep the observation order and normalization constants versioned with the wrapper.

The action can be a two-component target velocity normalized to `[-1, 1]`, scaled to the configured maximum mallet speed, vector-clamped, and passed to the existing `botCommand` or mirrored `humanVelocityTarget` input. `stepSimulation` remains authoritative for acceleration and speed limits. Reset each episode from an explicit seed and a fresh `createInitialState`/`startMatch`; do not use global randomness or wall-clock state in observations, resets, or rewards.

An eventual reward can grant positive value for a save or a goal and apply substantially stronger penalties for a conceded goal or own-goal (for example, `+0.5` for a save, `+1` for scoring, `-2` for conceding, and `-3` for an own-goal; those example weights are not approved gameplay tuning). PPO training, models, services, and learned-policy runtime are **not included** here.

## Limitations

- Drills are seeded straight/low-angle synthetic shots, not a distribution learned from human matches.
- Self-play is the current scripted controller against its mirrored copy, not an independent opponent or human-play study.
- A shot attempt is each offensive-half crossing, not a subjective judgment of shot quality; one incoming drill can produce multiple attempts while contributing at most one save. Drill attempt and goal aggregates are observed before each finite horizon/goal termination, not eventual trajectory totals. The simple swept-segment last-touch attribution can miss a contact and goal occurring within one physics tick.
- A time-capped self-play run is partial; consult `completed` and `termination` rather than treating its score as a full match result.
- Throughput depends on the host, Node version, load, and JIT warm-up. It is a local measurement, not a performance guarantee.
- Passing headless tests or obtaining a metric report does not establish that the browser game is balanced, fun, or physically realistic. Browser and physical-device gameplay checks remain separate.

## Task 6: post-change browser comparison (2026-12-21)

Matched Chromium 159.0.8154.112 in Ardia, macOS 27.4, viewport 2,546 × 1,184 CSS px, DPR 1, canvas 478 × 638 CSS px at (858.5, 501.546875), focused/visible, Unbeatable before Start. Opened a new session-owned tab on the catalog with `?duelPerf=1` already set (Task 2 reloaded the catalog to opt in). Used the same 65 s Task 2 pointer script; the click targets follow the live puck, not a fixed replay. Before → after: 65.086 → 65.024 s, 449 → 444 board clicks, 591 → 529 visible state reads (all reads visible both runs), 20 → 15 observed upward crossings, 10 → 8 fast by the same speed/vertical-velocity criteria. Neither run restarted or finished: 3–4 at tick 7812 → 2–0 at tick 7419.

| Retained hook metric | Task 2 before | Task 6 after |
| --- | ---: | ---: |
| Samples (capacity 3,600) | 3600 | 3546 |
| RAF interval p50 / p95 (ms) | 16.69999999999709 / 18.59999999999127 | 16.69999999999709 / 18.599999999998545 |
| Callback work p50 / p95 (ms) | 0.10000002384185791 / 0.30000001192092896 | 0.10000002384185791 / 0.5999999642372131 |
| Controller work p50 / p95 (ms) | 0 / 0.20000001788139343 | 0.09999996423721313 / 0.30000001192092896 |
| Render p95 (ms) | 0.10000002384185791 | 0.10000002384185791 |
| Callbacks with work >16.7 ms | 0 | 36 |
| Mean controller fraction on over-budget callbacks | `null` | 0.38890153714382336 |
| Catch-up-capped callbacks / maximum fixed steps | 0 / 3 | 46 / 8 |

Interval percentiles were effectively unchanged; callback p95 roughly doubled, with more over-budget and catch-up-capped callbacks. The no-regression expectation is **not established**. The hook does not report a render share; ratios of percentiles would not supply it. Task 3’s cache/command comparisons support less repeated static drawing at unchanged geometry, not faster rendering: measured render p95 did not fall. Task 5 correctly left the controller unchanged on baseline evidence. The post-run controller p95 still does not exceed 2 ms, but its mean share on 36 over-budget callbacks exceeds 0.25. Reproduce and investigate this separately before considering controller edits; these two local, instrumented matches do not establish causation or perceived smoothness.

Renderer sampled leaf self-time (ms), before → after, using Task 2’s signed-delta ranking: `requestAnimationFrame` 718.549 → 1972.134; Duel `frame` 131.635 → 115.341; `setTimeout` 10.509 → 90.061; `run` 5.733 → 17.898; `advancePuck` 2.884 → 36.397; `applyDragAndDamping` 2.178 → 0.916; `correctPuckPosition` 2.050 → 2.215; `drawMallet` 1.935 → 17.182. Idle/program still dominate (62028.731 / 2282.452 → 53049.311 / 8456.316). After: `lerpMalletEnd` 123.579 and `chooseBotCommand` 100.141; browser/extension activity is included. Of 388,035 paired samples, 7,600 time deltas were negative (e.g. summed `drawImage` −14.109 ms is not a physical cost). Rankings are noisy signed weights, not inclusive timing or proof of a bottleneck. After trace: `/var/folders/c0/6ppkflzj5sbf0c98svxykkcm0000gn/T/duel-task6.vWAbtr/air-hockey-duel-after.json`, outside Git.

Checks: `npm run test:air-hockey-duel` 93/93; `npm test` 292 passed, 0 failed, 2 Bandle skips of 294, no flake/retry; `npm run lint` 0 warnings/errors, 156 files; `npm run build` passed (2,323 modules; >500 kB advisory: index 523.76 kB and WordHunt 2,062.73 kB); `git diff --check` silent success. Task 4 verified a natural 1–7 finish and stable idle cursor, not actual document hidden→visible delivery or its first restored frame. Physical refresh, physical touch/device, human play and screen-reader behavior were not verified.
