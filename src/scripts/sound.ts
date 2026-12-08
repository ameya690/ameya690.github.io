// Sound for the Seasons hero, synthesised with Web Audio (no audio files). Off until the visitor turns it
// on: browsers only allow sound after a click or key press, and a portfolio shouldn't surprise anyone.
//
// Three layers:
// - A bed per season, crossfaded by the cursor's position across the hero (by the grove's mix of seasons
//   when the cursor is elsewhere): spring music box, summer drone and crickets, autumn pad, winter wind
//   and glass bells.
// - A note each time a tree finishes growing, from that season's scale, pitched by the tree's height.
// - Particle sounds from the kept grove: firefly pings in summer, snow chimes in winter.
// All in C major / A minor, so the layers never clash. Quiet while a panel is open; paused in hidden tabs.

export interface SeasonsListener {
  /** The cursor's season (0 spring … 3 winter), or null when the cursor isn't over the hero. */
  season(s: number | null): void;
  /** How much of the hero each season covers, 0..1 each. */
  grove(mix: number[]): void;
  /** A tree finished growing: height 0..1, x across the hero 0..1, its season. */
  grown(height: number, x: number, s: number): void;
  /**
   * A panel transition: the flip wave crosses `cols` columns in `ms`, from pan position `from` to `to`
   * (-1 left … 1 right). `reduced`: a crossfade, not a wave.
   */
  transition(kind: PanelMove, ms: number, cols: number, from: number, to: number, reduced?: boolean): void;
}
export type PanelMove = 'open' | 'close' | 'deeper' | 'up' | 'swap';

const KEY = 'sound';
const LEVEL = 0.55;
const midi = (n: number) => 440 * 2 ** ((n - 69) / 12);
// Scales for tree notes and the bed's events, as MIDI note numbers.
const SCALES = [
  [72, 74, 76, 79, 81, 84, 86, 88], // spring: C major pentatonic, high (music box)
  [65, 67, 69, 72, 74, 77, 79], // summer: F pentatonic, middle
  [57, 60, 62, 64, 67, 69, 72], // autumn: A minor pentatonic, low
  [76, 83, 88, 90, 95], // winter: E, B, F#: open fifths up high (bells)
];
const w = (s: number, k: number) => Math.max(0, 1 - Math.abs(s - k));
const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];

interface ToneOpts {
  type?: OscillatorType;
  at?: number;
  attack?: number;
  decay?: number;
  gain?: number;
  send?: number;
  /** Extra partials as [frequency ratio, relative gain]. */
  partials?: [number, number][];
}

class Soundscape implements SeasonsListener {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private duck!: GainNode;
  private dry!: GainNode;
  private wet!: GainNode;
  /** Panel sounds skip the duck (it would swallow them as the panel opens). */
  private uiDry!: GainNode;
  private uiWet!: GainNode;
  private bus: 'bed' | 'ui' = 'bed';
  /** Continuous bed layers, by season. */
  private beds: (GainNode | null)[] = [];
  private noise: AudioBuffer | null = null;
  private on = false;
  private cursorSeason: number | null = null;
  private mix = [0, 0, 0, 0];
  private weights = [0, 0, 0, 0];
  private lastNote = 0;
  private timer = 0;

  constructor(private button: HTMLButtonElement, private reduced: boolean) {
    button.hidden = false;
    button.addEventListener('click', (e) => {
      e.stopPropagation();
      this.set(!this.on);
    });
    // Toggling twice quickly mustn't count as a double-click on the grove (which clears it).
    button.addEventListener('dblclick', (e) => e.stopPropagation());
    // Turned on last visit: start again at the first click or key press (a gesture is required).
    let saved = false;
    try {
      saved = localStorage.getItem(KEY) === 'on';
    } catch {}
    if (saved) {
      const start = (e: Event) => {
        if (e.target === button) return;
        removeEventListener('pointerdown', start, true);
        removeEventListener('keydown', start, true);
        if (!this.on) this.set(true);
      };
      addEventListener('pointerdown', start, true);
      addEventListener('keydown', start, true);
    }
    this.label();
  }

  private label() {
    this.button.setAttribute('aria-pressed', String(this.on));
    this.button.textContent = this.on ? '♪ Sound on' : '♪ Sound off';
  }

  private set(on: boolean) {
    this.on = on;
    try {
      localStorage.setItem(KEY, on ? 'on' : 'off');
    } catch {}
    this.label();
    if (on && !this.ctx) this.build();
    const ctx = this.ctx!;
    if (on) ctx.resume();
    const t = ctx.currentTime;
    this.master.gain.cancelScheduledValues(t);
    this.master.gain.setValueAtTime(this.master.gain.value, t);
    this.master.gain.linearRampToValueAtTime(on ? LEVEL : 0, t + (on ? 2 : 0.6));
    if (on && !this.timer) this.timer = window.setInterval(() => this.update(), 120);
    if (!on) {
      clearInterval(this.timer);
      this.timer = 0;
      setTimeout(() => !this.on && ctx.suspend(), 700);
    }
  }

  // ---------- Graph ----------

  private build() {
    const ctx = (this.ctx = new AudioContext());
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.connect(ctx.destination);
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    this.master.connect(comp);
    this.duck = ctx.createGain();
    this.duck.connect(this.master);
    this.dry = ctx.createGain();
    this.dry.connect(this.duck);
    const verb = ctx.createConvolver();
    verb.buffer = this.impulse(3.2);
    this.wet = ctx.createGain();
    this.wet.gain.value = 0.6;
    this.wet.connect(verb);
    verb.connect(this.duck);
    this.uiDry = ctx.createGain();
    this.uiDry.connect(this.master);
    const uiVerb = ctx.createConvolver();
    uiVerb.buffer = verb.buffer;
    this.uiWet = ctx.createGain();
    this.uiWet.gain.value = 0.6;
    this.uiWet.connect(uiVerb);
    uiVerb.connect(this.master);

    const noise = (this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate));
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const noiseSrc = () => {
      const s = ctx.createBufferSource();
      s.buffer = noise;
      s.loop = true;
      s.start();
      return s;
    };
    const lfo = (rate: number, depth: number, target: AudioParam) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = rate;
      g.gain.value = depth;
      o.connect(g).connect(target);
      o.start();
    };
    const bed = (send: number) => {
      const g = ctx.createGain();
      g.gain.value = 0;
      g.connect(this.dry);
      const s = ctx.createGain();
      s.gain.value = send;
      g.connect(s).connect(this.wet);
      return g;
    };

    // Spring: a faint high breeze under the music box.
    const spring = bed(0.3);
    const air = ctx.createBiquadFilter();
    air.type = 'highpass';
    air.frequency.value = 4000;
    const airG = ctx.createGain();
    airG.gain.value = 0.12;
    noiseSrc().connect(air).connect(airG).connect(spring);

    // Summer: a warm drone, F and C, two detuned saws through a low filter.
    const summer = bed(0.2);
    const warm = ctx.createBiquadFilter();
    warm.type = 'lowpass';
    warm.frequency.value = 420;
    warm.connect(summer);
    for (const [n, d] of [[41, -5], [48, 5], [53, 0]] as const) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = midi(n);
      o.detune.value = d;
      const g = ctx.createGain();
      g.gain.value = 0.22;
      o.connect(g).connect(warm);
      o.start();
    }
    lfo(0.07, 120, warm.frequency);

    // Autumn: an A minor pad of triangles, the filter breathing slowly.
    const autumn = bed(0.6);
    const breath = ctx.createBiquadFilter();
    breath.type = 'lowpass';
    breath.frequency.value = 700;
    breath.Q.value = 2;
    breath.connect(autumn);
    for (const n of [45, 48, 52, 57]) {
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.value = midi(n);
      const g = ctx.createGain();
      g.gain.value = 0.2;
      o.connect(g).connect(breath);
      o.start();
    }
    lfo(0.11, 350, breath.frequency);

    // Winter: wind, band-passed noise whose pitch drifts.
    const winter = bed(0.5);
    const wind = ctx.createBiquadFilter();
    wind.type = 'bandpass';
    wind.frequency.value = 500;
    wind.Q.value = 0.8;
    const windG = ctx.createGain();
    windG.gain.value = 0.5;
    noiseSrc().connect(wind).connect(windG).connect(winter);
    lfo(0.09, 260, wind.frequency);
    lfo(0.05, 0.25, windG.gain);

    this.beds = [spring, summer, autumn, winter];

    // Quieter while a panel is open.
    const level = () => {
      const open = document.documentElement.dataset.level !== '0';
      this.duck.gain.setTargetAtTime(open ? 0.3 : 1, ctx.currentTime, 0.4);
    };
    new MutationObserver(level).observe(document.documentElement, { attributes: true, attributeFilter: ['data-level'] });
    level();
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) ctx.suspend();
      else if (this.on) ctx.resume();
    });
  }

  /** A stereo noise burst with an exponential tail, for the reverb. */
  private impulse(seconds: number) {
    const ctx = this.ctx!;
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3;
    }
    return buf;
  }

  /** One enveloped note (with optional partials), into the dry bus and the reverb. */
  private tone(freq: number, o: ToneOpts = {}) {
    const ctx = this.ctx!;
    const at = o.at ?? ctx.currentTime;
    const attack = o.attack ?? 0.005;
    const decay = o.decay ?? 1.2;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0, at);
    env.gain.linearRampToValueAtTime(o.gain ?? 0.1, at + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
    env.connect(this.bus === 'ui' ? this.uiDry : this.dry);
    const s = ctx.createGain();
    s.gain.value = o.send ?? 0.4;
    env.connect(s).connect(this.bus === 'ui' ? this.uiWet : this.wet);
    for (const [ratio, g] of [[1, 1], ...(o.partials ?? [])] as [number, number][]) {
      const osc = ctx.createOscillator();
      osc.type = o.type ?? 'sine';
      osc.frequency.value = freq * ratio;
      const pg = ctx.createGain();
      pg.gain.value = g;
      osc.connect(pg).connect(env);
      osc.start(at);
      osc.stop(at + attack + decay + 0.05);
    }
  }

  private musicBox(n: number, gain = 0.05, at?: number) {
    this.tone(midi(n), { at, type: 'sine', decay: 1.4, gain, send: 0.35, partials: [[2, 0.25], [3, 0.08]] });
  }
  private bell(n: number, gain = 0.04, at?: number) {
    // Inharmonic partials make it glassy.
    this.tone(midi(n), { at, decay: 4, gain, send: 0.9, partials: [[2.76, 0.35], [5.4, 0.15], [8.93, 0.06]] });
  }
  private pluck(n: number, gain = 0.06, at?: number) {
    this.tone(midi(n), { at, type: 'triangle', decay: 0.9, gain, send: 0.45, partials: [[2, 0.3]] });
  }
  /** A note in season k's voice. */
  private voice(k: number, n: number, gain: number, at?: number) {
    if (k === 0) this.musicBox(n, gain * 0.9, at);
    else if (k === 3) this.bell(n, gain * 0.6, at);
    else this.pluck(n, gain, at);
  }

  /** One card turning over: a short band of noise with a little body, placed in the stereo field. */
  private tick(at: number, pan: number, gain: number) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 1700 + Math.random() * 1600;
    band.Q.value = 1.1;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0, at);
    env.gain.linearRampToValueAtTime(gain, at + 0.002);
    env.gain.exponentialRampToValueAtTime(0.0001, at + 0.045);
    const p = ctx.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan));
    src.connect(band).connect(env).connect(p);
    p.connect(this.uiDry);
    const s = ctx.createGain();
    s.gain.value = 0.25;
    p.connect(s).connect(this.uiWet);
    src.start(at, Math.random() * 1.5, 0.06);
    // the card's body: a soft low flap
    this.tone(150 + Math.random() * 40, { at, attack: 0.003, decay: 0.05, gain: gain * 0.3, send: 0 });
  }

  transition(kind: PanelMove, ms: number, cols: number, from: number, to: number, reduced = false) {
    const ctx = this.ctx;
    if (!this.on || !ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime + 0.01;
    this.bus = 'ui';
    try {
      this.panelSounds(kind, ms, cols, from, to, reduced, now);
    } finally {
      this.bus = 'bed';
    }
  }

  private panelSounds(kind: PanelMove, ms: number, cols: number, from: number, to: number, reduced: boolean, now: number) {
    // The panel's voice is the season the visitor has been in most recently.
    const k = this.weights.indexOf(Math.max(...this.weights));
    const sc = SCALES[Math.max(0, k)];
    if (!reduced && cols > 0) {
      const n = Math.max(4, Math.min(24, cols));
      const span = (ms * 0.8) / 1000;
      for (let i = 0; i < n; i++) {
        const u = n === 1 ? 0 : i / (n - 1);
        this.tick(now + u * span + Math.random() * 0.012, from + (to - from) * u, kind === 'close' ? 0.035 : 0.05);
      }
    }
    // A short phrase as the panel settles: rising to open, falling to close, stepping down to go deeper.
    const at = now + (reduced ? 0 : (ms * 0.6) / 1000);
    const phrase: Record<PanelMove, number[]> = {
      open: [1, 3],
      deeper: [4, 2, 0],
      up: [0, 2],
      close: [3, 1],
      swap: [2],
    };
    phrase[kind].forEach((idx, i) => this.voice(Math.max(0, k), sc[Math.min(sc.length - 1, idx)], kind === 'close' ? 0.035 : 0.05, at + i * 0.11));
  }
  private cricket(gain = 0.012) {
    const t = this.ctx!.currentTime;
    const f = 4200 + Math.random() * 600;
    for (let i = 0; i < 3 + Math.floor(Math.random() * 3); i++)
      this.tone(f, { at: t + i * 0.055, attack: 0.004, decay: 0.03, gain, send: 0.15 });
  }

  // ---------- What the grove tells us ----------

  season(s: number | null) {
    this.cursorSeason = s;
  }
  grove(mix: number[]) {
    this.mix = mix;
  }
  grown(height: number, _x: number, s: number) {
    if (!this.on || !this.ctx || this.reduced) return;
    const now = this.ctx.currentTime;
    if (now - this.lastNote < 0.09) return; // a sweep is an arpeggio, not a cluster
    this.lastNote = now;
    const k = Math.min(3, Math.max(0, Math.round(s)));
    const scale = SCALES[k];
    const n = scale[Math.min(scale.length - 1, Math.floor(height * scale.length))];
    if (k === 0) this.musicBox(n, 0.045);
    else if (k === 1) this.pluck(n, 0.05);
    else if (k === 2) this.pluck(n, 0.06);
    else this.bell(n, 0.03);
  }

  /** Every 120ms: move the beds towards the target mix and maybe play an event. */
  private update() {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const total = this.mix.reduce((a, b) => a + b, 0);
    let target: number[];
    if (this.cursorSeason !== null) target = [0, 1, 2, 3].map((k) => w(this.cursorSeason!, k));
    else if (total > 0.01) target = this.mix.map((m) => (m / total) * Math.min(1, 0.4 + total));
    else target = [0, 0.35, 0, 0]; // nothing grown yet: just a quiet drone, so "on" is audible
    this.weights = this.weights.map((v, k) => v + (target[k] - v) * 0.15);
    const [wS, wSu, wA, wW] = this.weights;
    const levels = [0.25, 0.09, 0.07, 0.1];
    this.beds.forEach((g, k) => g?.gain.setTargetAtTime(this.weights[k] * levels[k], ctx.currentTime, 0.5));

    const r = Math.random;
    if (r() < 0.12 * wS) this.musicBox(pick(SCALES[0]), 0.035);
    if (r() < 0.06 * wSu) this.cricket();
    if (r() < 0.015 * wSu) this.tone(midi(pick([84, 88, 91])), { decay: 2, gain: 0.015, send: 0.8 });
    if (r() < 0.035 * wA) this.pluck(pick(SCALES[2]) - 12, 0.04);
    if (r() < 0.04 * wW) this.bell(pick(SCALES[3]), 0.025);
    // Particles: fireflies ping, snow chimes, more of them the more of the grove is in that season.
    if (r() < 0.25 * Math.min(1, this.mix[1] * 2)) this.tone(2600 + r() * 900, { decay: 0.25, gain: 0.008, send: 0.7 });
    if (r() < 0.2 * Math.min(1, this.mix[3] * 2)) this.tone(midi(pick([95, 100, 102])), { decay: 1.2, gain: 0.008, send: 0.9 });
  }
}

let instance: Soundscape | null = null;
/** The soundscape (one per page), wired to the #sound toggle. */
export function getSound(reduced: boolean): SeasonsListener | null {
  const button = document.getElementById('sound') as HTMLButtonElement | null;
  if (!button || typeof AudioContext === 'undefined') return null;
  return (instance ||= new Soundscape(button, reduced));
}
