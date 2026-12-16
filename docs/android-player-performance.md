# Android player list performance

Measured on 16 December 2026 with the live tournament data in Dream Team 1.0.4, starting at commit `e11860a`. The emulator ran Android 15 (API 35), ARM64, 1280 × 2856 at 60 Hz. Results apply to this setup. Physical devices and different datasets may behave differently.

## React rendering

From Overview, open Teams → Players, load the second page with More players and return to the top. With 32 players loaded, expand and collapse the first player nine times, allowing 600 ms between taps. Compare the 18 updates that changed row expansion.

| Metric | Original | Memoized player card |
| --- | ---: | ---: |
| DirectoryRow renders per tap | 32 | 1 |
| Total DirectoryRow renders | 576 | 18 |
| Median expansion render | 12.77 ms | 2.98 ms |
| Median collapse render | 11.27 ms | 2.14 ms |
| Median across all taps | 11.88 ms | 2.42 ms |
| Slowest render | 44.78 ms | 3.70 ms |

Each player card receives the player object, an expansion flag and the stable state setter. Only the expanded card receives action controls. Switching directly between players re-rendered two rows and moved both actions to the new selection.

The instrumented builds used the release native APK, Hermes optimization, the profiling Fabric renderer selected by Callstack Inspector 0.1.1, and an unminified Metro bundle with development mode off. The Inspector bridge failed to register the renderer, so measurements used React Profiler's actualDuration around LeaguePlayers and a DirectoryRow render counter. These times exclude independent press feedback updates and do not measure end-to-end input latency. The instrumentation was temporary.

## Standard release

The ARM64 build used the project's release configuration with R8 and local debug signing. Three cold starts took 285, 260 and 307 ms to initial display according to Android Activity Manager. Session restoration was interrupted during this series and a new login was needed. The timings do not establish when the authenticated screen became interactive.

For each standard APK, load the same 32 live players. Collect three runs of six taps each, then three runs of a 580 ms swipe up and a 580 ms swipe down. Reset Android gfxinfo before each run. Process CPU is the change in user and system ticks from /proc over the full run, with 10 ms resolution. Memory is proportional set size from dumpsys meminfo.

| Metric | Original | Memoized player card |
| --- | ---: | ---: |
| Six taps, CPU ms per run | 310, 280, 270 | 240, 260, 220 |
| Six taps, p95 frame time per run | 17, 17, 18 ms | 29, 17, 18 ms |
| Tap frames flagged as janky | 36 / 56 | 37 / 58 |
| Scroll frames flagged as janky | 9 / 357 | 8 / 359 |
| Scroll CPU ms per run | 640, 660, 600 | 560, 550, 600 |
| PSS at the end of the runs | 164.2 MiB | 151.2 MiB |
| APK bytes | 42,908,166 | 42,910,110 |

Median process CPU time for six taps dropped from 280 to 240 ms. The small number of frames during discrete taps and nearly unchanged jank rates leave visible smoothness unresolved. One memory sample per build cannot establish a memory improvement. A physical device trace of input through presentation would help explain the tap frame deadlines.
