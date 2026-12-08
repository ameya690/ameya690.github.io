// Moroccan tiles, ported from the "flower-bed" hover experiments. Every grid cell is a dot that, when the
// cursor comes near, flips in as an encaustic tile: background, then a frame drawn round it, then a
// motif that spins in. Leave and the tiles fade back to dots; click to keep them; double-click to clear.
// The bed only tracks state and renders single cells; the caller decides where and how (flat, or
// mid-flip as a panel card).
import type { Surface } from './surface';

type Ctx = CanvasRenderingContext2D;
type Scheme = { bg: string; a: string; b: string; c: string; line: string };

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const easeBack = (t: number) => {
  const c = 1.7;
  return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2;
};
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
/** Deterministic PRNG, so a given cell always gets the same tile. */
const rng = (seed: number) => () => {
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const poly = (ctx: Ctx, pts: number[][]) => {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
};
const dash = (ctx: Ctx, len: number, prog: number) => ctx.setLineDash([Math.max(0.01, len * prog), len]);
const st = (f: number, a: number, b: number) => clamp01((f - a) / (b - a));
const star = (ctx: Ctx, n: number, R: number, r: number, rot = 0) =>
  poly(
    ctx,
    Array.from({ length: n * 2 }, (_, i) => {
      const a = rot - Math.PI / 2 + (i * Math.PI) / n;
      const d = i % 2 ? r : R;
      return [Math.cos(a) * d, Math.sin(a) * d];
    }),
  );
const disc = (ctx: Ctx, x: number, y: number, r: number, color: string) => {
  if (r <= 0) return;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
};
const corners = (h: number) => [[-h, -h], [h, -h], [h, h], [-h, h]];
/** Grow-in for a motif layer: spin plus an overshooting scale. */
const growIn = (ctx: Ctx, k: number, turn: number) => {
  ctx.rotate((1 - ease(k)) * turn);
  const e = easeBack(k);
  ctx.scale(e, e);
};

const C = {
  teal: '#2e7d83', deep: '#1d5560', red: '#c2462b', rust: '#9c3420', ochre: '#e0973a',
  gold: '#edbd55', cream: '#f0e4c6', brown: '#5b3b25', navy: '#26405e',
};
const SCHEMES: Scheme[] = [
  { bg: C.red, a: C.cream, b: C.teal, c: C.gold, line: C.rust },
  { bg: C.teal, a: C.cream, b: C.red, c: C.gold, line: C.deep },
  { bg: C.ochre, a: C.brown, b: C.cream, c: C.teal, line: C.brown },
  { bg: C.cream, a: C.red, b: C.teal, c: C.ochre, line: C.red },
  { bg: C.navy, a: C.gold, b: C.cream, c: C.red, line: C.cream },
  { bg: C.deep, a: C.ochre, b: C.cream, c: C.red, line: C.ochre },
];

// Each motif draws inside a tile of half-size h, with layer progress k (0..1).
const MOTIFS: ((ctx: Ctx, h: number, k: number, sc: Scheme) => void)[] = [
  // 8-point star, with quarter discs in the corners that meet the neighbours
  (ctx, h, k, sc) => {
    for (const [x, y] of corners(h)) disc(ctx, x, y, h * 0.34 * ease(k), sc.c);
    growIn(ctx, k, Math.PI / 2);
    star(ctx, 8, h * 0.8, h * 0.52);
    ctx.fillStyle = sc.a;
    ctx.fill();
    ctx.strokeStyle = sc.line;
    ctx.lineWidth = 1;
    ctx.stroke();
    star(ctx, 8, h * 0.46, h * 0.3, Math.PI / 8);
    ctx.fillStyle = sc.b;
    ctx.fill();
    disc(ctx, 0, 0, h * 0.13, sc.c);
  },
  // diamond lattice
  (ctx, h, k, sc) => {
    for (const [x, y] of corners(h * 0.62)) disc(ctx, x, y, h * 0.1 * easeBack(k), sc.c);
    growIn(ctx, k, Math.PI / 4);
    const d = (r: number) => poly(ctx, [[0, -r], [r, 0], [0, r], [-r, 0]]);
    d(h * 0.94);
    ctx.fillStyle = sc.a;
    ctx.fill();
    d(h * 0.7);
    ctx.fillStyle = sc.bg;
    ctx.fill();
    for (let i = 0; i < 4; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 2);
      ctx.translate(0, -h * 0.36);
      poly(ctx, [[0, -h * 0.2], [h * 0.12, 0], [0, h * 0.2], [-h * 0.12, 0]]);
      ctx.fillStyle = sc.b;
      ctx.fill();
      ctx.restore();
    }
    ctx.save();
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = sc.c;
    ctx.fillRect(-h * 0.12, -h * 0.12, h * 0.24, h * 0.24);
    ctx.restore();
  },
  // rosette: eight petals, a ring of dots, leaf tips in the corners
  (ctx, h, k, sc) => {
    for (const [x, y] of corners(h)) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.atan2(-y, -x));
      ctx.beginPath();
      ctx.ellipse(0, 0, Math.max(0.01, h * 0.42 * ease(k)), h * 0.14, 0, 0, Math.PI * 2);
      ctx.fillStyle = sc.c;
      ctx.fill();
      ctx.restore();
    }
    growIn(ctx, k, -Math.PI / 2);
    ctx.fillStyle = sc.a;
    for (let i = 0; i < 8; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 4);
      ctx.beginPath();
      ctx.ellipse(0, -h * 0.46, h * 0.16, h * 0.34, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    disc(ctx, 0, 0, h * 0.34, sc.b);
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4 + Math.PI / 8;
      disc(ctx, Math.cos(a) * h * 0.23, Math.sin(a) * h * 0.23, h * 0.05, sc.a);
    }
    disc(ctx, 0, 0, h * 0.12, sc.c);
  },
  // quatrefoil lantern
  (ctx, h, k, sc) => {
    growIn(ctx, k, Math.PI / 2);
    const foil = (o: number, r: number, color: string) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      for (const [x, y] of [[o, 0], [-o, 0], [0, o], [0, -o]]) {
        ctx.moveTo(x + r, y);
        ctx.arc(x, y, r, 0, Math.PI * 2);
      }
      ctx.rect(-o, -o, o * 2, o * 2);
      ctx.fill('nonzero');
    };
    foil(h * 0.4, h * 0.42, sc.a);
    foil(h * 0.34, h * 0.26, sc.b);
    star(ctx, 4, h * 0.34, h * 0.1, Math.PI / 4);
    ctx.fillStyle = sc.c;
    ctx.fill();
    disc(ctx, 0, 0, h * 0.07, sc.a);
  },
  // scalloped medallion with a six-petal flower
  (ctx, h, k, sc) => {
    growIn(ctx, k, Math.PI / 3);
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      disc(ctx, Math.cos(a) * h * 0.62, Math.sin(a) * h * 0.62, h * 0.2, sc.a);
    }
    disc(ctx, 0, 0, h * 0.64, sc.a);
    disc(ctx, 0, 0, h * 0.5, sc.bg);
    ctx.fillStyle = sc.b;
    for (let i = 0; i < 6; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 3);
      ctx.beginPath();
      ctx.ellipse(0, -h * 0.24, h * 0.1, h * 0.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    disc(ctx, 0, 0, h * 0.11, sc.c);
  },
  // pointed cross with diamonds between the arms
  (ctx, h, k, sc) => {
    growIn(ctx, k, -Math.PI / 2);
    const w = h * 0.2;
    ctx.fillStyle = sc.a;
    for (let i = 0; i < 4; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 2);
      poly(ctx, [[-w, 0], [-w, -h * 0.66], [0, -h * 0.94], [w, -h * 0.66], [w, 0]]);
      ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = sc.b;
    for (let i = 0; i < 4; i++) {
      ctx.save();
      ctx.rotate(Math.PI / 4 + (i * Math.PI) / 2);
      ctx.translate(0, -h * 0.56);
      poly(ctx, [[0, -h * 0.18], [h * 0.11, 0], [0, h * 0.18], [-h * 0.11, 0]]);
      ctx.fill();
      ctx.restore();
    }
    disc(ctx, 0, 0, h * 0.24, sc.c);
    disc(ctx, 0, 0, h * 0.1, sc.bg);
  },
];

interface Tile {
  key: string;
  col: number;
  row: number;
  /** Centre, in the bed's coordinates. */
  x: number;
  y: number;
  g: number; // growth 0..1
  pinned: boolean;
  jitter: number;
  motif: number;
  scheme: Scheme;
  turn: number;
  spots: { x: number; y: number; r: number; a: number; light: boolean }[];
  scratch: number[];
  cache: HTMLCanvasElement | null; // the finished tile, once g reaches 1
}

const GROW = 0.035; // per 60fps frame, as in the original
const SHRINK = 0.016;
const DOT = 'rgba(241, 230, 210, 0.26)';

export class TileBed implements Surface {
  readonly hint = 'Hover to lay tiles · click to keep · double-click to clear';
  private tiles: Tile[] = [];
  private cell = 40;
  private dpr = 1;
  /** Whether the visitor has laid any tiles yet (the hint fades once they have). */
  touched = false;

  constructor(
    private radius = 120,
    private pinRadius = 80,
  ) {}

  /** Lay out cols × rows cells of `cell` px, centres measured from the bed's top-left corner. */
  resize(cols: number, rows: number, cell: number) {
    const old = new Map(this.tiles.map((t) => [t.key, t]));
    this.cell = cell;
    this.dpr = Math.min(devicePixelRatio || 1, 2);
    this.tiles = [];
    for (let row = 0; row < rows; row++)
      for (let col = 0; col < cols; col++) {
        const key = `${col}:${row}`;
        const r = rng(col * 7919 + row * 104729 + 17);
        const prev = old.get(key);
        this.tiles.push({
          key, col, row,
          x: (col + 0.5) * cell,
          y: (row + 0.5) * cell,
          g: prev?.g ?? 0,
          pinned: prev?.pinned ?? false,
          jitter: 0.75 + r() * 0.5,
          motif: Math.floor(r() * MOTIFS.length),
          scheme: SCHEMES[Math.floor(r() * SCHEMES.length)],
          turn: Math.floor(r() * 4),
          spots: Array.from({ length: 5 }, () => ({
            x: r() - 0.5, y: r() - 0.5, r: 1 + r() * 4, a: 0.08 + r() * 0.1, light: r() < 0.5,
          })),
          scratch: [r() - 0.5, r() - 0.5, r() - 0.5, r() - 0.5],
          cache: null,
        });
      }
  }

  /**
   * Advance growth by `dt` ms. `cursor` is in bed coordinates (or null), and `hidden(i)` says a cell is
   * covered (by a panel), so it shouldn't react. Returns whether anything is still changing.
   */
  step(dt: number, cursor: { x: number; y: number } | null, hidden: (i: number) => boolean = () => false) {
    const k = Math.min(dt, 64) / (1000 / 60);
    let busy = false;
    this.tiles.forEach((t, i) => {
      let target = t.pinned ? 1 : 0;
      if (cursor && !hidden(i) && Math.hypot(t.x - cursor.x, t.y - cursor.y) < this.radius * t.jitter) {
        target = 1;
        this.touched = true;
      }
      if (t.g === target) return;
      const sp = (target > t.g ? GROW : SHRINK) * k;
      t.g += Math.sign(target - t.g) * Math.min(sp, Math.abs(target - t.g));
      if (t.g < 1) t.cache = null;
      busy = true;
    });
    return busy;
  }

  /** Keep the tiles near a point laid (a click, or a tap). */
  pin(x: number, y: number, radius = this.pinRadius) {
    this.touched = true;
    for (const t of this.tiles) if (Math.hypot(t.x - x, t.y - y) < radius * t.jitter) t.pinned = true;
  }

  clear() {
    for (const t of this.tiles) t.pinned = false;
  }

  /** Lay every tile in a diagonal wave, for screens without hover. */
  reveal(stagger = 18) {
    for (const t of this.tiles) setTimeout(() => (t.pinned = true), (t.col + t.row) * stagger);
  }

  get length() {
    return this.tiles.length;
  }

  /**
   * Draw cell i centred at (cx, cy), squashed horizontally to `sx` (1 = flat, smaller while it flips).
   * Returns false if there's nothing but a dot there.
   */
  draw(ctx: Ctx, i: number, cx: number, cy: number, sx = 1) {
    const t = this.tiles[i];
    if (!t) return false;
    if (t.g <= 0.01) {
      if (sx > 0.98) {
        ctx.fillStyle = DOT;
        ctx.beginPath();
        ctx.arc(cx, cy, 1.1, 0, Math.PI * 2);
        ctx.fill();
      }
      return false;
    }
    const dotA = 1 - clamp01(t.g * 3);
    if (dotA > 0 && sx > 0.98) {
      ctx.globalAlpha = dotA;
      ctx.fillStyle = DOT;
      ctx.beginPath();
      ctx.arc(cx, cy, 1.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(sx, 1);
    if (t.g >= 1) {
      if (!t.cache) t.cache = this.bake(t);
      const s = this.cell;
      ctx.drawImage(t.cache, -s / 2, -s / 2, s, s);
    } else {
      this.render(ctx, t, t.g);
    }
    ctx.restore();
    return true;
  }

  private bake(t: Tile) {
    const c = document.createElement('canvas');
    c.width = c.height = Math.round(this.cell * this.dpr);
    const ctx = c.getContext('2d')!;
    ctx.scale(this.dpr, this.dpr);
    ctx.translate(this.cell / 2, this.cell / 2);
    this.render(ctx, t, 1);
    return c;
  }

  /** One tile at growth f, centred on the origin. */
  private render(ctx: Ctx, p: Tile, f: number) {
    const h = this.cell / 2 - 1.5;
    const sc = p.scheme;
    ctx.save();
    // flip in, on alternating axes
    const k = Math.max(0.02, Math.sin((ease(st(f, 0, 0.4)) * Math.PI) / 2));
    (p.row + p.col) % 2 ? ctx.scale(1, k) : ctx.scale(k, 1);
    ctx.globalAlpha = clamp01(f * 3);
    ctx.beginPath();
    ctx.roundRect(-h, -h, h * 2, h * 2, 2);
    ctx.fillStyle = sc.bg;
    ctx.fill();
    ctx.clip();
    ctx.rotate((p.turn * Math.PI) / 2);
    // frame: a thick border and a thin inner line, drawn round the tile
    const fr = st(f, 0.25, 0.6);
    if (fr > 0) {
      ctx.lineJoin = 'miter';
      ctx.beginPath();
      ctx.rect(-h + 2.5, -h + 2.5, h * 2 - 5, h * 2 - 5);
      dash(ctx, 8 * h, ease(fr));
      ctx.strokeStyle = sc.line;
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.beginPath();
      ctx.rect(-h + 6, -h + 6, h * 2 - 12, h * 2 - 12);
      dash(ctx, 8 * h, ease(st(fr, 0.3, 1)));
      ctx.strokeStyle = sc.c;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.setLineDash([]);
    }
    const mk = st(f, 0.35, 1);
    if (mk > 0) {
      ctx.save();
      MOTIFS[p.motif](ctx, h, mk, sc);
      ctx.restore();
    }
    // weathering on top: a few faded spots and a hairline scratch
    for (const s of p.spots) {
      ctx.globalAlpha = s.a * clamp01(f * 2);
      disc(ctx, s.x * h * 2, s.y * h * 2, s.r, s.light ? '#fff4dc' : '#3a2414');
    }
    ctx.globalAlpha = 0.18 * clamp01(f * 2);
    ctx.strokeStyle = '#fff4dc';
    ctx.lineWidth = 0.6;
    const [x1, y1, x2, y2] = p.scratch.map((v) => v * h * 2);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.restore();
  }
}
