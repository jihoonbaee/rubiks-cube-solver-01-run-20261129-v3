// Deterministic two-phase search, rubiks-cube-solver-01 v3.
// Coordinates, tables, conjugation, and search are implemented here. The kit
// supplies only the cubie model and move definitions (see NOTICE).
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { BASIC, Cube } from './cube.mjs';

const INPUT = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const OUTPUT = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const TOTAL_NODES = 230_000_000;
const RESERVE = 45_000_000;
const INITIAL_NODES = 200_000;
const P2 = [0, 1, 2, 4, 7, 9, 10, 11, 13, 16];
const ALL = Array.from({ length: 18 }, (_, i) => i);
const FACE = ALL.map((m) => (m / 3) | 0);
const IN_P2 = new Uint8Array(18);
for (const m of P2) IN_P2[m] = 1;
const NEXT1 = Array.from({ length: 7 }, (_, last) => ALL.filter((m) => FACE[m] !== last && FACE[m] !== last - 3));
const OPPOSITE_ORDER = [3, 4, 5, 0, 1, 2].flatMap((f) => [f * 3 + 2, f * 3 + 1, f * 3]);
const NEXT_OPPOSITE = Array.from({ length: 7 }, (_, last) => OPPOSITE_ORDER.filter((m) => FACE[m] !== last && FACE[m] !== last - 3));
const NEXT2 = Array.from({ length: 7 }, (_, last) => P2.map((_, i) => i).filter((i) => FACE[P2[i]] !== last && FACE[P2[i]] !== last - 3));
const FACT = [1, 1, 2, 6, 24, 120, 720, 5040, 40320];

type State = { cp: Int8Array; co: Int8Array; ep: Int8Array; eo: Int8Array };
function identity(): State {
  return { cp: Int8Array.from([0, 1, 2, 3, 4, 5, 6, 7]), co: new Int8Array(8), ep: Int8Array.from([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]), eo: new Int8Array(12) };
}
function fromCube(c: Cube): State {
  return { cp: Int8Array.from(c.cp), co: Int8Array.from(c.co), ep: Int8Array.from(c.ep), eo: Int8Array.from(c.eo) };
}
function multiply(a: State, b: State, out: State): void {
  for (let i = 0; i < 8; i++) {
    out.cp[i] = a.cp[b.cp[i]];
    out.co[i] = (a.co[b.cp[i]] + b.co[i]) % 3;
  }
  for (let i = 0; i < 12; i++) {
    out.ep[i] = a.ep[b.ep[i]];
    out.eo[i] = a.eo[b.ep[i]] ^ b.eo[i];
  }
}
const TURNS: State[] = [];
for (let face = 0; face < 6; face++) {
  let s = identity();
  for (let power = 0; power < 3; power++) {
    const next = identity();
    multiply(s, BASIC[face], next);
    TURNS.push(next);
    s = next;
  }
}
function inverse(s: State): State {
  const out = identity();
  for (let i = 0; i < 8; i++) { out.cp[s.cp[i]] = i; out.co[s.cp[i]] = (3 - s.co[i]) % 3; }
  for (let i = 0; i < 12; i++) { out.ep[s.ep[i]] = i; out.eo[s.ep[i]] = s.eo[i]; }
  return out;
}
function invertMoves(moves: number[]): number[] {
  return moves.slice().reverse().map((m) => 3 * FACE[m] + 2 - m % 3);
}
function rank(a: ArrayLike<number>, count = a.length): number {
  let r = 0;
  for (let i = 0; i < count; i++) {
    let n = 0;
    for (let j = i + 1; j < count; j++) if (a[j] < a[i]) n++;
    r += n * FACT[count - i - 1];
  }
  return r;
}
function unrank(r: number, n: number, out: Int8Array): void {
  const available = Array.from({ length: n }, (_, i) => i);
  for (let i = 0; i < n; i++) {
    const w = FACT[n - 1 - i];
    out[i] = available.splice((r / w) | 0, 1)[0];
    r %= w;
  }
}
function twist(s: State): number {
  let n = 0;
  for (let i = 0; i < 7; i++) n = n * 3 + s.co[i];
  return n;
}
function setTwist(n: number, s: State): void {
  let sum = 0;
  for (let i = 6; i >= 0; i--) { s.co[i] = n % 3; sum += s.co[i]; n = (n / 3) | 0; }
  s.co[7] = (3 - sum % 3) % 3;
}
function flip(s: State): number {
  let n = 0;
  for (let i = 0; i < 11; i++) n = n * 2 + s.eo[i];
  return n;
}
function setFlip(n: number, s: State): void {
  let sum = 0;
  for (let i = 10; i >= 0; i--) { s.eo[i] = n & 1; sum ^= s.eo[i]; n >>= 1; }
  s.eo[11] = sum;
}
const MASKS: number[] = [];
for (let mask = 0; mask < 4096; mask++) {
  let bits = 0;
  for (let x = mask; x; x &= x - 1) bits++;
  if (bits === 4) MASKS.push(mask);
}
const MASK_RANK = new Int16Array(4096);
for (let i = 0; i < MASKS.length; i++) MASK_RANK[MASKS[i]] = i;
function slice(s: State): number {
  let mask = 0;
  for (let i = 0; i < 12; i++) if (s.ep[i] >= 8) mask |= 1 << i;
  return MASK_RANK[mask];
}
function setSlice(n: number, s: State): void {
  let a = 0, b = 8;
  for (let i = 0; i < 12; i++) s.ep[i] = MASKS[n] & (1 << i) ? b++ : a++;
}
function slicePerm(s: State): number {
  return rank(s.ep.subarray(8));
}
function moveTable(size: number, set: (n: number, s: State) => void, get: (s: State) => number, moves = ALL): Uint16Array {
  const out = new Uint16Array(size * moves.length);
  const a = identity(), b = identity();
  for (let i = 0; i < size; i++) {
    set(i, a);
    for (let k = 0; k < moves.length; k++) {
      multiply(a, TURNS[moves[k]], b);
      out[i * moves.length + k] = get(b);
    }
  }
  return out;
}
function prune(aSize: number, bSize: number, aMoves: Uint16Array, bMoves: Uint16Array, width: number, aGoal = 0, bGoal = 0): Uint8Array {
  const size = aSize * bSize;
  const table = new Uint8Array(size).fill(255);
  const queue = new Int32Array(size);
  const start = aGoal * bSize + bGoal;
  table[start] = 0;
  queue[0] = start;
  let head = 0, tail = 1;
  while (head < tail) {
    const v = queue[head++];
    const depth = table[v] + 1;
    const a = (v / bSize) | 0, b = v - a * bSize;
    for (let k = 0; k < width; k++) {
      const n = aMoves[a * width + k] * bSize + bMoves[b * width + k];
      if (table[n] === 255) { table[n] = depth; queue[tail++] = n; }
    }
  }
  return table;
}
const TWIST = moveTable(2187, setTwist, twist);
const FLIP = moveTable(2048, setFlip, flip);
const SLICE = moveTable(495, setSlice, slice);
const SLICE_GOAL = slice(identity());
const CP = moveTable(40320, (n, s) => unrank(n, 8, s.cp), (s) => rank(s.cp), P2);
const EP = moveTable(40320, (n, s) => unrank(n, 8, s.ep), (s) => rank(s.ep, 8), P2);
const SP = moveTable(24, (n, s) => { const p = new Int8Array(4); unrank(n, 4, p); for (let i = 0; i < 4; i++) s.ep[8 + i] = p[i] + 8; }, slicePerm, P2);
const TS = prune(2187, 495, TWIST, SLICE, 18, 0, SLICE_GOAL);
const FS = prune(2048, 495, FLIP, SLICE, 18, 0, SLICE_GOAL);
const TF = prune(2187, 2048, TWIST, FLIP, 18);
const CS = prune(40320, 24, CP, SP, 10);
const ES = prune(40320, 24, EP, SP, 10);

// Three distinct phase-1 axes, each searched forward and backward. Relabel
// cubie colours and positions together; this is conjugation, so it preserves
// turn direction and maps every solution back to the original face names.
const CC = ['URF', 'UFL', 'ULB', 'UBR', 'DFR', 'DLF', 'DBL', 'DRB'];
const EC = ['UR', 'UF', 'UL', 'UB', 'DR', 'DF', 'DL', 'DB', 'FR', 'FL', 'BL', 'BR'];
const FACES = 'URFDLB';
const ROTATIONS = [[0, 1, 2, 3, 4, 5], [1, 2, 0, 4, 5, 3], [2, 0, 1, 5, 3, 4]];
function rotate(s: State, map: number[]): State {
  const out = identity();
  for (const [names, perm, ori, targetP, targetO] of [
    [CC, s.cp, s.co, out.cp, out.co], [EC, s.ep, s.eo, out.ep, out.eo],
  ] as [string[], Int8Array, Int8Array, Int8Array, Int8Array][]) {
    const mapped = names.map((name) => [...name].map((c) => FACES[map[FACES.indexOf(c)]]).join(''));
    const indices = mapped.map((name) => names.findIndex((n) => [...n].sort().join('') === [...name].sort().join('')));
    const width = names[0].length;
    for (let i = 0; i < names.length; i++) {
      const j = indices[i], piece = indices[perm[i]];
      targetP[j] = piece;
      const where = names[j].indexOf(mapped[i][ori[i]]);
      const colour = names[piece].indexOf(mapped[perm[i]][0]);
      targetO[j] = (where - colour + width) % width;
    }
  }
  return out;
}

// The 16 symmetries preserving the U/D axis act on flip+slice independently
// of the other edge coordinates. A representative plus its symmetry is enough
// to index the full phase-1 coordinate (twist, flip, slice). Generate distances
// through 9; an unvisited entry has the admissible lower bound 10. Tables are
// generated from the move model at startup, never supplied as instance data.
function symmetryPruning(): { index: Uint32Array; twist: Uint16Array; prune: Uint8Array } {
  const maps: number[][] = [];
  const sides = [1, 2, 4, 5];
  for (let ud = 0; ud < 2; ud++) for (let r = 0; r < 4; r++) for (let mirror = 0; mirror < 2; mirror++) {
    const map = [ud ? 3 : 0, 0, 0, ud ? 0 : 3, 0, 0];
    for (let i = 0; i < 4; i++) map[sides[i]] = sides[(r + (mirror ? -i : i) + 4) % 4];
    maps.push(map);
  }
  const inverseSym = maps.map((map) => maps.findIndex((other) => map.every((f, i) => other[f] === i)));
  const sf = new Uint16Array(16 * 2048), ss = new Uint16Array(16 * 495), delta = new Uint16Array(16 * 495);
  const st = new Uint16Array(2187 * 16);
  const state = identity();
  for (let sym = 0; sym < 16; sym++) {
    const map = maps[sym];
    const remap = (names: string[]) => {
      const mapped = names.map((name) => [...name].map((c) => FACES[map[FACES.indexOf(c)]]).join(''));
      const pos = mapped.map((name) => names.findIndex((n) => [...n].sort().join('') === [...name].sort().join('')));
      const ori = mapped.map((name, i) => names[pos[i]].indexOf(name[0]));
      return { mapped, pos, ori };
    };
    const edge = remap(EC), corner = remap(CC);
    for (let f = 0; f < 2048; f++) {
      setFlip(f, state);
      let code = 0;
      for (let i = 0; i < 12; i++) if (edge.pos[i] < 11) code |= state.eo[i] << (10 - edge.pos[i]);
      sf[sym * 2048 + f] = code;
    }
    for (let s = 0; s < 495; s++) {
      let mask = 0, code = 0;
      for (let i = 0; i < 12; i++) {
        const isSlice = (MASKS[s] >>> i) & 1;
        const j = edge.pos[i];
        mask |= isSlice << j;
        if (j < 11) code |= (edge.ori[i] ^ edge.ori[isSlice ? 8 : 0]) << (10 - j);
      }
      ss[sym * 495 + s] = MASK_RANK[mask];
      delta[sym * 495 + s] = code;
    }
    for (let t = 0; t < 2187; t++) {
      setTwist(t, state);
      const co = new Int8Array(8);
      for (let i = 0; i < 8; i++) {
        const sign = CC[corner.pos[i]].indexOf(corner.mapped[i][1]);
        co[corner.pos[i]] = (state.co[i] * sign) % 3;
      }
      let code = 0;
      for (let i = 0; i < 7; i++) code = code * 3 + co[i];
      st[t * 16 + sym] = code;
    }
  }
  const index = new Uint32Array(2048 * 495).fill(0xffffffff);
  const representatives: number[] = [], stabilizers: number[] = [];
  for (let raw = 0; raw < index.length; raw++) {
    if (index[raw] !== 0xffffffff) continue;
    const c = representatives.length;
    representatives.push(raw);
    const f = (raw / 495) | 0, s = raw % 495;
    let stabilizer = 0;
    for (let sym = 0; sym < 16; sym++) {
      const n = (sf[sym * 2048 + f] ^ delta[sym * 495 + s]) * 495 + ss[sym * 495 + s];
      if (index[n] === 0xffffffff) index[n] = c * 16 + inverseSym[sym];
      if (n === raw) stabilizer |= 1 << sym;
    }
    stabilizers.push(stabilizer);
  }
  const moves = new Uint32Array(representatives.length * 18);
  for (let c = 0; c < representatives.length; c++) {
    const f = (representatives[c] / 495) | 0, s = representatives[c] % 495;
    for (let m = 0; m < 18; m++) moves[c * 18 + m] = index[FLIP[f * 18 + m] * 495 + SLICE[s * 18 + m]];
  }
  const table = new Uint8Array(representatives.length * 2187).fill(10);
  const queue = new Int32Array(16_000_000);
  const start = (index[SLICE_GOAL] >>> 4) * 2187;
  table[start] = 0; queue[0] = start;
  let head = 0, tail = 1, filled = 1;
  while (head < tail) {
    const at = queue[head++], distance = table[at] + 1;
    const c = (at / 2187) | 0, t = at % 2187;
    for (let m = 0; m < 18; m++) {
      const next = moves[c * 18 + m], nc = next >>> 4;
      const nt = st[TWIST[t * 18 + m] * 16 + (next & 15)];
      const atNext = nc * 2187 + nt;
      if (table[atNext] !== 10) continue;
      table[atNext] = distance; filled++;
      if (distance < 9) queue[tail++] = atNext;
      const stabilizer = stabilizers[nc];
      for (let sym = 1; sym < 16; sym++) if (stabilizer & (1 << sym)) {
        const equivalent = nc * 2187 + st[nt * 16 + sym];
        if (table[equivalent] === 10) {
          table[equivalent] = distance; filled++;
          if (distance < 9) queue[tail++] = equivalent;
        }
      }
      if (tail > queue.length) throw new Error('phase-1 pruning queue capacity');
    }
  }
  console.error(`phase1 table: ${representatives.length} classes, ${filled} distances, ${tail} queued`);
  return { index, twist: st, prune: table };
}
const SYM = symmetryPruning();
function bound1(t: number, f: number, s: number, left = 99): number {
  if (TS[t * 495 + s] > left || FS[f * 495 + s] > left) return left + 1;
  const coordinate = SYM.index[f * 495 + s];
  return SYM.prune[(coordinate >>> 4) * 2187 + SYM.twist[t * 16 + (coordinate & 15)]];
}
type Variant = { state: State; mapBack: number[]; reversed: boolean; pre: number[] };
function variants(s: State): Variant[] {
  const out: Variant[] = [];
  for (let axis = 0; axis < 3; axis++) {
    const r = ROTATIONS[axis];
    const mapBack = r.map((_, face) => r.indexOf(face));
    const state = rotate(s, r);
    out.push({ state, mapBack, reversed: false, pre: [] });
    out.push({ state: inverse(state), mapBack, reversed: true, pre: [] });
  }
  return out;
}
function originalMoves(moves: number[], v: Variant): number[] {
  const mapped = moves.concat(v.pre).map((m) => v.mapBack[FACE[m]] * 3 + m % 3);
  return v.reversed ? invertMoves(mapped) : mapped;
}
function allRotations(): number[][] {
  const normals = [[0, 1, 0], [1, 0, 0], [0, 0, 1], [0, -1, 0], [-1, 0, 0], [0, 0, -1]];
  const cross = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const index = (v: number[]) => normals.findIndex((n) => n[0] === v[0] && n[1] === v[1] && n[2] === v[2]);
  const out: number[][] = [];
  for (let u = 0; u < 6; u++) {
    const d = (u + 3) % 6;
    for (let f = 0; f < 6; f++) {
      if (f === u || f === d) continue;
      const r = index(cross(normals[u], normals[f]));
      const map = new Array(6).fill(-1);
      map[0] = u; map[3] = d; map[2] = f; map[5] = (f + 3) % 6;
      map[1] = r; map[4] = (r + 3) % 6;
      out.push(map);
    }
  }
  return out;
}
const CONJUGATIONS = allRotations();
function conjugateViews(s: State): Variant[] {
  const out: Variant[] = [];
  const order = [12, ...Array.from({ length: CONJUGATIONS.length }, (_, i) => i).filter((i) => i !== 12)];
  for (const index of order) {
    const r = CONJUGATIONS[index];
    const mapBack = r.map((_, face) => r.indexOf(face));
    const rotated = rotate(s, r);
    out.push({ state: inverse(rotated), mapBack, reversed: true, pre: [] });
    out.push({ state: rotated, mapBack, reversed: false, pre: [] });
  }
  return out;
}

type SearchResult = { moves: number[] | null; spent: number; completed: number };
function search(initial: State, nodeLimit: number, maximum: number, cap: number, totalOrdered = true): SearchResult {
  const path = new Int8Array(32);
  const states = Array.from({ length: 32 }, identity);
  states[0] = initial;
  let spent = 0, stop = false, completed = -1;
  let leafLimit = Infinity, leafAbort = false;
  let answer: number[] | null = null;
  const t0 = twist(initial), f0 = flip(initial), s0 = slice(initial);
  const lower = bound1(t0, f0, s0);

  function phase2(depth: number, left: number, cp: number, ep: number, sp: number, last: number): boolean {
    if (++spent > nodeLimit) { stop = true; return false; }
    if (spent >= leafLimit) { leafAbort = true; return false; }
    const h = Math.max(CS[cp * 24 + sp], ES[ep * 24 + sp]);
    if (h > left) return false;
    if (left === 0) return h === 0;
    const next = NEXT2[last];
    for (let k = 0; k < next.length; k++) {
      const m = next[k];
      path[depth] = P2[m];
      if (phase2(depth + 1, left - 1, CP[cp * 10 + m], EP[ep * 10 + m], SP[sp * 10 + m], FACE[P2[m]])) return true;
      if (stop || leafAbort) return false;
    }
    return false;
  }
  function start2(d1: number, d2: number): void {
    leafLimit = totalOrdered ? Infinity : spent + 2_000;
    leafAbort = false;
    for (let i = 0; i < d1; i++) multiply(states[i], TURNS[path[i]], states[i + 1]);
    const s = states[d1];
    const cp = rank(s.cp), ep = rank(s.ep, 8), sp = slicePerm(s);
    const h = Math.max(CS[cp * 24 + sp], ES[ep * 24 + sp]);
    for (let d = h; d <= d2 && !stop && !leafAbort; d++) {
      if (phase2(d1, d, cp, ep, sp, d1 ? FACE[path[d1 - 1]] : 6)) {
        answer = Array.from(path.subarray(0, d1 + d));
        stop = true;
      }
    }
  }
  function phase1(depth: number, left: number, t: number, f: number, s: number, last: number, d1: number, d2: number): void {
    if (++spent > nodeLimit) { stop = true; return; }
    const h = bound1(t, f, s);
    if (h > left) return;
    if (left === 0) {
      if (h === 0 && (d1 === 0 || !IN_P2[path[d1 - 1]])) start2(d1, d2);
      return;
    }
    if (h === 0 && left < 5) return;
    const next = NEXT1[last];
    for (let k = 0; k < next.length; k++) {
      const m = next[k];
      path[depth] = m;
      phase1(depth + 1, left - 1, TWIST[t * 18 + m], FLIP[f * 18 + m], SLICE[s * 18 + m], FACE[m], d1, d2);
      if (stop) return;
    }
  }
  if (totalOrdered) {
    for (let total = lower; total <= maximum && !stop; total++) {
      for (let d1 = lower; d1 <= Math.min(cap, total) && !stop; d1++) phase1(0, d1, t0, f0, s0, 6, d1, total - d1);
      if (!stop) completed = total;
    }
  } else {
    for (let d1 = lower; d1 <= Math.min(cap, maximum) && !stop; d1++) phase1(0, d1, t0, f0, s0, 6, d1, maximum - d1);
  }
  return { moves: answer, spent: Math.min(spent, nodeLimit), completed };
}

type Endpoint = { cp: number; ep: number; sp: number; path: number[]; lower: number };
// Resume the DFS at the next unvisited node instead of repeating its prefixes
// when a cube receives another work allocation.
class Frontier {
  initial: State;
  path = new Int8Array(24);
  t = new Int32Array(24);
  f = new Int32Array(24);
  s = new Int32Array(24);
  next: number[][];
  last = new Int8Array(24);
  cursor = new Int8Array(24);
  states = Array.from({ length: 24 }, identity);
  target: number;
  depth = 0;
  constructor(initial: State, next = NEXT1) {
    this.initial = initial;
    this.next = next;
    this.states[0] = initial;
    this.t[0] = twist(initial); this.f[0] = flip(initial); this.s[0] = slice(initial); this.last[0] = 6;
    this.target = bound1(this.t[0], this.f[0], this.s[0]);
  }
  collect(limit: number, cap: number, maximum: number): { endpoints: Endpoint[]; spent: number } {
    const endpoints: Endpoint[] = [];
    let spent = 0;
    while (spent < limit && this.target <= cap) {
      const d = this.depth;
      const next = this.next[this.last[d]];
      if (this.cursor[d] >= next.length) {
        this.depth--;
        if (this.depth < 0) { this.target++; this.depth = 0; this.cursor[0] = 0; }
        continue;
      }
      const m = next[this.cursor[d]++];
      spent++;
      const left = this.target - d - 1;
      const t = TWIST[this.t[d] * 18 + m], f = FLIP[this.f[d] * 18 + m], s = SLICE[this.s[d] * 18 + m];
      const h = bound1(t, f, s, left);
      if (h > left) continue;
      this.path[d] = m;
      if (left === 0) {
        if (h === 0 && !IN_P2[m]) {
          for (let i = 0; i <= d; i++) multiply(this.states[i], TURNS[this.path[i]], this.states[i + 1]);
          const state = this.states[d + 1];
          const cp = rank(state.cp), sp = slicePerm(state);
          if (d + 1 + CS[cp * 24 + sp] <= maximum) {
            const ep = rank(state.ep, 8);
            const lower = Math.max(CS[cp * 24 + sp], ES[ep * 24 + sp]);
            if (d + 1 + lower <= maximum) endpoints.push({ cp, ep, sp, path: Array.from(this.path.subarray(0, d + 1)), lower });
          }
        }
        continue;
      }
      if (h === 0 && left < 5) continue;
      this.t[d + 1] = t; this.f[d + 1] = f; this.s[d + 1] = s;
      this.last[d + 1] = FACE[m]; this.cursor[d + 1] = 0; this.depth++;
    }
    return { endpoints, spent };
  }
}
function searchEndpoints(endpoints: Endpoint[], maximum: number, limit: number): { moves: number[] | null; spent: number } {
  const path = new Int8Array(32);
  let spent = 0, stop = false;
  function dfs(depth: number, left: number, cp: number, ep: number, sp: number, last: number): boolean {
    if (++spent > limit) { stop = true; return false; }
    const h = Math.max(CS[cp * 24 + sp], ES[ep * 24 + sp]);
    if (h > left) return false;
    if (left === 0) return h === 0;
    for (const m of NEXT2[last]) {
      path[depth] = P2[m];
      if (dfs(depth + 1, left - 1, CP[cp * 10 + m], EP[ep * 10 + m], SP[sp * 10 + m], FACE[P2[m]])) return true;
      if (stop) return false;
    }
    return false;
  }
  // Deepen the phase-1 candidates with the tightest phase-2 lower bound first;
  // their remaining trees are the smallest, so a better solution surfaces sooner.
  endpoints.sort((a, b) => (b.path.length + b.lower) - (a.path.length + a.lower) || b.lower - a.lower);
  let lower = maximum + 1;
  for (const e of endpoints) lower = Math.min(lower, e.path.length + e.lower);
  for (let total = lower; total <= maximum && !stop; total++) {
    for (const e of endpoints) {
      const d1 = e.path.length, d2 = total - d1;
      if (d2 < e.lower) continue;
      path.set(e.path);
      if (dfs(d1, d2, e.cp, e.ep, e.sp, d1 ? FACE[e.path[d1 - 1]] : 6)) return { moves: Array.from(path.subarray(0, total)), spent };
      if (stop) break;
    }
  }
  return { moves: null, spent: Math.min(spent, limit) };
}
type Record = { id: string; state: State; variants: Variant[]; frontiers: Frontier[]; moves: number[] };
const records: Record[] = [];
let remaining = TOTAL_NODES;
for (const id of readdirSync(INPUT).filter((id) => /^i\d{3}$/.test(id)).sort()) {
  const cube = Cube.fromFacelets(readFileSync(join(INPUT, id, 'cube.txt'), 'utf8').trim());
  if (cube === null) throw new Error(`invalid cube ${id}`);
  const state = fromCube(cube), views = variants(state);
  let best: number[] | null = null;
  let spent = 0;
  for (const v of views) {
    const pass = search(v.state, Math.min(50_000, INITIAL_NODES - spent), 24, 12, false);
    remaining -= pass.spent; spent += pass.spent;
    if (pass.moves !== null) { best = originalMoves(pass.moves, v); break; }
    if (spent >= INITIAL_NODES) break;
  }
  if (best === null) {
    const pass = search(state, Math.min(2_000_000, remaining), 25, 12, false);
    remaining -= pass.spent;
    if (pass.moves !== null) best = pass.moves;
  }
  if (best === null) throw new Error(`no first solution for ${id}`);
  console.error(`first ${id}: ${best.length} moves, ${spent} nodes`);
  records.push({ id, state, variants: views, frontiers: views.map((v) => new Frontier(v.state)), moves: best });
}

for (let round = 0; round < 40 && remaining > RESERVE; round++) {
  records.sort((a, b) => b.moves.length - a.moves.length || a.id.localeCompare(b.id));
  for (const record of records) {
    if (record.moves.length <= 17) continue;
    if (round === 6) {
      for (let k = 0; k < 6; k++) {
        const v = record.variants[k];
        const frontier = new Frontier(v.state, NEXT_OPPOSITE);
        frontier.target = Math.max(13, record.frontiers[k].target);
        record.variants.push(v);
        record.frontiers.push(frontier);
      }
    }
    for (let k = 0; k < record.variants.length; k++) {
      if (remaining <= 0) break;
      const v = record.variants[k];
      const maximum = record.moves.length - 1 - v.pre.length;
      const allowance = Math.min(round < 2 ? 100_000 : 500_000, remaining);
      const batch = record.frontiers[k].collect(allowance, Math.min(16, maximum), maximum);
      remaining -= batch.spent;
      const pass = searchEndpoints(batch.endpoints, maximum, Math.min(1_000_000, remaining));
      remaining -= pass.spent;
      if (pass.moves !== null) record.moves = originalMoves(pass.moves, v);
    }
    console.error(`round ${round} ${record.id}: ${record.moves.length} moves, depths ${record.frontiers.map((f) => f.target).join(',')}, remaining ${remaining}`);
    if (remaining <= 0) break;
  }
}
function improveRecord(record: Record, order?: number[]): void {
  const list = order ?? record.variants.map((_, i) => i);
  for (const k of list) {
    if (remaining <= 0) return;
    const v = record.variants[k];
    const maximum = record.moves.length - 1 - v.pre.length;
    const allowance = Math.min(500_000, remaining);
    const batch = record.frontiers[k].collect(allowance, Math.min(16, maximum), maximum);
    remaining -= batch.spent;
    const pass = searchEndpoints(batch.endpoints, maximum, Math.min(1_000_000, remaining));
    remaining -= pass.spent;
    if (pass.moves !== null) record.moves = originalMoves(pass.moves, v);
  }
}
function improveConjugate(record: Record, view: Variant, budget: number): number {
  const frontier = new Frontier(view.state);
  const maximum = record.moves.length - 1 - view.pre.length;
  const cap = Math.min(16, maximum);
  let spent = 0;
  while (remaining > 0 && spent < budget && frontier.target <= cap) {
    const allowance = Math.min(500_000, remaining, budget - spent);
    const batch = frontier.collect(allowance, cap, maximum);
    remaining -= batch.spent; spent += batch.spent;
    const pass = searchEndpoints(batch.endpoints, maximum, Math.min(1_000_000, remaining, budget - spent));
    remaining -= pass.spent; spent += pass.spent;
    if (pass.moves !== null) {
      record.moves = originalMoves(pass.moves, view);
      break;
    }
  }
  return spent;
}
if (remaining > 0) {
  const targets = records.filter((r) => r.moves.length > 17)
    .sort((a, b) => Number(b.id === 'i008') - Number(a.id === 'i008') || b.moves.length - a.moves.length || a.id.localeCompare(b.id));
  for (const record of targets) {
    let used = 0;
    const cap = record.id === 'i008' ? 20_000_000 : record.id === 'i004' ? 6_000_000 : 0;
    while (remaining > 0 && used < cap && record.moves.length > 17) {
      const before = remaining;
      if (record.id === 'i008') improveRecord(record, [0]);
      else if (record.id === 'i004') improveRecord(record, [10]);
      else improveRecord(record);
      used += before - remaining;
    }
    console.error(`leftover ${record.id}: ${record.moves.length} moves, ${used} nodes, remaining ${remaining}`);
  }
  const conjugateTargets = records.filter((r) => r.moves.length > 17)
    .sort((a, b) => b.moves.length - a.moves.length || a.id.localeCompare(b.id));
  for (const record of conjugateTargets) {
    let used = 0;
    const cap = Math.min(4_000_000, remaining);
    const views = conjugateViews(record.state);
    for (const view of views) {
      if (remaining <= 0 || used >= cap || record.moves.length <= 17) break;
      const before = remaining;
      improveConjugate(record, view, Math.min(3_000_000, cap - used));
      used += before - remaining;
      console.error(`conjugate ${record.id}: ${record.moves.length} moves, ${before - remaining} nodes, remaining ${remaining}`);
    }
  }
}

for (const record of records) {
  const check = new Cube(record.state).apply(record.moves);
  if (!check.isSolved()) throw new Error(`internal verification failed for ${record.id}`);
  mkdirSync(join(OUTPUT, record.id), { recursive: true });
  writeFileSync(join(OUTPUT, record.id, 'solution.txt'), record.moves.map((m) => FACES[FACE[m]] + ['', '2', "'"][m % 3]).join(' ') + '\n');
}
