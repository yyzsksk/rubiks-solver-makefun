// Rubik's Cube solver for make.fun's rubiks-cube-solver bounty (program/v1).
// Reads every /input/<id>/cube.txt, writes /output/<id>/solution.txt.
//
// The search core is Herbert Kociemba's two-phase algorithm as implemented by
// cubejs 1.3.2 (MIT; see NOTICE and LICENSE, files cube.mjs / twophase.mjs,
// the same code make.fun's house baseline ships). Where the house baseline
// stops at the first solution of at most 22 moves from a single view, this
// entry spends the set's wall budget on finding shorter ones:
//   * it keeps searching (first: false) with the length cap tightened to one
//     below the best solution so far, under a node budget;
//   * it also solves the inverse cube and inverts that move sequence back,
//     which reaches different two-phase searches and often a shorter line;
//   * every candidate is replayed on the cube before it is accepted, so an
//     answer that does not solve the cube is never written.
// Time is shared across the set: each cube first gets a guaranteed
// baseline-grade solution, then the remaining budget improves the cubes in
// turn.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Cube, moveName } from './cube.mjs';
import { initTables, solve } from './twophase.mjs';

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

/** The inverse cube: solving it and inverting the move list solves the original. */
function inverseCube(c) {
  const inv = new Cube();
  for (let i = 0; i < 8; i++) {
    inv.cp[c.cp[i]] = i;
    inv.co[c.cp[i]] = (3 - c.co[i]) % 3;
  }
  for (let i = 0; i < 12; i++) {
    inv.ep[c.ep[i]] = i;
    inv.eo[c.ep[i]] = c.eo[i];
  }
  return inv;
}

/** The move list that undoes `moves`. */
function invertMoves(moves) {
  const flip = [2, 1, 0];
  return moves.slice().reverse().map((m) => ((m / 3) | 0) * 3 + flip[m % 3]);
}

/** True when applying `moves` to `cube` solves it. */
function solves(cube, moves) {
  return cube.clone().apply(moves).isSolved();
}

initTables();
const ids = readdirSync(I).sort();
const cubes = ids.map((id) => {
  const cube = Cube.fromFacelets(readFileSync(join(I, id, 'cube.txt'), 'utf8').trim());
  if (cube === null) throw new Error(`${id}/cube.txt names no cube`);
  return { id, cube };
});

const globalDeadline = Date.now() + 52_000;
const best = new Map(); // id -> moves array

// Pass 1: a guaranteed solution for every cube, exactly the baseline's grade.
for (const { id, cube } of cubes) {
  const { moves } = solve(cube, { maxLength: 22, first: true });
  if (moves && solves(cube, moves)) best.set(id, moves);
}

// Pass 2: spend what is left shortening solutions, cube by cube. For the
// current length cap, both views are tried with escalating node budgets
// (about 22M nodes/sec locally); a view gives up on a cap only at the
// largest budget, and a found solution re-tightens the cap.
const BUDGETS = [2_000_000, 8_000_000, 32_000_000, 128_000_000];
cubes.forEach(({ id, cube }, idx) => {
  let current = best.get(id);
  if (!current) return;
  const left = cubes.length - idx;
  const softDeadline = Math.min(globalDeadline, Date.now() + Math.max(1_500, (globalDeadline - Date.now()) / left));
  const inv = inverseCube(cube);
  const views = [
    { view: cube, mapBack: (m) => m },
    { view: inv, mapBack: invertMoves },
  ];
  while (current.length > 14 && Date.now() < softDeadline) {
    let improved = false;
    for (const { view, mapBack } of views) {
      for (const nodes of BUDGETS) {
        if (Date.now() >= softDeadline) break;
        const { moves } = solve(view, { maxLength: current.length - 1, nodes, first: false });
        if (!moves) continue; // escalate the budget for this view and cap
        const candidate = mapBack(moves);
        if (candidate.length < current.length && solves(cube, candidate)) {
          current = candidate;
          best.set(id, current);
          improved = true;
        }
        break; // a search that finished (found or exhausted) at this budget settles the view for now
      }
      if (improved || Date.now() >= softDeadline) break;
    }
    if (!improved) break;
  }
});

for (const { id } of cubes) {
  const moves = best.get(id) ?? [];
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), moves.map(moveName).join(' ') + '\n');
}
