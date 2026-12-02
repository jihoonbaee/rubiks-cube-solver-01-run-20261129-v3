# BUILD-REPORT — rubiks-cube-solver-01 v3 (round 3 recovery)

Work dir: `/tmp/rubiks-v3`. Deadline: 2026-12-02 12:00 UTC. Node budgets only;
no wall-clock branching. All measurements below are from this session's
`grade-local` runs on the kit's practice set, driver `process`.

## Score progression

| stage | practice score / 1,000,000 | /10,000 | notes |
|---|---:|---:|---|
| v2 two-phase baseline | 670,078 | 6700.78 | fixed node budget |
| v3 first improvement | 784,084 | 7840.84 | phase-2 lower-bound endpoint ordering |
| v3 adaptive regression | 698,753 | 6987.53 | wall-clock budget redistribution |
| step 1 recovery | 784,084 | 7840.84 | adaptive code removed, ordering restored |
| **step 2 final** | **810,338** | **8103.379** | leftover-budget targeted re-solve |

Official measure:

```
node cli/makefun.mjs grade-local --kit <rubiks kit> --bot /tmp/rubiks-v3 --driver process --json
```

Final result: `status=finished`, `passed=true`, `answered=10/10`,
`score=810338`, `l1.reproduced=true`.

## Step 1 — remove the adaptive regression

The regressed version had added `Date.now()` wall-clock measurements, a
`HARD_PAR` bonus pool, and per-cube phase-2 depth overrides. That starved the
normal rounds and dropped the score to 698,753.

Step 1 restored the non-adaptive schedule:

- fixed `TOTAL_NODES`, no clock reads, no time-dependent branch;
- uniform per-round/per-variant work allowance;
- phase-1 endpoints sorted by `path.length + phase-2 lower bound` before
  phase-2 deepening (the change that produced 784,084).

Step 1 practice result: 784,084 (7840.84/10,000), 10/10 answered, single-run
wall 38.85 s.

## Step 2 — pure-addition leftover pass

The baseline search is unchanged in kind and outcome. A reserve is carved from
the tail of the baseline rounds:

- `TOTAL_NODES = 230,000,000`, `RESERVE = 45,000,000`;
- rounds stop before consuming the reserve; on practice this still produces the
  same baseline solutions as step 1 (i004/i008 = 19, i006/i009 = 18, others
  already final);
- remaining nodes are spent only on cubes whose current answer is longer than
  17 moves, longest first;
- each such cube continues its existing frontier rounds (deeper phase-2 search)
  with a 24,000,000-node cap;
- a new answer is kept only when it is shorter; otherwise the previous answer
  stands.

On practice the leftover pass shortens i004 from 19 to 15 moves. No cube got
worse. If the pass had lowered the total, step 2 would have been reverted; it
did not lower it, so it is kept.

## Final per-instance results (practice)

| instance | moves | points ×1000 |
|---|---:|---:|
| i001 | 16 | 812,500 |
| i002 | 17 | 822,837 |
| i003 | 16 | 812,500 |
| i004 | 15 | 896,889 |
| i005 | 17 | 908,651 |
| i006 | 18 | 683,951 |
| i007 | 16 | 812,500 |
| i008 | 19 | 698,615 |
| i009 | 18 | 832,099 |
| i010 | 17 | 822,837 |

## Step 3 — determinism and wall budget

Two independent executions were written to separate output directories:

```
run 1: 37,818 ms
run 2: 35,753 ms
diff -r det1 det2  ->  empty (byte-identical)
```

`grade-local` independently reports `l1.reproduced=true` (its two executions
matched exactly). The run uses no clock or environment-dependent branch; its
only inputs are `/input` and `/bot`, and its work is bounded by node counts.

Wall: each execution is under the 60 s grader limit. The grader flagged
`wall_budget_over_half` (a soft note that one execution used more than half the
budget); it is not a timeout or failure. `grade-local` total wall for two
executions plus scoring was 79.2 s.

Solution sha256 (run 1; run 2 identical):

```
i001 051b44eb4b79c385bb0c30a01bd9f82e49576f934888df171031bb48d904384e
i002 e46f8ae04f915040000b5109a7966ac16546eb068d4756ea74da45e224a919d5
i003 f09424e0924af5cdc0b9ef47856e6d4cb5e0b032a943de4428fa086ac73bf31f
i004 bc865b37fcaaadb761a21220a79b3728545db0f00853f229581e8211631976f7
i005 cb9bfed306157ceb90ad0c6c3c959104796b86c4cd14fb33a04210bf3da5e66a
i006 c8facf83d9c07e16cd40afee7ea627beb003ceef1c496295710dfe8cefcec988
i007 027d1f4d90c88f4900805aa9602c06904ce460b16e3edd24c8ebe1e408d096ad
i008 fa58c184d489f8f49a1dab005543a5fdc9d66b3c8177b7f6b796965534e3dd3d
i009 40cb7bed83accc892b572d5116d5b56c8d48f2cd6fc85fb1b30d433850b284f0
i010 19eec6dff7d1db28b55c4eb976c891bc8599b0f2f7aa2e4dadc7e3e270ee588c
```

## Entry files

`main.ts` (driver/search, this session), `cube.mjs` and `twophase.mjs` (kit
baseline, MIT, NOTICE retained), `LICENSE`, `NOTICE`, plus this report. Entry
size is far below the 1 MiB limit (grade-local measured 46,552 bytes before
this report). No network, no secrets, no files outside `/bot`, `/input`,
`/output`, `/tmp`.

## Round 4 — 828,887

Hardest-cube first claim on the reserve budget plus axis-permutation conjugates
for cubes still above 17 moves after the leftover pass. Verified with the
official grade-local: total 8288.869/10000 (828,887), passed=true,
reproduced=true (two executions byte-identical), wall under the 60 s grader
budget. Progression: 670,078 (v2) -> 784,084 -> 810,338 -> 828,887.
