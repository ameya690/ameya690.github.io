// Embroidery heroes, ported from the flower-bed experiments: scenes built from thousands of short satin
// threads and french knots on cream paper. A scene is precomputed, bucketed into small stitch cells, and
// hovering sews a cell's threads onto a persistent "fabric" canvas. Stitches stay; double-click unpicks the
// whole piece. The flip engine draws each 40px hero cell as a slice of the fabric.
// Scenes: threadwave (a curling sea), landscape (ridges, a river and wind-bent trees).
import type { Surface } from './surface';

type Ctx = CanvasRenderingContext2D;
type Pt = [number, number];
type Item =
  | { kind: 'thread'; pts: Pt[]; col: string; z: number }
  | { kind: 'knot'; x: number; y: number; r: number; col: string; z: number };

const PAPER = '#f1ebdc';
const DOT = 'rgba(70, 55, 40, 0.28)';
const STITCH = 16; // stitch-cell spacing, px
const RADIUS = 60; // hover reach, px
const GROW = 0.03; // per 60fps frame

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const rng = (seed: number) => () => {
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const pick = <T,>(r: () => number, arr: T[]) => arr[Math.floor(r() * arr.length)];
/** k < 0 darker, k > 0 lighter. */
const shade = (hex: string, k: number) => {
  const n = parseInt(hex.slice(1), 16);
  const f = (c: number) => Math.round(k < 0 ? c * (1 + k) : c + (255 - c) * k);
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
};

function sewThread(c: Ctx, pts: Pt[], col: string) {
  c.beginPath();
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.strokeStyle = shade(col, -0.28); // thread body
  c.lineWidth = 1.7;
  c.stroke();
  c.beginPath();
  pts.forEach(([x, y], i) => (i ? c.lineTo(x - 0.3, y - 0.3) : c.moveTo(x - 0.3, y - 0.3)));
  c.strokeStyle = shade(col, 0.22); // satin sheen
  c.lineWidth = 0.75;
  c.stroke();
}
function sewKnot(c: Ctx, x: number, y: number, r: number, col: string) {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fillStyle = shade(col, -0.25);
  c.fill();
  c.beginPath();
  c.arc(x - r * 0.15, y - r * 0.15, r * 0.75, 0, Math.PI * 2);
  c.fillStyle = col;
  c.fill();
  c.beginPath();
  c.arc(x - r * 0.35, y - r * 0.35, r * 0.3, 0, Math.PI * 2);
  c.fillStyle = shade(col, 0.45);
  c.fill();
}
/** Follow a direction field from (x, y) for n steps. */
function trace(x: number, y: number, n: number, step: number, dirAt: (x: number, y: number) => number[]): Pt[] {
  const pts: Pt[] = [[x, y]];
  for (let i = 0; i < n; i++) {
    const [dx, dy] = dirAt(x, y);
    x += dx * step;
    y += dy * step;
    pts.push([x, y]);
  }
  return pts;
}

type Scene = (W: number, H: number, r: () => number) => Item[];

/** Bands of thread follow a curling sea: a swell plus three vortices, with foam knots at the crests. */
export const threadwave: Scene = (W, H, r) => {
  const items: Item[] = [];
  // The original was tuned for a 240px-tall bed: scale the curls with the hero, but keep the threads
  // themselves the same size, and widen the colour bands a little less than the curls.
  const s = Math.max(1, H / 240);
  const crests: Pt[] = [[W * 0.22, H * 0.36], [W * 0.56, H * 0.3], [W * 0.86, H * 0.4]];
  const psi = (x: number, y: number) => {
    let v = y - H * 0.13 * Math.sin((x / W) * Math.PI * 3 + 0.6);
    for (const [cx, cy] of crests) v += 16 * s * Math.log(Math.hypot(x - cx, y - cy) + 6 * s);
    return v;
  };
  const dir = (x: number, y: number) => {
    const gx = psi(x + 1, y) - psi(x - 1, y);
    const gy = psi(x, y + 1) - psi(x, y - 1);
    const m = Math.hypot(gx, gy) || 1;
    return [gy / m, -gx / m];
  };
  const SEA = ['#2f4778', '#3d5a99', '#5b84c4', '#8fb3d9', '#6cc0c0', '#b9a5d6', '#e6a9b8', '#f0d98a'];
  const SKY = ['#e9e4d6', '#dcd6c6', '#cfd8de', '#e6dfe8'];
  const horizon = (x: number) => H * 0.42 - H * 0.13 * Math.sin((x / W) * Math.PI * 3 + 0.6);
  for (let y = 2; y < H; y += 3.4)
    for (let x = -4; x < W + 4; x += 4.2) {
      const px = x + (r() - 0.5) * 3;
      const py = y + (r() - 0.5) * 2.5;
      if (py < horizon(px) - 18 && r() < 0.55) {
        // sky: sparse, nearly horizontal
        items.push({ kind: 'thread', pts: trace(px, py, 4, 2.6, () => [1, (r() - 0.5) * 0.1]), col: pick(r, SKY), z: 0 });
        continue;
      }
      const band = Math.floor(psi(px, py) / (7 * Math.sqrt(s)));
      const col = r() < 0.12 ? pick(r, SEA) : SEA[((band % SEA.length) + SEA.length) % SEA.length];
      items.push({ kind: 'thread', pts: trace(px, py, 6, 2.3, dir), col, z: 0 });
    }
  const foam = ['#f6f1e2', '#efe3b0', '#f3d9d4', '#e9eef0'];
  for (const [cx, cy] of crests)
    for (let i = 0; i < 110 * s * s * 0.6; i++) {
      const a = r() * Math.PI * 2;
      const d = Math.sqrt(r()) * 30 * s;
      items.push({ kind: 'knot', x: cx + Math.cos(a) * d * 1.3, y: cy + Math.sin(a) * d * 0.8 - 6 * s, r: 1.3 + r() * 1.8, col: pick(r, foam), z: 1 });
    }
  return items;
};

/** Layered ridges, a pale river, and wind-bent trees with blossoms of knots. */
export const landscape: Scene = (W, H, r) => {
  const items: Item[] = [];
  // Tuned for a 760×280 bed: stretch the hills and trees with the hero, keep the threads the same size.
  const s = Math.max(1, H / 280);
  const fx = 760 / Math.max(760, W); // horizontal frequencies, so the hills keep their shape when wider
  const ridges = [0, 1, 2, 3].map((i) => {
    const ph = [r() * 6, r() * 6, r() * 6];
    const base = H * (0.22 + i * 0.18);
    const amp = H * (0.09 - i * 0.012);
    return (x: number) =>
      base + amp * (Math.sin(x * 0.009 * fx + ph[0]) + 0.5 * Math.sin(x * 0.023 * fx + ph[1]) + 0.25 * Math.sin(x * 0.051 * fx + ph[2]));
  });
  const LAYERS = [
    ['#ece7da', '#e2dfd7', '#d9e1e6'],
    ['#c7c9e3', '#b5c6dd', '#d8cfe6'],
    ['#a9cfc7', '#8fbfb4', '#cfe3d6'],
    ['#9dbb83', '#c2cf8f', '#7fa77a'],
    ['#d9b26b', '#c98a5a', '#a8b46b', '#e3c88c'],
  ];
  const riverX = (y: number) => W * 0.64 + Math.sin((y * 0.03) / s) * 28 * s;
  const riverW = (y: number) => Math.max(0, (y - ridges[1](W * 0.64)) * 0.22);
  for (let y = 2; y < H; y += 3.3)
    for (let x = -4; x < W + 4; x += 5) {
      const px = x + (r() - 0.5) * 4;
      const py = y + (r() - 0.5) * 2;
      let L = 0;
      while (L < 4 && py > ridges[L](px)) L++;
      if (Math.abs(px - riverX(py)) < riverW(py)) {
        // river: pale, flat stitches
        items.push({ kind: 'thread', pts: trace(px, py, 3, 3, () => [1, 0]), col: pick(r, ['#f4f6f8', '#dfe9ef', '#cfe0ea']), z: 1 });
        continue;
      }
      const ridge = ridges[Math.max(0, L - 1)];
      const slope = L === 0 ? 0 : (ridge(px + 2) - ridge(px - 2)) / 4;
      const m = Math.hypot(1, slope);
      items.push({ kind: 'thread', pts: trace(px, py, 4, 2.4, () => [1 / m, slope / m]), col: pick(r, LAYERS[L]), z: 0 });
    }
  // a tree: twisted trunk strands, branches, knot canopy
  const tree = (bx: number, by: number, tx: number, ty: number, size: number, blossom: string[]) => {
    const scale = size * s;
    const strands = Math.round(10 * scale);
    const bez = (t: number, a: number, b: number, c: number, d: number) =>
      (1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t * t * c + t ** 3 * d;
    const bark = ['#6b4f3a', '#8a6a4a', '#5a6b4a', '#a08560'];
    for (let k = 0; k < strands; k++) {
      const off = (k / (strands - 1) - 0.5) * 12 * scale;
      const tw = (r() - 0.5) * 8 * scale;
      const pts: Pt[] = [];
      const n = Math.round(16 * Math.sqrt(s));
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const spread = off * (1 - t * 0.7);
        pts.push([
          bez(t, bx + spread, bx + 30 * scale + tw, tx - 40 * scale - tw, tx) + spread * 0.3,
          bez(t, by, by - (by - ty) * 0.35, ty + (by - ty) * 0.3, ty),
        ]);
      }
      for (let i = 0; i < n; i += 3) items.push({ kind: 'thread', pts: pts.slice(i, i + 4), col: pick(r, bark), z: 2 });
    }
    const tips: Pt[] = [];
    for (let b = 0; b < 4; b++) {
      // branches
      const a = -Math.PI / 2 + (b - 1.5) * 0.7 + (r() - 0.5) * 0.3;
      const len = (40 + r() * 30) * scale;
      const ex = tx + Math.cos(a) * len * 1.4;
      const ey = ty + Math.sin(a) * len * 0.8;
      for (let k = 0; k < 3; k++) {
        const pts: Pt[] = [];
        const n = Math.max(6, Math.round(6 * s));
        for (let i = 0; i <= n; i++) {
          const t = i / n;
          pts.push([tx + (ex - tx) * t + (k - 1) * 1.5 * Math.sqrt(s), ty + (ey - ty) * t - Math.sin(t * Math.PI) * 10 * scale]);
        }
        for (let i = 0; i < n; i += 3) items.push({ kind: 'thread', pts: pts.slice(i, i + 4), col: i < n / 2 ? '#6b4f3a' : '#7a5c42', z: 2 });
      }
      tips.push([ex, ey]);
    }
    tips.push([tx, ty - 12 * scale]);
    for (const [cx, cy] of tips)
      for (let i = 0; i < 75 * scale * s; i++) {
        const a = r() * Math.PI * 2;
        const d = Math.sqrt(r()) * 24 * scale;
        items.push({ kind: 'knot', x: cx + Math.cos(a) * d * 1.3, y: cy + Math.sin(a) * d * 0.75, r: 1.2 + r() * 1.5, col: pick(r, blossom), z: 3 });
      }
  };
  tree(W * 0.2, H - 6, W * 0.3, H * 0.34, 1, ['#e8a3a8', '#d9707a', '#f2c4c4', '#eab6c0', '#c94a4a']);
  tree(W * 0.86, H * 0.86, W * 0.82, H * 0.5, 0.55, ['#c8352b', '#e0533f', '#b52a22', '#f07a5a']);
  return items;
};

interface Stitch {
  x: number;
  y: number;
  g: number; // 0..1, how far it's been hovered; never goes back down
  done: number; // items sewn so far
  items: Item[];
  cell: number; // which 40px hero cell it sits in
  jitter: number;
}

export class Embroidery implements Surface {
  readonly hint = 'Hover to stitch · double-click to unpick';
  touched = false;
  private stitches: Stitch[] = [];
  /** Stitch indexes per hero cell, for drawing dots and slicing. */
  private byCell: number[][] = [];
  private fabric = document.createElement('canvas');
  private fc = this.fabric.getContext('2d')!;
  private cols = 0;
  private rows = 0;
  private cell = 40;
  private dpr = 1;

  constructor(private scene: Scene = threadwave) {}

  get length() {
    return this.cols * this.rows;
  }

  resize(cols: number, rows: number, cell: number) {
    if (cols === this.cols && rows === this.rows && cell === this.cell && this.stitches.length) return;
    Object.assign(this, { cols, rows, cell });
    this.build();
  }

  /** (Re)start the piece: blank paper, and the whole scene bucketed into stitch cells. */
  private build() {
    const W = this.cols * this.cell;
    const H = this.rows * this.cell;
    this.dpr = Math.min(devicePixelRatio || 1, 2);
    this.fabric.width = Math.round(W * this.dpr);
    this.fabric.height = Math.round(H * this.dpr);
    const fc = this.fc;
    fc.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const r = rng(4242);
    fc.fillStyle = PAPER;
    fc.fillRect(0, 0, W, H);
    for (let i = 0; i < (W * H) / 60; i++) {
      // paper grain
      fc.fillStyle = `rgba(120,95,60,${0.03 + r() * 0.05})`;
      fc.fillRect(r() * W, r() * H, 1, 1);
    }
    const sc = Math.floor(W / STITCH) + 1;
    const sr = Math.floor(H / STITCH) + 1;
    const ox = (W - (sc - 1) * STITCH) / 2;
    const oy = (H - (sr - 1) * STITCH) / 2;
    this.stitches = [];
    this.byCell = Array.from({ length: this.cols * this.rows }, () => []);
    for (let row = 0; row < sr; row++)
      for (let col = 0; col < sc; col++) {
        const x = ox + col * STITCH;
        const y = oy + row * STITCH;
        const cell = Math.min(this.rows - 1, Math.floor(y / this.cell)) * this.cols + Math.min(this.cols - 1, Math.floor(x / this.cell));
        this.byCell[cell].push(this.stitches.length);
        this.stitches.push({ x, y, g: 0, done: 0, items: [], cell, jitter: 0.75 + r() * 0.5 });
      }
    const nearest = (x: number, y: number) => {
      const col = Math.max(0, Math.min(sc - 1, Math.round((x - ox) / STITCH)));
      const row = Math.max(0, Math.min(sr - 1, Math.round((y - oy) / STITCH)));
      return this.stitches[row * sc + col];
    };
    for (const it of this.scene(W, H, r)) {
      const [x, y] = it.kind === 'thread' ? it.pts[it.pts.length >> 1] : [it.x, it.y];
      nearest(x, y).items.push(it);
    }
    // background layers first, otherwise shuffled so a cell fills in evenly
    for (const s of this.stitches) {
      s.items = s.items
        .map((it) => [it.z, r(), it] as const)
        .sort((a, b) => a[0] - b[0] || a[1] - b[1])
        .map((e) => e[2]);
    }
  }

  step(dt: number, cursor: { x: number; y: number } | null, hidden: (i: number) => boolean = () => false) {
    const k = Math.min(dt, 64) / (1000 / 60);
    let busy = false;
    for (const s of this.stitches) {
      if (s.done >= s.items.length) continue;
      if (s.g < 1 && cursor && !hidden(s.cell) && Math.hypot(s.x - cursor.x, s.y - cursor.y) < RADIUS * s.jitter) {
        s.g = Math.min(1, s.g + GROW * k);
        this.touched = true;
        busy = true;
      }
      // sew up to the hovered amount; never unpick
      const target = s.g >= 1 ? s.items.length : Math.floor(clamp01(s.g) * s.items.length);
      while (s.done < target) {
        const it = s.items[s.done++];
        if (it.kind === 'knot') sewKnot(this.fc, it.x, it.y, it.r, it.col);
        else sewThread(this.fc, it.pts, it.col);
        busy = true;
      }
    }
    return busy;
  }

  draw(ctx: Ctx, i: number, cx: number, cy: number, sx = 1) {
    const c = this.cell;
    const col = i % this.cols;
    const row = Math.floor(i / this.cols);
    const w = c * sx;
    const d = this.dpr;
    ctx.drawImage(this.fabric, col * c * d, row * c * d, c * d, c * d, cx - w / 2, cy - c / 2, w, c);
    if (sx < 0.98) return;
    ctx.fillStyle = DOT;
    for (const si of this.byCell[i] ?? []) {
      const s = this.stitches[si];
      if (s.done || !s.items.length) continue;
      ctx.beginPath();
      ctx.arc(cx - c / 2 + (s.x - col * c), cy - c / 2 + (s.y - row * c), 1.1, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /** Stitch everything near a point at once (taps on phones; clicks do nothing extra on desktop). */
  pin(x: number, y: number) {
    this.touched = true;
    for (const s of this.stitches) if (Math.hypot(s.x - x, s.y - y) < RADIUS * 1.2 * s.jitter) s.g = 1;
  }

  clear() {
    this.build();
  }

  /** Sew the whole piece in a diagonal wave. */
  reveal(stagger = 18) {
    for (const s of this.stitches)
      setTimeout(() => (s.g = 1), ((s.x + s.y) / this.cell) * stagger);
  }
}
