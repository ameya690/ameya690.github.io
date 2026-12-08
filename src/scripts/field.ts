// The canvas over the hero area. It has two surfaces:
// - video: untouched cells are transparent, so the real <video> shows through at full quality; the canvas
//   only paints grid lines, panel cells, and cells mid-flip (front: that cell's slice of the video).
// - a Surface (src/scripts/surface.ts: Moroccan tiles, Threadwave): every cell is drawn by the surface,
//   which reacts to the cursor; mid-flip cards show that cell on the front.
// Either way a flipping cell is a card whose back is the panel colour.
import type { Geometry } from './grid';
import type { Surface } from './surface';

const CELL_MS = 250; // one cell's flip
const SPREAD_MS = 450; // first cell to last cell starting, so a whole wave takes ~700ms
const JITTER_MS = 60; // per-cell randomness so the wave front isn't a ruler-straight line
const FADE_MS = 200; // prefers-reduced-motion: crossfade instead of flipping
const BACK_CELL_MS = 150; // switching panels: the old one rolls back quickly first
const BACK_SPREAD_MS = 200;
const PEEK_COLS = 2;
const PEEK_ANGLE = (15 * Math.PI) / 180;

type Face = 0 | 1; // 0 = cave (video), 1 = panel

interface Flip {
  from: Face;
  to: Face;
  start: number;
  dur: number;
  fade: boolean;
  /** Runs once this flip finishes (a swap: roll back, then open). */
  next?: Flip;
}

const css = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
/** Stable pseudo-random number in [0, 1) per cell. */
const hash = (x: number, y: number) => {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
};

export class Field {
  private ctx: CanvasRenderingContext2D;
  private g!: Geometry;
  private w = 0; // cave width in cells
  private faces = new Uint8Array(0);
  private flips = new Map<number, Flip>();
  private peek = 0;
  private peekTarget = 0;
  private cursor: { x: number; y: number } | null = null;
  private raf = 0;
  private poster = new Image();
  private colors = { bg: '', surface: '' };
  private last = 0;
  /** ms from the last transition() call until its opening wave starts (non-zero only for swaps). */
  lead = 0;

  constructor(
    private canvas: HTMLCanvasElement,
    private video: HTMLVideoElement,
    private reduced: boolean,
    /** When set, the hero is drawn by this surface instead of the video. */
    private surface: Surface | null = null,
  ) {
    this.ctx = canvas.getContext('2d')!;
    this.poster.src = video.poster;
    this.colors = { bg: css('--bg'), surface: css('--surface') };
    // Cards showing the cave need the first frame; until then they use the poster.
    video.addEventListener('loadeddata', () => this.request());
  }

  resize(g: Geometry) {
    this.g = g;
    this.w = g.x1 - g.x0;
    this.faces = new Uint8Array(this.w * (g.y1 - g.y0));
    this.flips.clear();
    this.surface?.resize(this.w, g.y1 - g.y0, g.cell);
    const dpr = Math.min(devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(innerWidth * dpr);
    this.canvas.height = Math.round(innerHeight * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.request();
  }

  /** Show the panel occupying cells x ≥ left, with no animation. */
  set(left: number) {
    this.flips.clear();
    this.each((x, _y, i) => (this.faces[i] = x >= left ? 1 : 0));
    this.request();
  }

  /**
   * Animate to a panel occupying cells x ≥ left. Cells joining the panel flip in a wave that starts at
   * the right and travels left; cells leaving it flip back in the reverse order. With `swap` (the content
   * is changing), the whole current panel first rolls back quickly, left to right, and then the new one
   * flips open. Returns the duration in ms.
   */
  transition(left: number, swap: boolean): number {
    const now = performance.now();
    // An interrupted flip settles on whichever face it was showing.
    for (const [i, f] of this.flips) this.faces[i] = (now - f.start) / f.dur >= 0.5 ? f.to : f.from;
    this.flips.clear();
    this.lead = 0;
    if (swap && !this.reduced) return this.swap(left, now);

    const changed: { x: number; y: number; i: number; from: Face; to: Face }[] = [];
    this.each((x, y, i) => {
      const from = this.faces[i] as Face;
      const to: Face = x >= left ? 1 : 0;
      if (from !== to || (swap && to === 1)) changed.push({ x, y, i, from, to });
    });
    if (!changed.length) return 0;

    const inbound = changed.filter((c) => c.to === 1);
    const outbound = changed.filter((c) => c.to === 0);
    const span = (cs: typeof changed) => {
      const xs = cs.map((c) => c.x);
      return { min: Math.min(...xs), max: Math.max(...xs) };
    };
    let total = 0;
    const schedule = (cs: typeof changed, order: (x: number, s: { min: number; max: number }) => number) => {
      if (!cs.length) return;
      const s = span(cs);
      for (const c of cs) {
        const delay = this.reduced ? 0 : order(c.x, s) * SPREAD_MS + hash(c.x, c.y) * JITTER_MS;
        const dur = this.reduced ? FADE_MS : CELL_MS;
        this.faces[c.i] = c.from;
        this.flips.set(c.i, { from: c.from, to: c.to, start: now + delay, dur, fade: this.reduced });
        total = Math.max(total, delay + dur);
      }
    };
    const frac = (n: number, s: { min: number; max: number }) => (s.max === s.min ? 0 : n / (s.max - s.min));
    schedule(inbound, (x, s) => frac(s.max - x, s)); // right → left
    schedule(outbound, (x, s) => frac(x - s.min, s)); // left → right (opening, played backwards)
    this.request();
    return total;
  }

  /** Roll every panel cell back to the cave (left → right, fast), then open the new panel (right → left). */
  private swap(left: number, now: number): number {
    let min = Infinity, max = -Infinity, omin = Infinity, omax = -Infinity;
    this.each((x, _y, i) => {
      if (this.faces[i]) (min = Math.min(min, x)), (max = Math.max(max, x));
      if (x >= left) (omin = Math.min(omin, x)), (omax = Math.max(omax, x));
    });
    const frac = (n: number, a: number, b: number) => (b === a ? 0 : n / (b - a));
    let back = 0;
    const closing = new Map<number, Flip>();
    this.each((x, y, i) => {
      if (!this.faces[i]) return;
      const delay = frac(x - min, min, max) * BACK_SPREAD_MS + hash(x, y) * JITTER_MS * 0.5;
      closing.set(i, { from: 1, to: 0, start: now + delay, dur: BACK_CELL_MS, fade: false });
      back = Math.max(back, delay + BACK_CELL_MS);
    });
    const lead = closing.size ? back : 0;
    let total = lead;
    this.each((x, y, i) => {
      if (x < left) return;
      const delay = lead + frac(omax - x, omin, omax) * SPREAD_MS + hash(x, y) * JITTER_MS;
      const opening: Flip = { from: 0, to: 1, start: now + delay, dur: CELL_MS, fade: false };
      const first = closing.get(i);
      if (first) first.next = opening;
      else this.flips.set(i, opening);
      total = Math.max(total, delay + CELL_MS);
    });
    for (const [i, f] of closing) this.flips.set(i, f);
    this.lead = lead;
    this.request();
    return total;
  }

  /** The hover "peek": the rightmost cave columns turn slightly, hinting where panels come from. */
  setPeek(on: boolean) {
    this.peekTarget = on && !this.reduced ? 1 : 0;
    this.request();
  }

  setCursor(x: number | null, y = 0) {
    this.cursor = x === null ? null : { x, y };
    this.request();
  }

  /** Surface: a click at a viewport point. */
  pin(x: number, y: number) {
    if (!this.surface) return;
    const { cell, ox, oy, x0, y0 } = this.g;
    this.surface.pin(x - (ox + x0 * cell), y - (oy + y0 * cell));
    this.request();
  }

  clearPins() {
    this.surface?.clear();
    this.request();
  }

  get touched() {
    return this.surface?.touched ?? false;
  }

  private each(fn: (x: number, y: number, i: number) => void) {
    const { x0, x1, y0, y1 } = this.g;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) fn(x, y, (y - y0) * this.w + (x - x0));
  }

  private request() {
    if (!this.raf) this.raf = requestAnimationFrame(() => this.draw());
  }

  private draw() {
    this.raf = 0;
    const { ctx, g } = this;
    const now = performance.now();
    const dt = this.last ? now - this.last : 16;
    this.last = now;
    const { cell } = g;
    const rx = g.ox + g.x0 * cell;
    const ry = g.oy + g.y0 * cell;
    const rw = this.w * cell;
    const rh = (g.y1 - g.y0) * cell;
    const surface = this.surface;
    // The surface reacts to the cursor, but not under the panel.
    const growing = surface
      ? surface.step(
          dt,
          this.cursor && { x: this.cursor.x - rx, y: this.cursor.y - ry },
          (i) => this.faces[i] === 1 || this.flips.has(i),
        )
      : false;

    this.peek += (this.peekTarget - this.peek) * 0.18;
    if (Math.abs(this.peekTarget - this.peek) < 0.005) this.peek = this.peekTarget;

    ctx.clearRect(0, 0, innerWidth, innerHeight);

    // Where each cell's slice of the cave comes from, matching the <video>'s object-fit: cover.
    const ready = this.video.readyState >= 2;
    const src: CanvasImageSource = ready ? this.video : this.poster;
    const vw = ready ? this.video.videoWidth : this.poster.naturalWidth;
    const vh = ready ? this.video.videoHeight : this.poster.naturalHeight;
    const scale = vw && vh ? Math.max(rw / vw, rh / vh) : 1;
    const sx0 = (vw - rw / scale) / 2;
    const sy0 = (vh - rh / scale) / 2;
    /** The front of card i at (px, py), squashed to width dw starting at dx. */
    const front = (i: number, px: number, py: number, dx: number, dw: number) => {
      if (surface) {
        surface.draw(ctx, i, px + cell / 2, py + cell / 2, dw / (cell - 1));
        return;
      }
      if (!vw) return;
      ctx.drawImage(src, sx0 + (px - rx) / scale, sy0 + (py - ry) / scale, (cell - 1) / scale, (cell - 1) / scale, dx, py, dw, cell - 1);
    };

    // Grid lines over the cave: faint everywhere, a little stronger near the cursor.
    const lines = (style: string | CanvasGradient) => {
      ctx.fillStyle = style;
      for (let x = g.x0 + 1; x < g.x1; x++) ctx.fillRect(g.ox + x * cell - 1, ry, 1, rh);
      for (let y = g.y0 + 1; y < g.y1; y++) ctx.fillRect(rx, g.oy + y * cell - 1, rw, 1);
    };
    if (!surface) lines('rgba(15, 13, 11, 0.32)');
    if (this.cursor && !this.reduced && !surface) {
      const { x, y } = this.cursor;
      const grad = ctx.createRadialGradient(x, y, 0, x, y, cell * 4);
      grad.addColorStop(0, 'rgba(15, 13, 11, 0.55)');
      grad.addColorStop(1, 'rgba(15, 13, 11, 0)');
      lines(grad);
    }

    let busy = this.peek !== this.peekTarget || growing;
    this.each((x, y, i) => {
      const px = g.ox + x * cell;
      const py = g.oy + y * cell;
      let f = this.flips.get(i);
      let u = f ? (now - f.start) / f.dur : 1;
      if (f && u >= 1) {
        this.faces[i] = f.to;
        if (f.next) {
          f = f.next;
          this.flips.set(i, f);
          u = (now - f.start) / f.dur;
        } else this.flips.delete(i);
      }
      if (!f || u >= 1) {
        if (this.faces[i]) {
          ctx.fillStyle = this.colors.surface;
          ctx.fillRect(px, py, cell, cell);
        } else if (this.peek > 0 && x >= g.x1 - PEEK_COLS) {
          busy = true;
          this.card(i, px, py, PEEK_ANGLE * this.peek, 0, front);
        } else if (surface) {
          surface.draw(ctx, i, px + cell / 2, py + cell / 2);
        }
        return;
      }
      busy = true;
      u = Math.max(0, u);
      if (f.fade) {
        ctx.fillStyle = this.colors.surface;
        ctx.globalAlpha = f.to ? u : 1 - u;
        ctx.fillRect(px, py, cell, cell);
        ctx.globalAlpha = 1;
        return;
      }
      if (u === 0) {
        // Waiting for the wave to arrive: show the face it starts from.
        if (f.from) {
          ctx.fillStyle = this.colors.surface;
          ctx.fillRect(px, py, cell, cell);
        } else if (surface) {
          surface.draw(ctx, i, px + cell / 2, py + cell / 2);
        }
        return;
      }
      const angle = easeInOut(u) * Math.PI;
      this.card(i, px, py, angle, angle < Math.PI / 2 ? f.from : f.to, front);
    });

    if (busy) this.request();
    else this.last = 0;
  }

  /** One card turned `angle` radians about its vertical axis, showing `face`. */
  private card(
    i: number,
    px: number,
    py: number,
    angle: number,
    face: Face,
    front: (i: number, px: number, py: number, dx: number, dw: number) => void,
  ) {
    const { ctx } = this;
    const cell = this.g.cell;
    const w = Math.max(0.5, (cell - 1) * Math.abs(Math.cos(angle)));
    const dx = px + (cell - 1 - w) / 2;
    ctx.fillStyle = this.colors.bg;
    ctx.fillRect(px, py, cell, cell);
    if (face) {
      ctx.fillStyle = this.colors.surface;
      ctx.fillRect(dx, py, w, cell - 1);
    } else {
      front(i, px, py, dx, w);
    }
    // Shade as it turns away from the viewer.
    ctx.fillStyle = `rgba(0, 0, 0, ${Math.sin(angle) * 0.5})`;
    ctx.fillRect(dx, py, w, cell - 1);
  }
}
