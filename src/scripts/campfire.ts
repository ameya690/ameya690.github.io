// Campfire chamber: a random ember of text and a procedurally generated crackle (no audio files).

const VOLUME = 0.3;
const MUTE_KEY = 'cave:fire-muted';

let ctx: AudioContext | undefined;
let master: GainNode | undefined;
let crackleTimer = 0;

const isMuted = () => {
  try {
    return sessionStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
};

function noiseBuffer(audio: AudioContext, seconds: number) {
  const buffer = audio.createBuffer(1, audio.sampleRate * seconds, audio.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < data.length; i++) {
    // Brown-ish noise for the low roar of the fire.
    last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
    data[i] = last * 3.5;
  }
  return buffer;
}

function scheduleCrackles(audio: AudioContext, out: AudioNode) {
  const pop = () => {
    const len = 0.004 + Math.random() * 0.02;
    const buf = audio.createBuffer(1, Math.ceil(audio.sampleRate * len), audio.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2;
    const src = audio.createBufferSource();
    const filter = audio.createBiquadFilter();
    const gain = audio.createGain();
    src.buffer = buf;
    filter.type = 'highpass';
    filter.frequency.value = 1200 + Math.random() * 3000;
    gain.gain.value = 0.2 + Math.random() * 0.8;
    src.connect(filter).connect(gain).connect(out);
    src.start();
    // Pops arrive in little clusters, then pause.
    const next = Math.random() < 0.3 ? 20 + Math.random() * 60 : 120 + Math.random() * 600;
    crackleTimer = window.setTimeout(pop, next);
  };
  pop();
}

function startSound() {
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);

    const roar = ctx.createBufferSource();
    const lowpass = ctx.createBiquadFilter();
    const roarGain = ctx.createGain();
    roar.buffer = noiseBuffer(ctx, 4);
    roar.loop = true;
    lowpass.type = 'lowpass';
    lowpass.frequency.value = 500;
    roarGain.gain.value = 0.5;
    roar.connect(lowpass).connect(roarGain).connect(master);
    roar.start();
  }
  ctx.resume();
  window.clearTimeout(crackleTimer);
  scheduleCrackles(ctx, master!);
  master!.gain.cancelScheduledValues(ctx.currentTime);
  master!.gain.linearRampToValueAtTime(VOLUME, ctx.currentTime + 0.8);
}

function stopSound(fadeSeconds = 0.6) {
  if (!ctx || !master) return;
  window.clearTimeout(crackleTimer);
  master.gain.cancelScheduledValues(ctx.currentTime);
  master.gain.setValueAtTime(master.gain.value, ctx.currentTime);
  master.gain.linearRampToValueAtTime(0, ctx.currentTime + fadeSeconds);
}

export function mountCampfire() {
  const root = document.getElementById('campfire');
  if (!root) return;

  const embers: { text: string; by?: string }[] = JSON.parse(root.dataset.embers ?? '[]');
  const quote = root.querySelector('.ember p')!;
  const footer = root.querySelector('.ember footer');
  let index = -1;
  const showEmber = () => {
    if (embers.length === 0) return;
    let next = Math.floor(Math.random() * embers.length);
    if (embers.length > 1 && next === index) next = (next + 1) % embers.length;
    index = next;
    quote.textContent = embers[index].text;
    if (footer) footer.textContent = embers[index].by ? `— ${embers[index].by}` : '';
  };
  showEmber();
  root.querySelector('.another')?.addEventListener('click', showEmber);

  const toggle = root.querySelector<HTMLButtonElement>('.sound')!;
  const render = (on: boolean) => {
    toggle.setAttribute('aria-pressed', String(on));
    toggle.textContent = on ? 'Sound on' : 'Sound off';
  };
  const setMuted = (muted: boolean) => {
    try {
      sessionStorage.setItem(MUTE_KEY, muted ? '1' : '0');
    } catch {}
  };

  toggle.addEventListener('click', () => {
    const on = toggle.getAttribute('aria-pressed') !== 'true';
    setMuted(!on);
    render(on);
    on ? startSound() : stopSound();
  });

  // Sound is on by default. A click on the Campfire icon unlocks audio; on a direct visit the browser
  // may block it until the first interaction, so start then.
  if (isMuted()) {
    render(false);
  } else {
    render(true);
    startSound();
    if (ctx?.state === 'suspended') {
      const unlock = () => {
        if (document.getElementById('campfire') && !isMuted()) startSound();
      };
      window.addEventListener('pointerdown', unlock, { once: true });
      window.addEventListener('keydown', unlock, { once: true });
    }
  }

  document.addEventListener('astro:before-swap', () => stopSound(), { once: true });
}
