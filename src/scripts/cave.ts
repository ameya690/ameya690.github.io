// Runs once per visit; the ClientRouter keeps it alive across panel swaps.
import { navigate } from 'astro:transitions/client';

const LOADER_MIN_MS = 800;
const LOADER_MAX_MS = 1500;
/** Matches the `.zoom-deep` transform transition in global.css. */
const ZOOM_MS = 450;

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const motionOK = () => matchMedia('(prefers-reduced-motion: no-preference)').matches;
const wideScreen = () => matchMedia('(min-width: 768px)').matches;
const finePointer = () => matchMedia('(hover: hover) and (pointer: fine)').matches;

/**
 * Desktop with motion allowed gets the looping video (sources from `data-webm` / `data-mp4`);
 * everyone else keeps the still underneath.
 */
function startVideo(video: HTMLVideoElement | null): Promise<void> {
  if (!video || video.dataset.started || !motionOK() || !wideScreen()) return Promise.resolve();
  video.dataset.started = '1';
  for (const [src, type] of [
    [video.dataset.webm, 'video/webm'],
    [video.dataset.mp4, 'video/mp4'],
  ]) {
    if (!src || !type) continue;
    const source = document.createElement('source');
    source.src = src;
    source.type = type;
    video.append(source);
  }
  const ready = new Promise<void>((resolve) => {
    video.addEventListener('canplay', () => resolve(), { once: true });
    video.addEventListener('error', () => resolve(), { once: true });
  });
  video.addEventListener('playing', () => video.classList.add('is-playing'), { once: true });
  video.load();
  video.play().catch(() => {});
  return ready;
}

async function runLoader(sceneReady: Promise<void>) {
  const loader = document.getElementById('loader');
  if (!loader) return;
  if (document.documentElement.classList.contains('no-loader')) {
    loader.remove();
    return;
  }
  try {
    sessionStorage.setItem('cave:visited', '1');
  } catch {}

  const deadline = wait(LOADER_MAX_MS);
  const label = loader.querySelector<HTMLElement>('.loader-label');
  let glyphs: { destroy(): void } | undefined;
  if (label) {
    import('asciify-engine/kit')
      .then(({ buttonLoading }) => {
        const handle = buttonLoading(label, { lazy: false, ink: 'var(--ochre-deep)' });
        handle.start('Loading...');
        glyphs = handle;
      })
      .catch(() => {}); // Plain "Loading..." text stays as the fallback.
  }

  await Promise.race([Promise.all([sceneReady, wait(LOADER_MIN_MS)]), deadline]);

  const done = () => {
    glyphs?.destroy();
    loader.remove();
  };
  loader.addEventListener('animationend', done, { once: true });
  setTimeout(done, 1200); // In case the animation never runs.
  loader.setAttribute('transition-style', 'out:wipe:right');
}

const entranceVideo = () => document.querySelector<HTMLVideoElement>('#scene .scene-video');
const interiorVideo = () => document.querySelector<HTMLVideoElement>('#interior .interior-video');

/** Torch light follows the pointer, outside and inside. */
function startTorch() {
  if (!finePointer()) return;
  const torch = document.getElementById('torch');
  if (!torch) return;
  let frame = 0;
  window.addEventListener(
    'pointermove',
    (e) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        torch.style.setProperty('--torch-x', `${e.clientX}px`);
        torch.style.setProperty('--torch-y', `${e.clientY}px`);
        torch.classList.add('torch-on');
      });
    },
    { passive: true },
  );
  document.documentElement.addEventListener('pointerleave', () => torch.classList.remove('torch-on'));
}

// Walking in: zoom deep into the cave mouth while the chamber loads, then the swap cuts to its interior.
document.addEventListener('astro:before-preparation', (e) => {
  if (e.from.pathname !== '/' || e.to.pathname === '/') return;
  const scene = document.getElementById('scene');
  const load = e.loader;
  e.loader = async () => {
    scene?.classList.add('zoom-deep');
    await Promise.all([load(), wait(motionOK() && wideScreen() ? ZOOM_MS : 0)]);
  };
});

// Panel swaps: wipe in from the left going deeper, from the right going back out.
let leavingFrom = '';
let wipe: 'in:wipe:right' | 'in:wipe:left' = 'in:wipe:right';

document.addEventListener('astro:before-swap', (e) => {
  e.newDocument.getElementById('loader')?.remove();
  leavingFrom = e.from.pathname;
  const goingOut = e.to.pathname === '/' || e.direction === 'back';
  wipe = goingOut ? 'in:wipe:left' : 'in:wipe:right';
});

document.addEventListener('astro:after-swap', () => {
  document.querySelector('.panel')?.setAttribute('transition-style', wipe);

  if (location.pathname === '/') {
    // Walking out: the cut lands on the entrance still zoomed in, then it pulls back.
    const scene = document.getElementById('scene');
    startVideo(entranceVideo());
    requestAnimationFrame(() => requestAnimationFrame(() => scene?.classList.remove('zoom-deep')));
    // Return focus to the icon of the chamber we just left.
    const chamber = '/' + (leavingFrom.split('/')[1] ?? '');
    document.querySelector<HTMLElement>(`.rail a[href="${chamber}"]`)?.focus({ preventScroll: true });
  } else {
    startVideo(interiorVideo());
    document.getElementById('panel-title')?.focus({ preventScroll: true });
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && location.pathname !== '/') navigate('/');
});

// Only load the video that's actually visible: the entrance outside, the chamber's own inside.
runLoader(location.pathname === '/' ? startVideo(entranceVideo()) : startVideo(interiorVideo()));
startTorch();
