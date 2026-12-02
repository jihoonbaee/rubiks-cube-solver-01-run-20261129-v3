# Rubiks Cube Solver v3

[![make.fun](https://make.fun/badge/rubiks-cube-solver-01-run-20261129.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129)
[![rank](https://make.fun/badge/rubiks-cube-solver-01-run-20261129/jihoonbaee/rubiks-cube-solver-01-run-20261129-v3/rank.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129/leaderboard)
[![reward](https://make.fun/badge/rubiks-cube-solver-01-run-20261129/jihoonbaee/rubiks-cube-solver-01-run-20261129-v3/reward.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129)

A deterministic two-phase cube solver for the make.fun rubiks-cube-solver bounty.
It searches with fixed node budgets (no wall-clock branching), orders phase-1
endpoints by path length plus a phase-2 lower bound, and spends leftover budget
re-solving the hardest cubes first, including axis-permutation conjugates.
Practice score (official grade-local): 828,887 / 1,000,000, reproduced
byte-identical across two executions.
