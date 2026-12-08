// Seasons hero, ported from the flower-bed experiments: a dense grove of small trees on the dark
// ground. Trees grow where the cursor is, and the cursor's position across the hero sets their season:
// spring, summer, autumn and winter from left to right. A click keeps the trees under it in the season
// they're in; a double-click lets them all go.
// The grove is drawn onto an offscreen "scene" canvas each frame; the flip engine draws every 40px hero
// cell as a slice of it.
import type { Surface } from './surface';

type Ctx = CanvasRenderingContext2D;
interface Blob { a: number; len: number; at: number; r: number; warm: number; dx: number; dy: number }
interface Tree {
  x: number; y: number; h: number; size: number; tips: Blob[]; phase: number; fall: number; jitter: number;
  g: number; sea: number; pinned: boolean; target: boolean; cell: number;
}

const SPACING = 15; // between tree sites, px (the original used 26 with half of them empty)
const DENSITY = 0.9; // share of sites that hold a tree
const RADIUS = 110; // hover reach, px
const PIN_RADIUS = 70;
const GROW = 0.04; // per 60fps frame
const SHRINK = 0.015;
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
  readonly hint = 'Move across for the seasons · click to keep one · double-click to let go';
  touched = false;
  private trees: Tree[] = [];
  private scene = document.createElement('canvas');
  private sc = this.scene.getContext('2d')!;
  /** The resting dots, drawn once. */
  private base = document.createElement('canvas');
  /** Dots plus every kept (pinned, fully grown) tree, redrawn only when that set changes. */
  private still = document.createElement('canvas');
  private stillDirty = true;
  private cols = 0;
  private rows = 0;
  private cell = 40;
  private dpr = 1;
  private W = 0;
  private H = 0;
  private t = 0;
  private sea = -1;
  private reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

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
    this.plant();
    this.render();
  }

  /** Lay out the grove: a jittered grid, nearer (lower) trees drawn last so they overlap the ones behind. */
  private plant() {
    const { W, H } = this;
    const sc = Math.floor(W / SPACING);
    const sr = Math.floor(H / SPACING);
    const ox = (W - (sc - 1) * SPACING) / 2;
    const oy = (H - (sr - 1) * SPACING) / 2;
    this.trees = [];
    const bc = this.base.getContext('2d')!;
    bc.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    bc.clearRect(0, 0, W, H);
    bc.fillStyle = DOT;
    for (let row = 0; row < sr; row++)
      for (let col = 0; col < sc; col++) {
        const r = rng(row * 7919 + col * 104729 + 17);
        const x = ox + col * SPACING + (r() - 0.5) * SPACING * 0.7;
        const y = oy + row * SPACING + (r() - 0.5) * SPACING * 0.7;
        bc.beginPath();
        bc.arc(x, y, 1, 0, Math.PI * 2);
        bc.fill();
        if (r() > DENSITY || y < 30) continue;
        const size = 1 + r() * 0.6;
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
        const cell = Math.min(this.rows - 1, Math.floor(y / this.cell)) * this.cols + Math.min(this.cols - 1, Math.floor(x / this.cell));
        this.trees.push({ x, y, h, size, tips, phase: r() * Math.PI * 2, fall: r() * 40, jitter: 0.75 + r() * 0.5, g: 0, sea: 0, pinned: false, target: false, cell });
      }
    this.trees.sort((a, b) => a.y - b.y);
    this.stillDirty = true;
  }

  /** Kept trees don't change, so they live on the still layer instead of being redrawn every frame. */
  private settled(p: Tree) {
    return p.pinned && p.g >= 1;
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
    const cur = Math.max(0, this.sea);
    for (const p of this.trees) {
      p.target = !!cursor && !hidden(p.cell) && Math.hypot(p.x - cursor.x, p.y - cursor.y) < RADIUS * p.jitter;
      if (p.target) this.touched = true;
      const goal = p.target || p.pinned ? 1 : 0;
      if (p.g !== goal) {
        if (this.settled(p)) this.stillDirty = true;
        const sp = (goal > p.g ? GROW : SHRINK) * k;
        p.g += Math.sign(goal - p.g) * Math.min(sp, Math.abs(goal - p.g));
        busy = true;
        if (this.settled(p)) this.stillDirty = true;
      }
      if (p.target && !p.pinned) p.sea = cur;
      // Growing trees sway; autumn trees drop leaves. Both keep animating.
      if (p.g > 0.01 && !this.reduced && (!this.settled(p) || w(p.sea, 2) > 0.05)) busy = true;
    }
    if (busy || this.stillDirty) this.render(cursor ? cur : -1);
    busy ||= this.stillDirty;
    return busy;
  }

  private render(label = -1) {
    const { W, H, t } = this;
    if (this.stillDirty) {
      this.stillDirty = false;
      const sc = this.still.getContext('2d')!;
      sc.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      sc.clearRect(0, 0, W, H);
      sc.drawImage(this.base, 0, 0, W, H);
      this.grove(sc, this.trees.filter((p) => this.settled(p)), 0, false);
    }
    const c = this.sc;
    c.clearRect(0, 0, W, H);
    c.drawImage(this.still, 0, 0, W, H);
    this.grove(c, this.trees.filter((p) => p.g > 0.01 && !this.settled(p)), t, !this.reduced);
    // Autumn: a leaf drifting down from every tree, kept or not.
    if (!this.reduced)
      for (const p of this.trees) {
        const wA = w(p.sea, 2);
        if (p.g <= 0.01 || wA <= 0.05) continue;
        const e = ease(clamp01(p.g));
        const k = ((t * 0.02 + p.fall) % 40) / 40;
        c.globalAlpha = wA * clamp01(p.g) * (1 - k);
        c.fillStyle = p.fall > 20 ? '#b8432f' : '#d9722b';
        c.save();
        c.translate(p.x + Math.sin(k * 8 + p.phase) * 6, p.y - p.h * 0.7 * e + k * p.h * 0.9);
        c.rotate(k * 6);
        c.beginPath();
        c.ellipse(0, 0, 2.2, 1.1, 0, 0, Math.PI * 2);
        c.fill();
        c.restore();
      }
    c.globalAlpha = 1;
    if (label >= 0) {
      c.globalAlpha = 0.6;
      c.fillStyle = '#d9d6c7';
      c.font = 'italic 15px Newsreader, Georgia, serif';
      c.textAlign = 'left';
      c.textBaseline = 'top';
      c.fillText(NAMES[Math.min(3, Math.round(label))], 16, 14);
      c.globalAlpha = 1;
    }
  }

  /** Snow on the ground under winter trees, then the trees back to front. */
  private grove(c: Ctx, trees: Tree[], t: number, sway: boolean) {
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
    for (const p of trees) this.tree(c, p, t, sway);
    c.globalAlpha = 1;
  }

  private tree(c: Ctx, p: Tree, t: number, swaying: boolean) {
    const s = p.sea;
    const e = ease(clamp01(p.g));
    const a01 = clamp01(p.g);
    const sway = swaying ? Math.sin(t * 0.0012 + p.phase) * 0.04 : 0;
    c.globalAlpha = a01;
    c.strokeStyle = BARK;
    c.lineWidth = 1.5 * p.size;
    c.beginPath();
    c.moveTo(p.x, p.y);
    c.lineTo(p.x + sway * p.h * 0.3, p.y - p.h * e);
    c.stroke();
    c.lineWidth = 0.9 * p.size;
    const ends = p.tips.map((tp) => {
      const bx = p.x, by = p.y - p.h * tp.at * e, a = tp.a + sway;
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

  /** Keep the trees near a point in the season they're in now. */
  pin(x: number, y: number) {
    this.touched = true;
    const s = this.sea >= 0 ? this.sea : this.seasonAt(x);
    for (const p of this.trees)
      if (Math.hypot(p.x - x, p.y - y) < PIN_RADIUS * p.jitter) {
        if (!p.pinned && p.g < 0.05) p.sea = s;
        p.pinned = true;
      }
    this.stillDirty = true;
  }

  clear() {
    for (const p of this.trees) p.pinned = false;
    this.stillDirty = true;
  }

  /** Grow the whole grove in a diagonal wave, each tree in the season of where it stands. */
  reveal(stagger = 18) {
    for (const p of this.trees)
      setTimeout(() => {
        p.sea = this.seasonAt(p.x);
        p.pinned = true;
        this.stillDirty = true;
      }, ((p.x + p.y) / this.cell) * stagger);
  }
}
