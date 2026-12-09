// Seasons hero, ported from the flower-bed experiments: a dense grove of small trees on the dark
// ground. Trees grow where the cursor passes and stay. The cursor's position across the hero sets the
// season of the trees under it: spring, summer, autumn and winter from left to right. A tree keeps the
// season it had when the cursor left it. Each season has its own particles: petals, fireflies, falling
// leaves, snow. Double-click clears the grove.
//
// Drawing: every tree lives on a "still" canvas split into 80px chunks. A chunk is redrawn (all its trees,
// back to front) in the frame any tree in it grows or changes season, so overlaps are always right and
// nothing is drawn twice. Every frame the scene is the still layer plus particles. The flip engine draws
// each 40px hero cell as a slice of the scene.
import type { SeasonsListener } from './sound';
import type { Surface } from './surface';

type Ctx = CanvasRenderingContext2D;
interface Blob { a: number; len: number; at: number; r: number; warm: number; dx: number; dy: number }
interface Tree {
  x: number; y: number; h: number; size: number; tips: Blob[]; phase: number; fall: number; jitter: number;
  emits: boolean; g: number; sea: number; kept: boolean; chunks: number[];
}
export interface SeasonsOptions {
  /** Between tree sites, px. */
  spacing?: number;
  /** Share of sites that hold a tree. */
  density?: number;
  /** Tree size multiplier. */
  scale?: number;
}

const RADIUS = 110; // hover reach, px
const TAP_RADIUS = 70;
const GROW = 0.04; // per 60fps frame
const SHRINK = 0.015;
const CHUNK = 80; // still-layer chunk, px
const NAMES = ['Spring', 'Summer', 'Autumn', 'Winter'];
const FOLIAGE = ['#f0bccb', '#5b8a58', '#d9722b', '#e8eef2'];
const FOLIAGE_WARM = ['#5b8a58', '#b8432f', '#b8432f', '#e8eef2'];
const BARK = '#6b4f3a';
const SNOW = '#eef3f6';
const DOT = 'rgba(217, 214, 199, 0.22)';

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
/** Weight of season k at season position s (0..3). */
const w = (s: number, k: number) => Math.max(0, 1 - Math.abs(s - k));
const rng = (seed: number) => () => {
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const rgb = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
};
/** Colour along a list of hex stops, t in [0, 1]. */
function ramp(stops: string[], t: number) {
  const x = clamp01(t) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(x));
  const f = x - i;
  const a = rgb(stops[i]);
  const b = rgb(stops[i + 1]);
  return `rgb(${a.map((v, k) => Math.round(v + (b[k] - v) * f)).join(',')})`;
}

export class Seasons implements Surface {
  readonly hint = 'Move across for the seasons · double-click to clear';
  touched = false;
  /** Told about seasons and growth, for the soundscape. */
  listener: SeasonsListener | null = null;
  private mixAt = 0;
  private trees: Tree[] = [];
  private scene = document.createElement('canvas');
  private sc = this.scene.getContext('2d')!;
  /** The resting dots, drawn once. */
  private base = document.createElement('canvas');
  /** Dots plus every settled tree. */
  private still = document.createElement('canvas');
  private stc = this.still.getContext('2d')!;
  private byChunk: Tree[][] = [];
  private dirty = new Set<number>();
  private ccols = 0;
  private cols = 0;
  private rows = 0;
  private cell = 40;
  private dpr = 1;
  private W = 0;
  private H = 0;
  private t = 0;
  private sea = -1;
  private hadCursor = false;
  private reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private spacing: number;
  private density: number;
  private scale: number;

  constructor(opts: SeasonsOptions = {}) {
    this.spacing = opts.spacing ?? 19;
    this.density = opts.density ?? 0.75;
    this.scale = opts.scale ?? 1;
  }

  get length() {
    return this.cols * this.rows;
  }

  resize(cols: number, rows: number, cell: number) {
    if (cols === this.cols && rows === this.rows && cell === this.cell && this.trees.length) return;
    Object.assign(this, { cols, rows, cell, W: cols * cell, H: rows * cell });
    this.dpr = Math.min(devicePixelRatio || 1, 2);
    for (const c of [this.scene, this.base, this.still]) {
      c.width = Math.round(this.W * this.dpr);
      c.height = Math.round(this.H * this.dpr);
    }
    this.sc.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.stc.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.plant();
    this.render(-1);
  }

  /** Lay out the grove: a jittered grid, nearer (lower) trees drawn last so they overlap the ones behind. */
  private plant() {
    const { W, H, spacing: sp } = this;
    const sc = Math.floor(W / sp);
    const sr = Math.floor(H / sp);
    const ox = (W - (sc - 1) * sp) / 2;
    const oy = (H - (sr - 1) * sp) / 2;
    this.trees = [];
    const bc = this.base.getContext('2d')!;
    bc.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    bc.clearRect(0, 0, W, H);
    bc.fillStyle = DOT;
    for (let row = 0; row < sr; row++)
      for (let col = 0; col < sc; col++) {
        const r = rng(row * 7919 + col * 104729 + 17);
        const x = ox + col * sp + (r() - 0.5) * sp * 0.7;
        const y = oy + row * sp + (r() - 0.5) * sp * 0.7;
        bc.beginPath();
        bc.arc(x, y, 1, 0, Math.PI * 2);
        bc.fill();
        if (r() > this.density || y < 30 * this.scale) continue;
        const size = (1 + r() * 0.6) * this.scale;
        const h = Math.min(y - 14, (18 + r() * 20) * size);
        const n = 4 + Math.floor(r() * 3);
        const tips: Blob[] = [];
        for (let k = 0; k < n; k++) {
          const a = -Math.PI / 2 + (k / (n - 1) - 0.5) * 1.9 + (r() - 0.5) * 0.35;
          const blob = { a, len: (6 + r() * 7) * size, at: 0.5 + r() * 0.45, r: (3.8 + r() * 2.6) * size, warm: r(), dx: 0, dy: 0 };
          tips.push(blob);
          // A smaller second blob tucked against each one fills the canopy out.
          if (r() < 0.75)
            tips.push({ ...blob, r: blob.r * (0.55 + r() * 0.25), warm: r(), dx: (r() - 0.5) * 5 * size, dy: (r() - 0.6) * 5 * size });
        }
        this.trees.push({
          x, y, h, size, tips, phase: r() * Math.PI * 2, fall: r() * 40, jitter: 0.75 + r() * 0.5, emits: r() < 0.5,
          g: 0, sea: 0, kept: false, chunks: [],
        });
      }
    this.trees.sort((a, b) => a.y - b.y);
    // Bucket trees into every chunk their bounds touch (canopy up to ~30px either side, snow below).
    this.ccols = Math.ceil(W / CHUNK);
    const crows = Math.ceil(H / CHUNK);
    this.byChunk = Array.from({ length: this.ccols * crows }, () => []);
    for (const p of this.trees) {
      const reach = 32 * p.size;
      const c0 = Math.max(0, Math.floor((p.x - reach) / CHUNK)), c1 = Math.min(this.ccols - 1, Math.floor((p.x + reach) / CHUNK));
      const r0 = Math.max(0, Math.floor((p.y - p.h - 20 * p.size) / CHUNK)), r1 = Math.min(crows - 1, Math.floor((p.y + 4 * p.size) / CHUNK));
      for (let r = r0; r <= r1; r++)
        for (let c = c0; c <= c1; c++) {
          const id = r * this.ccols + c;
          p.chunks.push(id);
          this.byChunk[id].push(p);
        }
    }
    this.dirty = new Set(this.byChunk.keys());
  }

  /** Cursor x → season, with a little pure spring and winter at either end. */
  private seasonAt(x: number) {
    return clamp01((x / this.W - 0.06) / 0.88) * 3;
  }

  step(dt: number, cursor: { x: number; y: number } | null, hidden: (i: number) => boolean = () => false) {
    const k = Math.min(dt, 64) / (1000 / 60);
    this.t += dt;
    let busy = false;
    if (cursor) {
      const goal = this.seasonAt(cursor.x);
      this.sea = this.sea < 0 ? goal : this.sea + (goal - this.sea) * (1 - 0.92 ** k);
      if (Math.abs(goal - this.sea) > 0.002) busy = true;
    }
    if (cursor || this.hadCursor) busy = true; // the label appears and goes
    this.hadCursor = !!cursor;
    const cur = Math.max(0, this.sea);
    const cell = this.cell;
    const L = this.listener;
    L?.season(cursor ? cur : null);
    const mix = [0, 0, 0, 0];
    for (const p of this.trees) {
      let changed = false;
      const d = cursor ? Math.hypot(p.x - cursor.x, p.y - cursor.y) : Infinity;
      const reach = RADIUS * p.jitter;
      if (
        d < reach &&
        !hidden(Math.min(this.rows - 1, Math.floor(p.y / cell)) * this.cols + Math.min(this.cols - 1, Math.floor(p.x / cell)))
      ) {
        this.touched = true;
        if (!p.kept || p.g < 0.02) p.sea = cur; // new trees come up in the season you're in
        p.kept = true;
        // Grown trees turn towards the cursor's season, fast at the centre and slowly at the edge,
        // so a sweep leaves a gradient rather than a disc.
        const diff = cur - p.sea;
        if (Math.abs(diff) > 0.002) {
          const prox = 1 - d / reach;
          p.sea += diff * Math.min(1, 0.1 * k * prox * prox * 2);
          changed = true;
        }
      }
      const goal = p.kept ? 1 : 0;
      if (p.g !== goal) {
        const was = p.g;
        const sp = (goal > p.g ? GROW : SHRINK) * k;
        p.g += Math.sign(goal - p.g) * Math.min(sp, Math.abs(goal - p.g));
        changed = true;
        if (was < 1 && p.g >= 1) L?.grown(Math.min(1, p.h / (58 * this.scale)), p.x / this.W, p.sea);
      }
      if (L && p.g > 0.01) for (let s = 0; s < 4; s++) mix[s] += w(p.sea, s) * p.g;
      if (changed) for (const id of p.chunks) this.dirty.add(id);
      if (p.g > 0.01 && p.emits && !this.reduced) busy = true; // particles
    }
    if (L && this.t - this.mixAt > 400) {
      this.mixAt = this.t;
      L.grove(mix.map((m) => m / Math.max(1, this.trees.length)));
    }
    busy ||= this.dirty.size > 0;
    if (busy) this.render(cursor ? cur : -1);
    return busy;
  }

  /** Redraw the dirty chunks of the still layer. */
  private bake() {
    const c = this.stc;
    for (const id of this.dirty) {
      this.dirty.delete(id);
      const x = (id % this.ccols) * CHUNK, y = Math.floor(id / this.ccols) * CHUNK;
      const cw = Math.min(CHUNK, this.W - x), ch = Math.min(CHUNK, this.H - y);
      const d = this.dpr;
      c.save();
      c.beginPath();
      c.rect(x, y, cw, ch);
      c.clip();
      c.clearRect(x, y, cw, ch);
      c.drawImage(this.base, x * d, y * d, cw * d, ch * d, x, y, cw, ch);
      this.grove(c, this.byChunk[id].filter((p) => p.g > 0.01));
      c.restore();
    }
  }

  private render(label: number) {
    const { W, H, t } = this;
    this.bake();
    const c = this.sc;
    c.clearRect(0, 0, W, H);
    c.drawImage(this.still, 0, 0, W, H);
    if (!this.reduced) this.particles(c, t);
    c.globalAlpha = 1;
    if (label >= 0) {
      c.globalAlpha = 0.9;
      c.fillStyle = '#f2b673'; // --accent-hot, like the sound toggle when it's on
      c.font = 'italic 15px Newsreader, Georgia, serif';
      c.textAlign = 'left';
      c.textBaseline = 'top';
      c.fillText(NAMES[Math.min(3, Math.round(label))], 16, 14);
      c.globalAlpha = 1;
    }
  }

  /** One particle per emitting tree, blended by its season: petals, fireflies, leaves, snow. */
  private particles(c: Ctx, t: number) {
    for (const p of this.trees) {
      if (!p.emits || p.g <= 0.01) continue;
      const a01 = clamp01(p.g);
      const e = ease(a01);
      const s = p.sea;
      const sz = p.size;
      // Spring: a petal drifting sideways on the breeze.
      const wS = w(s, 0);
      if (wS > 0.05) {
        const k = ((t * 0.014 + p.fall) % 40) / 40;
        c.globalAlpha = wS * a01 * Math.min(1, k * 5) * (1 - k);
        c.fillStyle = p.fall > 20 ? '#fbe3ea' : '#f0bccb';
        c.save();
        c.translate(p.x + k * 22 * sz + Math.sin(k * 7 + p.phase) * 5, p.y - p.h * 0.75 * e + k * p.h * 0.85);
        c.rotate(k * 9 + p.phase);
        c.beginPath();
        c.ellipse(0, 0, 1.9, 1.1, 0, 0, Math.PI * 2);
        c.fill();
        c.restore();
      }
      // Summer: a firefly wandering round the canopy, blinking.
      const wSu = w(s, 1);
      if (wSu > 0.05) {
        const blink = Math.max(0, Math.sin(t * 0.0025 + p.phase * 5)) ** 3;
        if (blink > 0.02) {
          const fx = p.x + Math.sin(t * 0.0007 + p.phase) * 12 * sz;
          const fy = p.y - p.h * 0.8 * e + Math.cos(t * 0.0009 + p.phase * 1.3) * 9 * sz;
          c.globalAlpha = wSu * a01 * blink * 0.25;
          c.fillStyle = '#f4e27a';
          c.beginPath();
          c.arc(fx, fy, 3.2, 0, Math.PI * 2);
          c.fill();
          c.globalAlpha = wSu * a01 * blink;
          c.fillStyle = '#fff6c2';
          c.beginPath();
          c.arc(fx, fy, 1.1, 0, Math.PI * 2);
          c.fill();
        }
      }
      // Autumn: a leaf tumbling down.
      const wA = w(s, 2);
      if (wA > 0.05) {
        const k = ((t * 0.02 + p.fall) % 40) / 40;
        c.globalAlpha = wA * a01 * (1 - k);
        c.fillStyle = p.fall > 20 ? '#b8432f' : '#d9722b';
        c.save();
        c.translate(p.x + Math.sin(k * 8 + p.phase) * 6, p.y - p.h * 0.7 * e + k * p.h * 0.9);
        c.rotate(k * 6);
        c.beginPath();
        c.ellipse(0, 0, 2.2, 1.1, 0, 0, Math.PI * 2);
        c.fill();
        c.restore();
      }
      // Winter: snow falling past the bare branches.
      const wW = w(s, 3);
      if (wW > 0.05) {
        for (let j = 0; j < 2; j++) {
          const k = ((t * 0.011 + p.fall + j * 20) % 40) / 40;
          c.globalAlpha = wW * a01 * Math.min(1, k * 4) * (1 - k) * 0.95;
          c.fillStyle = SNOW;
          c.beginPath();
          c.arc(p.x + (j ? 9 : -7) * sz + Math.sin(k * 5 + p.phase + j) * 4, p.y - p.h * 1.25 + k * (p.h * 1.3), j ? 1 : 1.4, 0, Math.PI * 2);
          c.fill();
        }
      }
    }
    c.globalAlpha = 1;
  }

  /** Snow on the ground under winter trees, then the trees back to front. */
  private grove(c: Ctx, trees: Tree[]) {
    c.lineCap = 'round';
    for (const p of trees) {
      const wW = w(p.sea, 3);
      if (wW <= 0.05) continue;
      const e = ease(clamp01(p.g));
      c.globalAlpha = wW * clamp01(p.g) * 0.9;
      c.fillStyle = SNOW;
      c.beginPath();
      c.ellipse(p.x, p.y + 1, 8 * p.size * e, 2.2 * p.size * e, 0, 0, Math.PI * 2);
      c.fill();
    }
    for (const p of trees) this.tree(c, p);
    c.globalAlpha = 1;
  }

  private tree(c: Ctx, p: Tree) {
    const s = p.sea;
    const e = ease(clamp01(p.g));
    const a01 = clamp01(p.g);
    c.globalAlpha = a01;
    c.strokeStyle = BARK;
    c.lineWidth = 1.5 * p.size;
    c.beginPath();
    c.moveTo(p.x, p.y);
    c.lineTo(p.x, p.y - p.h * e);
    c.stroke();
    c.lineWidth = 0.9 * p.size;
    const ends = p.tips.map((tp) => {
      const bx = p.x, by = p.y - p.h * tp.at * e, a = tp.a;
      const ex = bx + Math.cos(a) * tp.len * e, ey = by + Math.sin(a) * tp.len * e;
      if (!tp.dx) {
        c.beginPath();
        c.moveTo(bx, by);
        c.lineTo(ex, ey);
        c.stroke();
      }
      return [ex + tp.dx * e, ey + tp.dy * e, tp] as const;
    });
    // Foliage: size and colour follow the season (bare in winter).
    const size = 0.55 * w(s, 0) + 1 * w(s, 1) + 0.85 * w(s, 2);
    const wS = w(s, 0), wW = w(s, 3);
    for (const [ex, ey, tp] of ends) {
      if (size > 0.02) {
        const autumnWarm = s > 1.5 && s < 2.5 && tp.warm > 0.6;
        c.globalAlpha = 0.9 * a01;
        c.fillStyle = ramp(autumnWarm ? FOLIAGE_WARM : FOLIAGE, s / 3);
        c.beginPath();
        c.arc(ex, ey, tp.r * size * e, 0, Math.PI * 2);
        c.fill();
      }
      if (wS > 0.05) {
        // Spring: blossoms on the blobs.
        c.globalAlpha = wS * a01;
        c.fillStyle = '#fbe3ea';
        for (let k = 0; k < 5; k++) {
          const a = k * 1.2566 + tp.a;
          c.beginPath();
          c.arc(ex + Math.cos(a) * 1.8 * p.size, ey + Math.sin(a) * 1.8 * p.size, 0.9 * e, 0, Math.PI * 2);
          c.fill();
        }
      }
      if (wW > 0.05 && !tp.dx) {
        // Winter: a snowflake at each bare branch tip.
        c.globalAlpha = wW * a01;
        c.strokeStyle = SNOW;
        c.lineWidth = 0.7;
        c.beginPath();
        for (let k = 0; k < 6; k++) {
          const a = (k * Math.PI) / 3;
          c.moveTo(ex, ey);
          c.lineTo(ex + Math.cos(a) * 2.6 * e, ey + Math.sin(a) * 2.6 * e);
        }
        c.stroke();
        c.strokeStyle = BARK;
      }
    }
  }

  draw(ctx: Ctx, i: number, cx: number, cy: number, sx = 1) {
    const c = this.cell;
    const col = i % this.cols;
    const row = Math.floor(i / this.cols);
    const wd = c * sx;
    const d = this.dpr;
    ctx.drawImage(this.scene, col * c * d, row * c * d, c * d, c * d, cx - wd / 2, cy - c / 2, wd, c);
  }

  /** A tap (phones): grow the trees near it, in the season of where it lands. Clicks add nothing on desktop. */
  pin(x: number, y: number) {
    this.touched = true;
    const s = this.seasonAt(x);
    for (const p of this.trees)
      if (!p.kept && Math.hypot(p.x - x, p.y - y) < TAP_RADIUS * p.jitter) {
        p.sea = s;
        p.kept = true;
      }
  }

  clear() {
    for (const p of this.trees) p.kept = false;
  }

  /** Grow the whole grove in a diagonal wave, each tree in the season of where it stands. */
  reveal(stagger = 18) {
    for (const p of this.trees)
      setTimeout(() => {
        p.sea = this.seasonAt(p.x);
        p.kept = true;
      }, ((p.x + p.y) / this.cell) * stagger);
  }
}
