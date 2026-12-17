import { PdfParseError, rethrowLimit } from './errors.js';
import type { GlyphPoint, SfntFont } from './sfnt.js';

// Evaluate placement in F26Dot6 at one pixel per design unit. Only the
// glyph zone and axis-aligned vectors are supported. Any unsupported state
// invalidates the entire attempt, including moves made before the fault.
const ONE = 64;
const unsupported = Symbol('unsupported TrueType instruction');
function check(ok: unknown): asserts ok { if (!ok) throw unsupported; }
function integer(n: number): number {
  check(Number.isInteger(n) && n >= -0x80000000 && n <= 0x7fffffff);
  return n;
}
type Charge = (count: number) => void;
type Axis = 'x' | 'y';
interface Point {
  x: number; y: number;
  original: { x: number; y: number };
  touched: { x: boolean; y: boolean };
}
interface Zone { points: Point[]; ends: number[] }
interface Setup {
  functions: Map<number, Uint8Array>;
  cvt?: DataView;
  cells: Map<number, number>;
}
const prepared = new WeakMap<SfntFont, { setup: Setup | null; cost: number }>();

function point(x: number, y: number): Point {
  x = integer(x * ONE); y = integer(y * ONE);
  return { x, y, original: { x, y }, touched: { x: false, y: false } };
}

// Walk each closed contour from touched point to touched point. A single
// anchor translates the whole contour. Phantom points never participate.
function interpolate(zone: Zone, axis: Axis, charge: Charge): void {
  let start = 0;
  const pts = zone.points;
  for (const end of zone.ends) {
    charge(end + 1 - start);
    let first = start;
    while (first <= end && !pts[first].touched[axis]) first++;
    if (first <= end) {
      const next = (i: number) => i === end ? start : i + 1;
      let a = first;
      do {
        let b = next(a);
        while (!pts[b].touched[axis]) b = next(b);
        let lo = pts[a], hi = pts[b];
        if (lo.original[axis] > hi.original[axis]) [lo, hi] = [hi, lo];
        const x0 = lo.original[axis], x1 = hi.original[axis];
        for (let i = next(a); i !== b; i = next(i)) {
          const x = pts[i].original[axis];
          pts[i][axis] = integer(x <= x0 ? x + lo[axis] - x0 : x >= x1 ? x + hi[axis] - x1
            : lo[axis] + Math.round((x - x0) * (hi[axis] - lo[axis]) / (x1 - x0)));
        }
        a = b;
      } while (a !== first);
    }
    start = end + 1;
  }
}

// Decode pushed data even in skipped branches and function definitions.
// Operand bytes that look like ELSE, EIF or ENDF are never instructions.
function pushEnd(code: Uint8Array, pc: number): number {
  const op = code[pc++];
  if (op === 0x40 || op === 0x41) {
    const n = code[pc++];
    pc += n * (op === 0x40 ? 1 : 2);
  } else if (op >= 0xb0 && op <= 0xbf) pc += ((op & 7) + 1) * (op < 0xb8 ? 1 : 2);
  check(pc <= code.length);
  return pc;
}

class Machine {
  private readonly stack: number[] = [];
  private readonly cells = new Map<number, number>();
  private projection: Axis = 'x';
  private freedom: Axis = 'x';
  private loop = 1;
  private readonly refs = [0, 0, 0];
  constructor(private readonly font: SfntFont, private readonly setup: Setup,
    private readonly charge: Charge, private readonly zone?: Zone) {}

  private push(value: number): void {
    check(this.stack.length < 8192);
    this.font.work?.items(this.stack.length + 1, 'TrueType stack');
    this.font.work?.allocate(8, 'TrueType stack');
    this.stack.push(integer(value));
  }
  private pop(): number {
    const value = this.stack.pop(); check(value !== undefined); return value;
  }
  private cell(index: number, cvt: boolean): number {
    check(index >= 0 && index < (cvt ? (this.setup.cvt?.byteLength ?? 0) / 2 : 1024));
    return cvt ? index : ~index;
  }
  private read(index: number, cvt: boolean): number {
    const key = this.cell(index, cvt);
    return this.cells.get(key) ?? this.setup.cells.get(key) ?? (cvt ? this.setup.cvt!.getInt16(index * 2) * ONE : 0);
  }
  private at(index: number): Point {
    const p = this.zone?.points[index]; check(p); return p;
  }
  private shift(p: Point, amount: number): void {
    p[this.freedom] = integer(p[this.freedom] + amount);
    p.touched[this.freedom] = true;
  }
  private move(p: Point, value: number): void {
    check(this.projection === this.freedom);
    this.shift(p, value - p[this.projection]);
  }
  private each(action: (p: Point) => void): void {
    this.charge(this.loop);
    while (this.loop > 0) { action(this.at(this.pop())); this.loop--; }
    this.loop = 1;
  }

  run(code: Uint8Array, depth = 0): void {
    check(depth < 32);
    this.font.work?.depth(depth + 1, 'TrueType function');
    this.font.work?.allocate(128, 'TrueType program frame');
    const branches: boolean[] = [];
    let skipped = 0;
    for (let pc = 0; pc < code.length;) {
      this.charge(1);
      const end = pushEnd(code, pc), op = code[pc++];
      if (op === 0x58) { // IF
        check(branches.length < 64);
        branches.push(false);
        if (skipped || !this.pop()) skipped++;
      } else if (op === 0x1b) { // ELSE
        check(branches.length && !branches[branches.length - 1]);
        branches[branches.length - 1] = true;
        if (skipped <= 1) skipped = 1 - skipped;
      } else if (op === 0x59) { // EIF
        check(branches.length); branches.pop(); if (skipped) skipped--;
      } else if (!skipped) {
        if (op === 0x40 || op === 0x41 || op >= 0xb0 && op <= 0xbf) {
          const words = op === 0x41 || op >= 0xb8;
          if (op < 0xb0) pc++;
          this.charge(end - pc);
          while (pc < end) {
            const high = code[pc++];
            this.push(words ? (high >= 128 ? high - 256 : high) * 256 + code[pc++] : high);
          }
        } else if (op === 0x2c) { // FDEF
          check(!this.zone && !depth && this.setup.functions.size < 4096);
          const id = this.pop(), start = pc;
          check(id >= 0 && id <= 65535 && !this.setup.functions.has(id));
          while (pc < code.length && code[pc] !== 0x2d) {
            check(code[pc] !== 0x2c); this.charge(1); pc = pushEnd(code, pc);
          }
          check(pc < code.length);
          this.font.work?.allocate(128, 'TrueType function');
          this.setup.functions.set(id, code.subarray(start, pc++));
          continue;
        } else if (op === 0x2b || op === 0x2a) { // CALL / LOOPCALL
          const fn = this.setup.functions.get(this.pop()), count = op === 0x2a ? this.pop() : 1;
          check(fn && count >= 0);
          this.charge(count); // empty bodies still cost one visit per call
          for (let i = 0; i < count; i++) this.run(fn, depth + 1);
        } else this.execute(op);
      }
      pc = end;
    }
    check(!branches.length);
  }

  private execute(op: number): void {
    const stack = this.stack;
    if (op <= 5) { // SVTCA / SPVTCA / SFVTCA
      const axis = op & 1 ? 'x' : 'y';
      if (op < 4) this.projection = axis;
      if (op < 2 || op >= 4) this.freedom = axis;
      return;
    }
    switch (op) {
      case 0x0e: this.freedom = this.projection; return;
      case 0x10: case 0x11: case 0x12: this.refs[op - 0x10] = this.pop(); return;
      case 0x13: case 0x14: case 0x15: case 0x16: check(this.pop() === 1); return;
      case 0x17: this.loop = this.pop(); check(this.loop > 0 && this.loop <= 8192); return;
      case 0x18: return; // RTG is the only supported rounding mode
      case 0x20: this.push(stack[stack.length - 1]); return;
      case 0x21: this.pop(); return;
      case 0x22: stack.length = 0; return;
      case 0x23: { const b = this.pop(), a = this.pop(); this.push(b); this.push(a); return; }
      case 0x24: this.push(stack.length); return;
      case 0x25: case 0x26: case 0x8a: {
        const n = op === 0x8a ? 3 : this.pop();
        check(n > 0 && n <= stack.length);
        if (op === 0x25) this.push(stack[stack.length - n]);
        else { this.charge(n); this.push(stack.splice(stack.length - n, 1)[0]); }
        return;
      }
      case 0x42: case 0x44: case 0x70: { // WS, WCVTP, WCVTF
        const value = this.pop(), key = this.cell(this.pop(), op !== 0x42);
        this.font.work?.allocate(64, 'TrueType storage');
        (this.zone ? this.cells : this.setup.cells).set(key, integer(op === 0x70 ? value * ONE : value));
        return;
      }
      case 0x43: case 0x45: this.push(this.read(this.pop(), op === 0x45)); return;
      case 0x4b: this.push(this.font.unitsPerEm); return;
      case 0x5c: this.push(+!this.pop()); return;
      case 0x64: this.push(Math.abs(this.pop())); return;
      case 0x65: this.push(-this.pop()); return;
      case 0x66: this.push(Math.floor(this.pop() / ONE) * ONE); return;
      case 0x67: this.push(Math.ceil(this.pop() / ONE) * ONE); return;
      default:
        if (op >= 0x50 && op <= 0x55 || op === 0x5a || op === 0x5b || op >= 0x60 && op <= 0x63 || op === 0x8b || op === 0x8c) {
          const b = this.pop(), a = this.pop();
          this.push(binary(op, a, b));
        } else this.position(op);
    }
  }

  private position(op: number): void {
    check(this.zone);
    const axis = this.projection;
    switch (op) {
      case 0x30: case 0x31: interpolate(this.zone, op === 0x30 ? 'y' : 'x', this.charge); return;
      case 0x38: { const amount = this.pop(); this.each(p => this.shift(p, amount)); return; }
      case 0x46: case 0x47: {
        const p = this.at(this.pop()); this.push(op === 0x46 ? p[axis] : p.original[axis]); return;
      }
      case 0x48: { const value = this.pop(); this.move(this.at(this.pop()), value); return; }
      case 0x2e: case 0x2f: case 0x3e: { // MDAP, MIAP without cut-in
        const value = op === 0x3e ? this.read(this.pop(), true) : undefined;
        const index = this.pop(), p = this.at(index);
        this.move(p, value ?? (op === 0x2f ? Math.round(p[axis] / ONE) * ONE : p[axis]));
        this.refs[0] = this.refs[1] = index; return;
      }
      case 0x3a: case 0x3b: {
        const distance = this.pop(), index = this.pop();
        this.move(this.at(index), this.at(this.refs[0])[axis] + distance);
        this.refs[1] = this.refs[0]; this.refs[2] = index;
        if (op === 0x3b) this.refs[0] = index;
        return;
      }
      case 0x3c: this.each(p => this.move(p, this.at(this.refs[0])[axis])); return;
      case 0x32: case 0x33: case 0x34: case 0x35: { // SHP, SHC
        check(this.freedom === axis);
        const ref = this.at(this.refs[op & 1 ? 1 : 2]), delta = ref[axis] - ref.original[axis];
        if (op <= 0x33) this.each(p => this.shift(p, delta));
        else {
          const contour = this.pop(), ends = this.zone.ends;
          check(contour >= 0 && contour < ends.length);
          const start = contour ? ends[contour - 1] + 1 : 0;
          this.charge(ends[contour] - start + 1);
          for (let i = start; i <= ends[contour]; i++) if (this.at(i) !== ref) this.shift(this.at(i), delta);
        }
        return;
      }
      default: throw unsupported;
    }
  }
}

function binary(op: number, a: number, b: number): number {
  switch (op) {
    case 0x50: return +(a < b);
    case 0x51: return +(a <= b);
    case 0x52: return +(a > b);
    case 0x53: return +(a >= b);
    case 0x54: return +(a === b);
    case 0x55: return +(a !== b);
    case 0x5a: return +!!(a && b);
    case 0x5b: return +!!(a || b);
    case 0x60: return a + b;
    case 0x61: return a - b;
    case 0x62: return Math.trunc(a * ONE / b);
    case 0x63: return Math.round(a * b / ONE);
    case 0x8b: return Math.max(a, b);
    case 0x8c: return Math.min(a, b);
    default: throw unsupported;
  }
}

// The font and control programs share their definitions and initialized
// cells. Glyph writes live in a private overlay, even on a failed run.
function prepare(font: SfntFont, charge: Charge): Setup | null {
  const cached = prepared.get(font);
  // A retry after a refused glyph must pay the same per-glyph work cost.
  if (cached) { charge(cached.cost); return cached.setup; }
  let cost = 0;
  const account = (count: number): void => { cost += count; charge(count); };
  try {
    const data = font.table('cvt ', false);
    check(!data || data.length % 2 === 0 && data.length <= 131072);
    const setup: Setup = {
      functions: new Map(), cells: new Map(),
      cvt: data && new DataView(data.buffer, data.byteOffset, data.length),
    };
    for (const tag of ['fpgm', 'prep']) {
      const code = font.table(tag, false);
      if (code?.length) new Machine(font, setup, account).run(code);
    }
    prepared.set(font, { setup, cost });
    return setup;
  } catch (caught) {
    rethrowLimit(caught);
    if (caught !== unsupported && !(caught instanceof PdfParseError)) throw caught;
    prepared.set(font, { setup: null, cost });
    return null;
  }
}

/** Use a completed program only if a visible point moves more than 1/20 em
 *  along either axis. Unsupported programs keep stored contours. Resource
 *  limits propagate even when font setup has already been cached. */
export function instructedOutline(font: SfntFont, gid: number, contours: GlyphPoint[][],
  code: Uint8Array, account: Charge): GlyphPoint[][] {
  let steps = 0;
  const charge = (count: number): void => {
    account(count);
    steps += count;
    check(steps <= 2_000_000); // finite even under LoadLimits.unlimited()
  };
  try {
    const setup = prepare(font, charge);
    if (!setup) return contours;
    let count = 0;
    for (const contour of contours) count += contour.length;
    check(count <= 65536);
    charge(count);
    font.work?.allocate(512 + count * 160 + contours.length * 16, 'TrueType point zone');
    const zone: Zone = { points: [], ends: [] };
    for (const contour of contours) {
      for (const p of contour) zone.points.push(point(p.x, p.y));
      zone.ends.push(zone.points.length - 1);
    }
    // The final four points are metric references, never visible geometry.
    zone.points.push(point(0, 0), point(font.advanceWidth(gid), 0), point(0, 0), point(0, 0));
    new Machine(font, setup, charge, zone).run(code);
    const threshold = font.unitsPerEm * ONE / 20;
    for (let i = 0; i < count; i++) {
      const p = zone.points[i];
      if (Math.max(Math.abs(p.x - p.original.x), Math.abs(p.y - p.original.y)) <= threshold) continue;
      // Commit only a completed program with a material movement. The
      // decoder owns these fresh contours and retains no references to them.
      let j = 0;
      for (const contour of contours) for (const dest of contour) {
        const src = zone.points[j++];
        dest.x = src.x / ONE; dest.y = src.y / ONE;
      }
      break;
    }
  } catch (caught) {
    rethrowLimit(caught);
    if (caught !== unsupported) throw caught;
  }
  return contours;
}
