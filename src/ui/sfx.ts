// 効果音は WebAudio で合成する（音声ファイルを持たない）。URL に ?mute を付けると鳴らさない。
import { settings } from './storage.ts';
import { isNativeApp } from '../native/platform.ts';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
const forceMute = typeof location !== 'undefined' && new URLSearchParams(location.search).has('mute');
let on = !forceMute && settings.sfx();

export const isOn = (): boolean => on;
export function setOn(v: boolean): void {
  on = v && !forceMute;
  settings.setSfx(v);
}

function audio(): AudioContext | null {
  if (!on) return null;
  try {
    if (!ctx) {
      ctx = new AudioContext();
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -16;
      comp.knee.value = 20;
      comp.ratio.value = 6;
      comp.attack.value = 0.003;
      comp.release.value = 0.15;
      master = ctx.createGain();
      master.gain.value = 0.85;
      master.connect(comp).connect(ctx.destination);
    }
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

const last: Record<string, number> = {};
const gate = (k: string, ms: number): boolean => {
  const n = performance.now();
  if (n - (last[k] ?? -1e9) < ms) return false;
  last[k] = n;
  return true;
};

function tone(freq: number, dur: number, type: OscillatorType, vol: number, at = 0, slideTo?: number, lp = 0): void {
  const c = audio();
  if (!c || !master) return;
  const t0 = c.currentTime + at;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  if (lp) {
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = lp;
    o.connect(f).connect(g);
  } else o.connect(g);
  g.connect(master);
  o.start(t0);
  o.stop(t0 + dur + 0.03);
}

const buzz = (ms: number | number[]): void => {
  try {
    navigator.vibrate?.(ms);
  } catch {
    /* 無視 */
  }
};

let noiseBuf: AudioBuffer | null = null;
/** 足音用の ノイズ 1 秒ぶん（使いまわす） */
function noise(c: AudioContext): AudioBuffer {
  if (!noiseBuf) {
    noiseBuf = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  return noiseBuf;
}
/** フィルターを かけた ノイズの 一撃（ぽふっ） */
function puff(dur: number, vol: number, at: number, type: BiquadFilterType, f0: number, f1: number, q = 1): void {
  const c = audio();
  if (!c || !master) return;
  const t0 = c.currentTime + at;
  const src = c.createBufferSource();
  src.buffer = noise(c);
  const f = c.createBiquadFilter();
  f.type = type;
  f.Q.value = q;
  f.frequency.setValueAtTime(f0, t0);
  f.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t0 + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(f).connect(g).connect(master);
  src.start(t0, Math.random() * 0.5);
  src.stop(t0 + dur + 0.03);
}
/** 子猫の 「みゃ」: 三角波が すこし 上へ すべって 消える（ねこを おいた 音） */
function mew(f: number, vol: number, at = 0, dur = 0.17): void {
  tone(f, dur, 'triangle', vol, at, f * 1.45, 3200);
  tone(f * 2.01, dur * 0.8, 'sine', vol * 0.22, at, f * 2.7, 4200);
}
/** 澄んだ 鈴の 音 */
function bell(f: number, vol: number, at = 0): void {
  tone(f, 0.5, 'sine', vol, at, 0, 5000);
  tone(f * 2.76, 0.22, 'sine', vol * 0.18, at, 0, 6000);
}
/** 猫の 「にゃ」: のこぎり波を 母音の 山（バンドパス）で なぞる */
function nya(at: number, vol = 0.05, base = 560): void {
  const c = audio();
  if (!c || !master) return;
  const t0 = c.currentTime + at;
  const o = c.createOscillator();
  o.type = 'sawtooth';
  o.frequency.setValueAtTime(base * 0.9, t0);
  o.frequency.linearRampToValueAtTime(base * 1.35, t0 + 0.12);
  o.frequency.linearRampToValueAtTime(base * 0.85, t0 + 0.4);
  const f = c.createBiquadFilter();
  f.type = 'bandpass';
  f.Q.value = 5;
  f.frequency.setValueAtTime(900, t0);
  f.frequency.linearRampToValueAtTime(2200, t0 + 0.14);
  f.frequency.linearRampToValueAtTime(1000, t0 + 0.4);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.04);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.42);
  o.connect(f).connect(g).connect(master);
  o.start(t0);
  o.stop(t0 + 0.45);
}

const PENTA = [0, 2, 4, 7, 9];
// ---- 録音（にゃんどくと同じ、ElevenLabs で作った音。読み込めるまでは下の合成音で代わりに鳴らす）----
type SampleName = 'cat' | 'cross' | 'conflict' | 'win';
const sampleUrls = import.meta.glob('../assets/sfx/*.wav', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const buffers = new Map<SampleName, AudioBuffer>();
const SAMPLE_GAIN: Record<SampleName, number> = { cat: 0.26, cross: 0.14, conflict: 0.18, win: 0.4 };
let loading = false;
function loadSamples(c: AudioContext): void {
  if (loading) return;
  loading = true;
  for (const [path, url] of Object.entries(sampleUrls)) {
    const m = /\/(\w+)\.wav$/.exec(path);
    if (!m) continue;
    fetch(url)
      .then((r) => r.arrayBuffer())
      .then((d) => c.decodeAudioData(d))
      .then((buf) => buffers.set(m[1] as SampleName, buf))
      .catch(() => {
        /* 読めなければ合成音のまま */
      });
  }
}
const semis = (n: number): number => Math.pow(2, n / 12);
/** 録音を鳴らす。rate は再生速度（音の高さ）。鳴らせたら true。 */
function sample(name: SampleName, rate = 1, gainScale = 1): boolean {
  const c = audio();
  if (!c || !master) return !on;
  loadSamples(c);
  const buf = buffers.get(name);
  if (!buf) return false;
  const src = c.createBufferSource();
  src.buffer = buf;
  src.playbackRate.value = rate;
  const g = c.createGain();
  g.gain.value = SAMPLE_GAIN[name] * gainScale;
  src.connect(g).connect(master);
  src.start();
  return true;
}

export const sfx = {
  /** ねこを おいた（みゃ。ふやすほど 音が 高く） */
  cat(k = 0): void {
    if (!gate('cat', 25)) return;
    const f = 330 * Math.pow(2, (PENTA[k % 5]! + 12 * Math.floor((k % 10) / 5)) / 12);
    mew(f, 0.075);
    puff(0.05, 0.035, 0, 'lowpass', 1200, 300, 0.7);
    buzz(6);
  },
  /** 消した（ちいさな 下がる 音） */
  erase(): void {
    if (!gate('erase', 30)) return;
    tone(620, 0.09, 'sine', 0.05, 0, 330, 2400);
    puff(0.05, 0.02, 0, 'bandpass', 1800, 900, 2);
  },
  /** × の しるし（肉球の ぽふっ） */
  mark(): void {
    if (!gate('mark', 30)) return;
    puff(0.07, 0.07, 0, 'lowpass', 1400, 300, 0.7);
    tone(190, 0.07, 'sine', 0.06, 0, 120, 700);
  },
  /** ルール違反が ふえた（やわらかい 低い 音。きつくない） */
  wrong(): void {
    if (!gate('wrong', 250)) return;
    tone(220, 0.12, 'triangle', 0.05, 0, 170, 900);
    tone(165, 0.16, 'triangle', 0.05, 0.1, 130, 800);
    buzz(14);
  },
  back(): void {
    if (!gate('back', 30)) return;
    tone(520, 0.08, 'sine', 0.045, 0, 300, 2000);
  },
  /** エリアの 数が そろった（きらっ） */
  room(): void {
    if (!gate('room', 120)) return;
    tone(1046.5, 0.18, 'sine', 0.05, 0, 0, 4200);
    tone(1568, 0.26, 'sine', 0.04, 0.07, 0, 4200);
    buzz(8);
  },
  hint(): void {
    tone(880, 0.12, 'sine', 0.08, 0, 0, 3000);
    tone(1318.5, 0.2, 'sine', 0.07, 0.1, 0, 3000);
    buzz(10);
  },
  /** ボタン・カードを おした（ちいさな ぽ） */
  tap(): void {
    if (!gate('tap', 40)) return;
    tone(440, 0.05, 'sine', 0.035, 0, 520, 2400);
  },
  /** できあがり（鈴の アルペジオ + 猫の にゃ） */
  clear(): void {
    [0, 2, 4, 7, 9, 12, 16].forEach((s, i) => bell(392 * Math.pow(2, s / 12), 0.06, 0.04 + i * 0.1));
    [12, 16, 19, 24].forEach((s, i) => tone(523.25 * Math.pow(2, s / 12), 0.7, 'triangle', 0.05, 0.8 + i * 0.07, 0, 3400));
    nya(1.0, 0.05, 600);
    buzz([30, 40, 60]);
  },
};

// 録音に差し替える（読み込めていないときだけ、上の合成音が鳴る）
const synth = { ...sfx };
const LADDER = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21];
sfx.cat = (k = 0): void => {
  if (!gate('cat', 25)) return;
  if (sample('cat', semis(LADDER[k % 10]! - 2))) buzz(6);
  else synth.cat(k);
};
sfx.erase = (): void => {
  if (!gate('erase', 30)) return;
  if (!sample('cross', semis(-3), 0.8)) synth.erase();
};
sfx.mark = (): void => {
  if (!gate('mark', 30)) return;
  if (!sample('cross', 1)) synth.mark();
};
sfx.wrong = (): void => {
  if (!gate('wrong', 250)) return;
  if (sample('conflict')) buzz(14);
  else synth.wrong();
};
sfx.back = (): void => {
  if (!gate('back', 30)) return;
  if (!sample('cross', semis(-5), 0.9)) synth.back();
};
sfx.room = (): void => {
  if (!gate('room', 120)) return;
  if (sample('cat', semis(12), 0.8)) buzz(8);
  else synth.room();
};
sfx.tap = (): void => {
  if (!gate('tap', 40)) return;
  if (!sample('cross', semis(2), 0.7)) synth.tap();
};
sfx.clear = (): void => {
  if (sample('win')) buzz([30, 40, 60]);
  else synth.clear();
};

// ---- BGM ----
// にゃんどくと同じ曲（Suno 有料プラン製「Lilting Garden Path」、ループ加工済み、src/assets/bgm/main.mp3）を <audio> でループする。
// 効果音の入切（mizutamari:sfx）とは別に、BGM の入切（mizutamari:bgm）を持つ。?mute のときは鳴らさない。
const BGM_GAIN = 0.1; // 効果音の下で、考えるのを邪魔しない小ささ（約 −20dB）
const bgmUrl = Object.values(import.meta.glob('../assets/bgm/main.mp3', { eager: true, query: '?url', import: 'default' }) as Record<string, string>)[0];
let bgmOn = !forceMute && settings.bgm();
let bgmEl: HTMLAudioElement | null = null;
let bgmCtx: AudioContext | null = null;
let bgmBus: GainNode | null = null;
let bgmNode: MediaElementAudioSourceNode | null = null;
let retryArmed = false;

export const isBgmOn = (): boolean => bgmOn;

function bgmElement(): HTMLAudioElement | null {
  if (!bgmUrl || typeof Audio === 'undefined') return null;
  if (!bgmEl) {
    bgmEl = new Audio(bgmUrl);
    bgmEl.preload = 'auto';
    bgmEl.loop = true;
  }
  return bgmEl;
}

function startBgm(): void {
  if (!bgmOn) return;
  const el = bgmElement();
  if (!el) return;
  try {
    if (!bgmCtx) {
      bgmCtx = new AudioContext();
      bgmBus = bgmCtx.createGain();
      bgmBus.connect(bgmCtx.destination);
    }
    if (bgmCtx.state === 'suspended') void bgmCtx.resume();
    if (!bgmNode) {
      bgmNode = bgmCtx.createMediaElementSource(el);
      bgmNode.connect(bgmBus!);
    }
    // すでに鳴っていれば何もしない（二重に始めない・音量の谷を作らない）
    if (!el.paused && bgmCtx.state === 'running') return;
    const g = bgmBus!.gain;
    g.cancelScheduledValues(bgmCtx.currentTime);
    g.setValueAtTime(0.0001, bgmCtx.currentTime);
    startBgmEnvelope();
  } catch {
    el.volume = BGM_GAIN; // WebAudio が使えなければ要素の音量で代用
  }
  if (el.paused) void el.play().catch(() => armRetry());
}

// ---- ループの継ぎ目を目立たせない: 曲の終わり約 2.5 秒で音量を下げ、頭の約 2.5 秒で上げる ----
// <audio loop> の素の折り返しだとプチッと鳴るので、音量を曲の位置から決める（上限は BGM_GAIN）。
const BGM_EDGE_FADE = 2.5;
let bgmEnvTimer = 0;
let bgmPlayStart = 0;
function bgmEnvelope(): void {
  const el = bgmEl;
  if (!el || !bgmCtx || !bgmBus || el.paused) return;
  const d = el.duration;
  // 再生を始めた（再開した）直後は 1.2 秒かけて上げる
  let k = Math.min(1, (performance.now() - bgmPlayStart) / 1200);
  if (Number.isFinite(d) && d > BGM_EDGE_FADE * 2) {
    k = Math.min(k, el.currentTime / BGM_EDGE_FADE, (d - el.currentTime) / BGM_EDGE_FADE);
  }
  k = Math.max(0, Math.min(1, k));
  bgmBus.gain.setTargetAtTime(BGM_GAIN * k * k, bgmCtx.currentTime, 0.03);
}
function startBgmEnvelope(): void {
  if (bgmEnvTimer || !bgmEl) return;
  bgmEl.addEventListener('playing', () => {
    bgmPlayStart = performance.now();
  });
  bgmPlayStart = performance.now();
  bgmEnvTimer = window.setInterval(bgmEnvelope, 50);
}

function armRetry(): void {
  if (retryArmed || typeof window === 'undefined') return;
  retryArmed = true;
  const events = ['pointerdown', 'keydown'];
  const go = (): void => {
    for (const ev of events) window.removeEventListener(ev, go, true);
    retryArmed = false;
    window.setTimeout(startBgm, 0);
  };
  for (const ev of events) window.addEventListener(ev, go, true);
}

export function setBgmOn(v: boolean): void {
  bgmOn = v && !forceMute;
  settings.setBgm(v);
  if (bgmOn) startBgm();
  else bgmEl?.pause();
}

if (typeof document !== 'undefined') {
  // ページを開いた時点から読み始め、最初の操作で流れ始める。
  if (bgmOn) {
    bgmElement();
    // アプリ版（Capacitor）は起動直後から流す。iOS の WebView は <audio> の自動再生を許している。
    // それでも AudioContext が止まったままなら、最初のタップで始める（armRetry）。
    // ブラウザ版は自動再生の制限があるので、最初の操作まで待つ。
    armRetry();
    if (isNativeApp && !document.hidden) startBgm();
  }
  // 別のタブやアプリに移ったら止め、戻ったら続きから流す。
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) bgmEl?.pause();
    else if (bgmOn && bgmNode) {
      void bgmCtx?.resume().catch(() => undefined);
      void bgmEl?.play().catch(() => armRetry());
    }
  });
}
