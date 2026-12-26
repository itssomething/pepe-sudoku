/*
 * Sudoku engine: solver, solution counter, puzzle generator and rule checks.
 * A grid is an array of 81 integers in row order, where 0 means an empty cell.
 * The file works as a plain browser script (global `Sudoku`) and as a Node module.
 */
const Sudoku = (() => {
  'use strict';

  const ALL = 0x1ff; // nine bits, one per digit
  const ROW = [];
  const COL = [];
  const BOX = [];
  const PEERS = [];

  for (let i = 0; i < 81; i++) {
    ROW[i] = Math.floor(i / 9);
    COL[i] = i % 9;
    BOX[i] = Math.floor(ROW[i] / 3) * 3 + Math.floor(COL[i] / 3);
  }
  for (let i = 0; i < 81; i++) {
    PEERS[i] = [];
    for (let j = 0; j < 81; j++) {
      if (j !== i && (ROW[j] === ROW[i] || COL[j] === COL[i] || BOX[j] === BOX[i])) {
        PEERS[i].push(j);
      }
    }
  }

  // Clue counts per difficulty. Fewer clues leave more cells to deduce.
  const CLUES = { easy: 40, medium: 33, hard: 28, expert: 24 };

  function bitCount(mask) {
    let n = 0;
    while (mask) {
      mask &= mask - 1;
      n++;
    }
    return n;
  }

  function shuffle(list) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }

  // Builds the used-digit masks for each row, column and box.
  // Returns null if the grid already breaks a rule.
  function buildMasks(grid) {
    const rows = new Array(9).fill(0);
    const cols = new Array(9).fill(0);
    const boxes = new Array(9).fill(0);
    for (let i = 0; i < 81; i++) {
      const d = grid[i];
      if (!d) continue;
      const bit = 1 << (d - 1);
      if ((rows[ROW[i]] | cols[COL[i]] | boxes[BOX[i]]) & bit) return null;
      rows[ROW[i]] |= bit;
      cols[COL[i]] |= bit;
      boxes[BOX[i]] |= bit;
    }
    return { rows, cols, boxes };
  }

  // Backtracking search that always fills the empty cell with the fewest candidates.
  // Returns how many solutions it found, stopping at `limit`.
  // The first solution found is copied into `out` when `out` is given.
  function search(grid, m, limit, randomize, out) {
    let best = -1;
    let bestMask = 0;
    let bestCount = 10;
    for (let i = 0; i < 81; i++) {
      if (grid[i]) continue;
      const mask = ~(m.rows[ROW[i]] | m.cols[COL[i]] | m.boxes[BOX[i]]) & ALL;
      const count = bitCount(mask);
      if (count === 0) return 0;
      if (count < bestCount) {
        best = i;
        bestMask = mask;
        bestCount = count;
        if (count === 1) break;
      }
    }
    if (best === -1) {
      if (out && !out.filled) {
        for (let i = 0; i < 81; i++) out.grid[i] = grid[i];
        out.filled = true;
      }
      return 1;
    }

    const digits = [];
    for (let d = 1; d <= 9; d++) if (bestMask & (1 << (d - 1))) digits.push(d);
    if (randomize) shuffle(digits);

    const r = ROW[best];
    const c = COL[best];
    const b = BOX[best];
    let found = 0;
    for (const d of digits) {
      const bit = 1 << (d - 1);
      grid[best] = d;
      m.rows[r] |= bit;
      m.cols[c] |= bit;
      m.boxes[b] |= bit;
      found += search(grid, m, limit - found, randomize, out);
      grid[best] = 0;
      m.rows[r] &= ~bit;
      m.cols[c] &= ~bit;
      m.boxes[b] &= ~bit;
      if (found >= limit) break;
    }
    return found;
  }

  // Returns a solved copy of the grid, or null if the grid has no solution.
  function solve(grid) {
    const masks = buildMasks(grid);
    if (!masks) return null;
    const out = { grid: new Array(81).fill(0), filled: false };
    search(grid.slice(), masks, 1, false, out);
    return out.filled ? out.grid : null;
  }

  // Counts solutions up to `limit`. A proper puzzle returns exactly 1 with limit 2.
  function countSolutions(grid, limit = 2) {
    const masks = buildMasks(grid);
    if (!masks) return 0;
    return search(grid.slice(), masks, limit, false, null);
  }

  // Creates a random puzzle that has exactly one solution.
  // It fills a full grid at random, then removes digits one at a time
  // and keeps a removal only if the puzzle still has one solution.
  function generate(difficulty = 'medium') {
    const target = CLUES[difficulty] || CLUES.medium;
    const out = { grid: new Array(81).fill(0), filled: false };
    search(new Array(81).fill(0), buildMasks(new Array(81).fill(0)), 1, true, out);
    const solution = out.grid;

    const puzzle = solution.slice();
    const order = shuffle(Array.from({ length: 81 }, (_, i) => i));
    let clues = 81;
    for (const i of order) {
      if (clues <= target) break;
      const saved = puzzle[i];
      puzzle[i] = 0;
      if (countSolutions(puzzle, 2) === 1) clues--;
      else puzzle[i] = saved;
    }
    return { puzzle, solution, difficulty, clues };
  }

  // Returns the digits that the rules allow in cell `i`, ignoring the cell's own value.
  function candidates(grid, i) {
    let used = 0;
    for (const p of PEERS[i]) if (grid[p]) used |= 1 << (grid[p] - 1);
    const list = [];
    for (let d = 1; d <= 9; d++) if (!(used & (1 << (d - 1)))) list.push(d);
    return list;
  }

  // Returns the set of cells whose digit repeats in their row, column or box.
  function conflicts(grid) {
    const bad = new Set();
    for (let i = 0; i < 81; i++) {
      if (!grid[i]) continue;
      for (const p of PEERS[i]) {
        if (grid[p] === grid[i]) {
          bad.add(i);
          break;
        }
      }
    }
    return bad;
  }

  // A grid is solved when every cell is filled and no rule is broken.
  function isSolved(grid) {
    return grid.every((d) => d >= 1 && d <= 9) && conflicts(grid).size === 0;
  }

  return { ROW, COL, BOX, PEERS, CLUES, solve, countSolutions, generate, candidates, conflicts, isSolved };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = Sudoku;
