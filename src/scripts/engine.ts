// Client-side navigation for the cave. Every page is a real static HTML file holding the column and its
// own panel; this script fetches the next page, lifts its panel out, and animates between the two:
// cards flipping on desktop, a sheet turning in on phones. URLs, Back and Esc behave like normal pages.
import { Field } from './field';
import { applyCssVars, geometry, panelLeft, type Geometry } from './grid';
import { Seasons } from './seasons';
import { getSound, type PanelMove, type SeasonsListener } from './sound';
import type { Surface } from './surface';
import { Embroidery, landscape, threadwave } from './thread';
import { TileBed } from './tiles';

interface PanelState {
  path: string;
  level: number;
  section: string;
  parent: string;
  title: string;
  html: string;
}

const root = document.documentElement;
const panel = document.getElementById('panel') as HTMLElement;
const inner = panel.querySelector('.panel-inner') as HTMLElement;
const video = document.getElementById('cave') as HTMLVideoElement;
const canvas = document.getElementById('field') as HTMLCanvasElement;

const desktopQuery = matchMedia('(min-width: 900px)');
const reducedQuery = matchMedia('(prefers-reduced-motion: reduce)');
const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true;
// The hero is either the cave video or a surface that reacts to the cursor (see site.hero).
const heroTiles = root.dataset.hero !== 'cave';
const makeSurface = (phone = false): Surface => {
  if (root.dataset.hero === 'tiles') return phone ? new TileBed(0, 70) : new TileBed();
  if (root.dataset.hero === 'seasons') {
    const s = phone ? new Seasons({ spacing: 21, density: 0.7, scale: 0.85 }) : new Seasons();
    s.listener = sound = getSound(reducedQuery.matches);
    return s;
  }
  return new Embroidery(root.dataset.hero === 'landscape' ? landscape : threadwave);
};

/** The Seasons soundscape, when that hero is showing. */
let sound: SeasonsListener | null = null;
let g: Geometry = geometry();
let field: Field | null = null;
let current = readPanel(document, location.pathname);
let token = 0;
const cache = new Map<string, Promise<PanelState | null>>([[current.path, Promise.resolve(current)]]);

// ---------- Setup ----------

function setupField() {
  if (desktopQuery.matches && !field) {
    const surface = heroTiles ? makeSurface() : null;
    field = new Field(canvas, video, reducedQuery.matches, surface);
    if (surface) document.getElementById('hint')!.textContent = surface.hint;
    root.classList.add('engine');
  }
  if (field) {
    g = geometry();
    applyCssVars(g);
    field.resize(g);
    field.set(panelLeft(g, current.level));
  }
}
setupField();

// The cave plays unless the visitor asked for less motion or less data; then the poster stays.
if (!heroTiles && !reducedQuery.matches && !saveData) {
  video.preload = 'auto';
  video.play().catch(() => {
    /* Autoplay refused: the poster frame stays up. */
  });
}

// Phones: the surface gets its own small bed in the 16:9 box. No hover there, so it lays itself in with a
// diagonal wave on load; after a double-tap clears it, taps lay it in again.
const bedCanvas = document.getElementById('bed') as HTMLCanvasElement;
let mobileBed: { resize(): void } | null = null;
function setupMobileBed() {
  if (!heroTiles || desktopQuery.matches || mobileBed) {
    mobileBed?.resize();
    return;
  }
  const bed = makeSurface(true);
  const ctx = bedCanvas.getContext('2d')!;
  const CELL = 36;
  let cols = 0, rows = 0, ox = 0, oy = 0, raf = 0, last = 0;
  const draw = (now: number) => {
    raf = 0;
    const busy = bed.step(last ? now - last : 16, null);
    last = busy ? now : 0;
    ctx.clearRect(0, 0, bedCanvas.clientWidth, bedCanvas.clientHeight);
    for (let i = 0; i < bed.length; i++) bed.draw(ctx, i, ox + ((i % cols) + 0.5) * CELL, oy + (Math.floor(i / cols) + 0.5) * CELL);
    if (busy) raf = requestAnimationFrame(draw);
  };
  const request = () => (raf ||= requestAnimationFrame(draw));
  mobileBed = {
    resize() {
      const w = bedCanvas.clientWidth, h = bedCanvas.clientHeight;
      if (!w || !h) return;
      const dpr = Math.min(devicePixelRatio || 1, 2);
      bedCanvas.width = Math.round(w * dpr);
      bedCanvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cols = Math.floor(w / CELL);
      rows = Math.floor(h / CELL);
      ox = (w - cols * CELL) / 2;
      oy = (h - rows * CELL) / 2;
      bed.resize(cols, rows, CELL);
      request();
    },
  };
  mobileBed.resize();
  if (reducedQuery.matches) bed.reveal(0);
  else bed.reveal(40);
  // Revealing pins tiles on timers; keep drawing until the wave has passed.
  const until = performance.now() + (cols + rows) * 40 + 2000;
  const keep = () => (request(), performance.now() < until && setTimeout(keep, 200));
  keep();
  bedCanvas.addEventListener('pointerdown', (e) => {
    const r = bedCanvas.getBoundingClientRect();
    bed.pin(e.clientX - r.left - ox, e.clientY - r.top - oy);
    request();
  });
  bedCanvas.addEventListener('dblclick', () => (bed.clear(), request()));
}
setupMobileBed();

let resizeTimer = 0;
addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = window.setTimeout(() => {
    if (!desktopQuery.matches) return setupMobileBed();
    setupField();
  }, 120);
});

// The address is assembled here so it never appears whole in the HTML.
const email = document.querySelector<HTMLAnchorElement>('a.email[data-u]');
if (email) {
  const rev = (s = '') => [...s].reverse().join('');
  email.href = `mailto:${rev(email.dataset.u)}@${rev(email.dataset.d)}`;
}

// ---------- Pages ----------

function readPanel(doc: Document, path: string): PanelState {
  const p = doc.getElementById('panel') as HTMLElement;
  return {
    path,
    level: Number(p.dataset.level ?? 0),
    section: p.dataset.section ?? '',
    parent: p.dataset.parent ?? '/',
    title: doc.title,
    html: (p.querySelector('.panel-inner') as HTMLElement).innerHTML,
  };
}

function load(path: string) {
  let entry = cache.get(path);
  if (!entry) {
    entry = fetch(path)
      .then((r) => (r.ok ? r.text() : Promise.reject(r.status)))
      .then((text) => readPanel(new DOMParser().parseFromString(text, 'text/html'), path))
      .catch(() => {
        cache.delete(path);
        return null;
      });
    cache.set(path, entry);
  }
  return entry;
}

const normalize = (path: string) => (path.length > 1 ? path.replace(/\/$/, '') : path);

// ---------- Transitions ----------

const fade = (el: HTMLElement, to: number, duration: number, delay = 0) =>
  el.animate([{ opacity: to ? 0 : 1 }, { opacity: to }], { duration, delay, easing: 'ease', fill: 'both' }).finished;

function markSection(section: string) {
  for (const a of document.querySelectorAll<HTMLAnchorElement>('#column nav a')) {
    if (a.dataset.section === section) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
}

function applyPanel(next: PanelState) {
  panel.dataset.level = String(next.level);
  panel.dataset.section = next.section;
  panel.dataset.parent = next.parent;
  inner.innerHTML = next.html;
  inner.scrollTop = 0;
}

async function navigate(path: string, push = true) {
  path = normalize(path);
  if (path === current.path) return;
  const mine = ++token;
  const next = await load(path);
  if (mine !== token) return;
  if (!next) {
    location.href = path; // Couldn't fetch it: fall back to a normal page load.
    return;
  }
  const prev = current;
  current = next;
  if (push) history.pushState(null, '', path);
  document.title = next.title;
  markSection(next.section);

  if (field && desktopQuery.matches) await desktopTransition(prev, next, mine);
  else await mobileTransition(prev, next, mine);
  if (mine !== token) return;

  if (next.level > 0) panel.querySelector<HTMLElement>('#panel-title')?.focus({ preventScroll: true });
  else document.querySelector<HTMLElement>(`#column nav a[data-section="${prev.section}"]`)?.focus({ preventScroll: true });
}

async function desktopTransition(prev: PanelState, next: PanelState, mine: number) {
  // Cards behind content that's changing flip over too: a new section, or a sibling page at the same depth.
  // Going deeper or back up within a section only flips the cells that join or leave.
  const swap =
    prev.level > 0 && next.level > 0 && (prev.section !== next.section || prev.level === next.level);
  const duration = field!.transition(panelLeft(g, next.level), swap);
  if (sound) {
    // The wave runs right to left as a panel opens or grows, left to right as it shrinks or closes.
    const lp = panelLeft(g, prev.level), ln = panelLeft(g, next.level);
    const kind: PanelMove = next.level === 0 ? 'close' : prev.level === 0 ? 'open' : swap ? 'swap' : next.level > prev.level ? 'deeper' : 'up';
    const pan = (cellX: number) => (((g.ox + cellX * g.cell) / innerWidth) * 2 - 1) * 0.8;
    const lead = field!.lead;
    if (kind === 'swap' && lead) {
      // The old panel rolls back (left → right), then the new one opens (right → left).
      sound.transition('close', lead, g.x1 - lp, pan(lp), pan(g.x1), reducedQuery.matches);
      sound.transition('open', duration - lead, g.x1 - ln, pan(g.x1), pan(ln), reducedQuery.matches, lead);
    } else {
      const [a, b] = kind === 'swap' ? [g.x1, Math.min(lp, ln)] : [lp, ln];
      sound.transition(kind, duration, swap ? g.x1 - Math.min(lp, ln) : Math.abs(lp - ln), pan(a), pan(b), reducedQuery.matches);
    }
  }
  inner.getAnimations().forEach((a) => a.cancel());

  if (prev.level > 0) await fade(inner, 0, 140);
  if (mine !== token) return;

  if (next.level === 0) {
    // Closing: keep the panel's footprint until the last card has turned back.
    inner.innerHTML = '';
    await wait(Math.max(0, duration - 140));
    if (mine !== token) return;
    applyPanel(next);
    root.dataset.level = '0';
    return;
  }

  root.dataset.level = String(next.level);
  applyPanel(next);
  // Text arrives just behind the wave (for a swap, the opening wave after the roll back).
  const lead = field!.lead;
  await fade(inner, 1, 320, Math.max(0, lead + (duration - lead) * 0.7 - (prev.level > 0 ? 140 : 0)));
}

async function mobileTransition(prev: PanelState, next: PanelState, mine: number) {
  const reduced = reducedQuery.matches;
  const turn = (from: string, to: string) =>
    panel.animate(
      [
        { transform: from, opacity: reduced ? 0 : 1 },
        { transform: to, opacity: 1 },
      ],
      { duration: reduced ? 200 : 420, easing: 'cubic-bezier(.3,.7,.2,1)', fill: 'both' },
    ).finished;
  const flat = 'perspective(1400px) rotateY(0deg)';
  const away = reduced ? flat : 'perspective(1400px) rotateY(-90deg)';

  sound?.transition(
    next.level === 0 ? 'close' : prev.level === 0 ? 'open' : next.level > prev.level ? 'deeper' : prev.level > next.level ? 'up' : 'swap',
    reduced ? 200 : 420,
    prev.level === 0 || next.level === 0 ? 8 : 0,
    next.level === 0 ? -0.6 : 0.6,
    next.level === 0 ? 0.6 : -0.6,
    reduced,
  );
  if (next.level === 0) {
    panel.getAnimations().forEach((a) => a.cancel());
    await panel
      .animate([{ transform: flat, opacity: 1 }, { transform: away, opacity: reduced ? 0 : 1 }], {
        duration: reduced ? 200 : 360,
        easing: 'cubic-bezier(.6,0,.8,.4)',
        fill: 'both',
      })
      .finished;
    if (mine !== token) return;
    applyPanel(next);
    root.dataset.level = '0';
    panel.getAnimations().forEach((a) => a.cancel());
    return;
  }

  if (prev.level === 0) {
    applyPanel(next);
    root.dataset.level = String(next.level);
    await turn(away, flat);
    return;
  }

  await fade(inner, 0, 120);
  if (mine !== token) return;
  applyPanel(next);
  root.dataset.level = String(next.level);
  await fade(inner, 1, 200);
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ---------- Input ----------

function internalPath(a: HTMLAnchorElement, e?: MouseEvent): string | null {
  if (e && (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)) return null;
  if (a.target || a.hasAttribute('download') || a.origin !== location.origin) return null;
  if (a.href.startsWith('mailto:')) return null;
  if (/\.[a-z0-9]+$/i.test(a.pathname)) return null; // files such as /resume.pdf
  return normalize(a.pathname);
}

document.addEventListener('click', (e) => {
  const a = (e.target as Element).closest?.('a');
  if (!a) return;
  let path = internalPath(a, e);
  if (path === null) return;
  e.preventDefault();
  // The open section's own link closes it, like a toggle.
  if (a.closest('#column nav') && current.level === 2 && a.dataset.section === current.section) path = '/';
  navigate(path);
});

addEventListener('popstate', () => navigate(location.pathname, false));

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && current.level > 0) navigate(current.parent);
});

// Prefetch on hover, and the peek: while nothing is open, hovering a link turns the right edge slightly.
document.addEventListener('pointerover', (e) => {
  const a = (e.target as Element).closest?.('a');
  if (!a) return;
  const path = internalPath(a);
  if (path) load(path);
  if (!heroTiles && current.level === 0 && a.matches('#column nav a, #welcome')) field?.setPeek(true);
});
document.addEventListener('pointerout', (e) => {
  const a = (e.target as Element).closest?.('a');
  if (a && !a.contains(e.relatedTarget as Node)) field?.setPeek(false);
});
document.addEventListener('click', () => field?.setPeek(false), true);

/** Whether a viewport point is over the visible part of the hero (not the column, frame or panel). */
function inHero(x: number, y: number) {
  const { cell, ox, oy, x0, y0, y1 } = g;
  const right = ox + panelLeft(g, current.level) * cell;
  return x >= ox + x0 * cell && x < right && y >= oy + y0 * cell && y < oy + y1 * cell;
}

document.addEventListener('pointermove', (e) => {
  if (!field || e.pointerType !== 'mouse') return;
  field.setCursor(inHero(e.clientX, e.clientY) ? e.clientX : null, e.clientY);
  if (field.touched) root.classList.add('touched');
});

// Surfaces: click (tiles: keep the ones near the cursor), double-click (start over).
if (heroTiles) {
  const onBed = (e: MouseEvent) =>
    field && desktopQuery.matches && !(e.target as Element).closest('a, button, #column, #panel, #welcome') && inHero(e.clientX, e.clientY);
  document.addEventListener('click', (e) => onBed(e) && field!.pin(e.clientX, e.clientY));
  document.addEventListener('dblclick', (e) => onBed(e) && field!.clearPins());
}
document.addEventListener('pointerleave', () => field?.setCursor(null));
