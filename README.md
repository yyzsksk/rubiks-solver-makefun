# Rubik's Cube solver

A 3x3x3 Rubik's Cube solver for make.fun's "Build the best Rubik's Cube
solver, 29 November 2026" bounty. It reads every scrambled cube under
`/input/<id>/cube.txt` and writes a solving move string to
`/output/<id>/solution.txt`, all ten cubes of a set within one wall budget.

## Approach

The search core is Herbert Kociemba's two-phase algorithm as implemented by
cubejs 1.3.2 (MIT — see `LICENSE` and `NOTICE`; files `cube.mjs` and
`twophase.mjs`). This entry's own contribution is in `main.ts`, the search
orchestration around that core:

- Every cube first gets a guaranteed solution the baseline's way (first
  solution of at most 22 moves).
- The remaining wall budget is then spent shortening solutions: the solver
  keeps searching with the length cap tightened to one below the best so
  far, with escalating node budgets.
- It also solves the **inverse cube** and inverts that move sequence back,
  which reaches different two-phase searches and often a shorter line.
- Every candidate is replayed on the cube before being accepted, so an
  answer that does not solve the cube is never written.

On the kit's practice set this scores about 6,600/10,000 against the house
baseline's 5,650 (solutions of 16–22 moves vs the baseline's 21–22).

## Local run

```sh
mkdir -p out
MAKEFUN_INPUT_DIR=<dir with i001..i010/cube.txt> MAKEFUN_OUTPUT_DIR=out node main.ts
```
