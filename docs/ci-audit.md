# Horsemen CI audit · 2026-12-13

GitHub runs from [Nov 20](https://github.com/forsvn-labs/horsemen/actions/runs/44696434270)
through [Dec 13](https://github.com/forsvn-labs/horsemen/actions/runs/49094499507):
147 Verify runs and 3 automatic dependency graphs. Of 591 jobs, 541 passed,
22 failed and 28 macOS jobs were cancelled before the first step. Exclude
only those 28 from job timings.

## Seconds, p50 / p95

| Job | n | Wait | Setup | Run | Job |
| --- | ---: | ---: | ---: | ---: | ---: |
| macOS 3.10 | 133 | 4 / 603 | 31 / 42 | 190 / 259 | 215 / 299 |
| macOS 3.14 | 133 | 3 / 604 | 9 / 12 | 189 / 278 | 195 / 287 |
| Ubuntu 3.10 | 147 | 3 / 3 | 10 / 15 | 82 / 113 | 93 / 125 |
| Ubuntu 3.14 | 147 | 3 / 4 | 7 / 13 | 99 / 133 | 109 / 142 |
| update-pip-graph | 3 | 3 / 3 | 1 / 2 | 43 / 44 | 44 / 46 |

Reproduce with `gh run list --limit 150 --json databaseId,event,createdAt,updatedAt`
and `gh api repos/forsvn-labs/horsemen/actions/runs/ID/jobs` for each ID.
Wait ends at job start. Setup ends when “Verify both interfaces” or “Run
Dependabot” starts. Run includes uploads and cleanup through job completion.
Job excludes wait. Use the median and nearest-rank p95 separately per column.

PR result time is `updatedAt - createdAt`, including failures and cancellations.
Across 80 PR runs it was **271.5 / 1,085 s**. Historical queue delays dominate
the tail: [one macOS job](https://github.com/forsvn-labs/horsemen/actions/runs/46679502369)
waited 3,807 s. The matrix now runs in parallel, cancels superseded PRs and
uses a blobless checkout. Compare against the current workflow, not the old queue.

## Current baseline

Seven runs with Bun setup, including three PR results:
[53](https://github.com/forsvn-labs/horsemen/actions/runs/49087391752),
[59](https://github.com/forsvn-labs/horsemen/actions/runs/49093228903) and
[76 s](https://github.com/forsvn-labs/horsemen/actions/runs/49086853883).
That is **59 / 76 s**, with too few samples to estimate the tail reliably.

| Job | Wait | Setup | Run | Job |
| --- | ---: | ---: | ---: | ---: |
| macOS 3.10 | 4 / 10 | 14 / 21 | 34 / 44 | 48 / 65 |
| macOS 3.14 | 3 / 4 | 14 / 17 | 33 / 44 | 49 / 58 |
| Ubuntu 3.10 | 3 / 3 | 9 / 10 | 16 / 26 | 23 / 36 |
| Ubuntu 3.14 | 2 / 3 | 8 / 12 | 17 / 23 | 26 / 32 |

[PR #78](https://github.com/forsvn-labs/horsemen/actions/runs/49093228903)
spent 33 s verifying on both Macs. On 3.14 the CLI file took 26.93 s,
the two process models took 27.69 s plus 3.84 s for replays, and the wheel
build took 16.58 s in parallel. All exercise fresh Python processes. Prime
CLI imports once, inside the time budget, before the read-only `-B` runs.
Do not share bytecode between commits, interpreters or machines.

The frozen Bun install took 1 s on Ubuntu 3.10. There is no Docker build,
database, TS compiler, Vitest, Jest or lint/format pipeline. `bun test`
1.4.3 reported 56 passes in 3.89 s but omitted all three `test*.cjs`
files (6 results). Keep Node for that coverage and the Tear Node adapter.

## Regression inventory

Run `python -B scripts/verify.py --jobs 2 --output NEW_DIRECTORY` with the
[prerequisites](../CONTRIBUTING.md#verify). On local macOS 3.14 the baseline
was 14.19 s. Each CI artifact includes individual test names and timings
in `distribution-tests.log`, the Node logs and `verification.json`.

| Suite | Cases | What breaks if removed |
| --- | ---: | --- |
| anatomy_scan | 18 | Manifest scope, tool versions, line attribution, secret redaction |
| binary | 19 | Unsafe links, stale evidence, wrong provider ID, account or selector |
| cli | 7 × 2 | Initialization, handoff, symlinks, Git boundaries, migration, checks and viewer in source **and** installed wheel |
| distribution | 14 | Missing files, unsafe ZIP contents, mode, license, size, reproducibility or overwrite |
| gui, gui_images, gui_links, local_workspace | 5 + 2 + 2 + 3 | Origin, session, path, image, link and workspace isolation errors |
| migrate_v3 | 17 | Data loss, stale anchors, dirty edits, symlinks or incomplete rollback |
| records_v3, skill | 11 + 11 | Invalid dates, missing proof, examples counted as records, broken templates or managed blocks |
| verify | 5 | Lost failures, missing files, serial ordering and parallel scheduling |
| workspace | 24 | Wrong membership, ignored paths, worktrees, color collisions, unsafe writes or incorrect roll-up |
| Worker, catalog, setup | 32 + 11 + 3 | Token disclosure, cross-origin reads, public/private confusion, unsafe grants and wrong pinned catalog |
| Viewer rules | 6 | Unsafe Markdown/media, corrupt blobs, Python parity and unregistered images |
| Tear properties | 10 | Divergent Git/plain masters, invalid URLs, missing tool findings, malformed manifests and viewer routing |
| Tear models and pins | 2 × 4 runs + 3 replays | Concurrent refresh races, preview writes, lost proof queries and broken incoming links |

Retain all 138 Python source cases, 7 installed cases, 62 Node results,
both models and all three replays. The [queue](https://github.com/forsvn-labs/horsemen/actions/runs/49094357522)
requires all four jobs. Standard public GitHub runners cost $0.
