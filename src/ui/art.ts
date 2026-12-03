// 絵はすべてコード製の SVG（画像ファイルは持たない）。世界観 = 雨上がりの庭。
// にわ = 石畳や草の地面を 生け垣・石垣で 区切った 部屋、みず = 光を うつす 水たまり、
// かわいた = 猫の 足あと、数字 = 猫の 顔。色は ワールドごとに PALETTES で 差し替える（CSS 変数）。
// グラデーションの 定義は 画面に 1 つだけ 置く（defsHtml）。

export const INK = '#3b2a3c';

export interface Palette {
  name: string;
  g: [string, string, string]; // にわの 地面（3 色を 順に）
  joint: string; // 同じ にわの 中の 目地
  edge: string; // 生け垣・石垣の 濃い色
  hi: string; // 生け垣・石垣の ハイライト
  frameA: string;
  frameB: string;
  tint: string; // 画面の 背景に うっすら
  stone: boolean; // true = 石垣、false = 生け垣
  paw: string; // 足あとの 色
  pw1: string; // 水の 明るい 側
  pw2: string; // 水の ふち
  refl: string; // 水に うつる 空
  sky1: string;
  sky2: string;
  dot: string; // ワールド 札の 色
}
// ワールド（W1〜W8）の 世界観。地面は どれも 明るく（数字と 水が 読める）、ワールドで 時間と 場所が かわる。
export const PALETTES: Palette[] = [
  { name: 'あさの にわ', g: ['#f6f3d6', '#ecf1d2', '#f2efd0'], joint: '#d9dcb4', edge: '#4d7a40', hi: '#8cbc6c', frameA: '#6d9c54', frameB: '#4a7a3e', tint: '#edf4e0', stone: false, paw: '#9aa77a', pw1: '#c4ecfb', pw2: '#4b9fcf', refl: '#e8f8ff', sky1: '#dff3ff', sky2: '#fdf7dc', dot: '#7fb35f' },
  { name: 'こもれびの にわ', g: ['#faf1cf', '#f4e8bd', '#f7edc8'], joint: '#e2d49f', edge: '#7c8c34', hi: '#bccb5a', frameA: '#a6b255', frameB: '#7c8c34', tint: '#f8f3d9', stone: false, paw: '#b3a36a', pw1: '#c8eaf6', pw2: '#4a9ac9', refl: '#fff8c8', sky1: '#fff3c4', sky2: '#fbfae8', dot: '#d9c54e' },
  { name: 'いしだたみの にわ', g: ['#f0ebe1', '#e7e1d4', '#ece6da'], joint: '#d2cabb', edge: '#797266', hi: '#b8b0a2', frameA: '#9b9588', frameB: '#6c665b', tint: '#eeece6', stone: true, paw: '#a79e8f', pw1: '#c6e4f2', pw2: '#4a90bf', refl: '#eef6fb', sky1: '#e3ecf2', sky2: '#f6f3ea', dot: '#a7a091' },
  { name: 'つゆの にわ', g: ['#e8f4ed', '#dcefe5', '#e2f1e9'], joint: '#c3dccf', edge: '#3d7b70', hi: '#76b9a8', frameA: '#5a9b8d', frameB: '#3d7b70', tint: '#e6f3ee', stone: false, paw: '#7fb0a3', pw1: '#c2f0f4', pw2: '#3f9ac4', refl: '#e6fffb', sky1: '#d5f1ee', sky2: '#f1fbf6', dot: '#5fb3a2' },
  { name: 'ゆうやけの にわ', g: ['#fcebd7', '#f7ddc2', '#fae4cc'], joint: '#e6c6a6', edge: '#8f563e', hi: '#d69b7b', frameA: '#b7724f', frameB: '#88503a', tint: '#fbeadc', stone: true, paw: '#c79d80', pw1: '#bfe3f2', pw2: '#4796c6', refl: '#ffd2a2', sky1: '#ffd9b3', sky2: '#fff0e0', dot: '#f0a26a' },
  { name: 'あじさいの にわ', g: ['#eeeaf7', '#e4dff1', '#e9e4f4'], joint: '#d0c9e6', edge: '#5d5a9e', hi: '#9d98d8', frameA: '#7f7bbe', frameB: '#59549a', tint: '#eeebf7', stone: false, paw: '#a29fc7', pw1: '#c3e6fb', pw2: '#4a8fcd', refl: '#e8e6ff', sky1: '#dedcf5', sky2: '#f3effa', dot: '#8e8ad2' },
  { name: 'つきよの にわ', g: ['#e6ecf5', '#dbe3f0', '#e1e8f3'], joint: '#c3cfe3', edge: '#3d5478', hi: '#7f9cc6', frameA: '#586f98', frameB: '#364b6d', tint: '#e2e8f3', stone: true, paw: '#8fa3c4', pw1: '#a9d2f4', pw2: '#3a76bd', refl: '#fff3bf', sky1: '#cdd9ee', sky2: '#eef1f9', dot: '#6a86b8' },
  { name: 'にじの にわ', g: ['#fdf0e8', '#f7ecf8', '#eaf4ef'], joint: '#e5d3d9', edge: '#9b5588', hi: '#e8a0c6', frameA: '#c978ae', frameB: '#96507f', tint: '#fbeff3', stone: false, paw: '#d19ab9', pw1: '#c9eaff', pw2: '#4d9ad8', refl: '#fff0f8', sky1: '#e6f1ff', sky2: '#fff2f6', dot: '#e688b8' },
];
export const palOf = (wi: number): Palette => PALETTES[Math.max(0, Math.min(7, wi))]!;

/** ワールドの 色を ルートの CSS 変数に 書く */
export function applyPalette(wi: number | null): void {
  const el = document.documentElement;
  if (wi === null) {
    delete el.dataset.world;
    return;
  }
  const p = palOf(wi);
  el.dataset.world = String(wi + 1);
  const set = (k: string, v: string): void => el.style.setProperty(k, v);
  set('--g1', p.g[0]);
  set('--g2', p.g[1]);
  set('--g3', p.g[2]);
  set('--joint', p.joint);
  set('--edge', p.edge);
  set('--edge-hi', p.hi);
  set('--frame-a', p.frameA);
  set('--frame-b', p.frameB);
  set('--tint', p.tint);
  set('--paw', p.paw);
  set('--pw1', p.pw1);
  set('--pw2', p.pw2);
  set('--refl', p.refl);
  set('--sky1', p.sky1);
  set('--sky2', p.sky2);
  set('--wdot', p.dot);
}

const wrap = (w: number, h: number, body: string, cls = ''): string => `<svg viewBox="0 0 ${w} ${h}" aria-hidden="true" class="${cls}">${body}</svg>`;
const f2 = (n: number): string => (Math.round(n * 100) / 100).toString();
/** マスの 番号から 決まる ゆらぎ（-1〜1）。同じ マスは いつも 同じ 形 */
const jit = (i: number, k: number): number => {
  const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return (x - Math.floor(x)) * 2 - 1;
};

// ---------------------------------------------------------------- 共通の 定義（画面に 1 つ）
const CAT_STOPS: [string, string][] = [
  ['#fffaf0', '#f1dfc2'], // しろ
  ['#f9cf92', '#e8a45e'], // ちゃ
  ['#eeeaf6', '#c9c1de'], // はい
  ['#dcc3a2', '#b9976f'], // もか
];
export function defsInner(): string {
  const cats = CAT_STOPS.map(([a, b], i) => `<linearGradient id="mz-cat${i}" x1="0.2" y1="0" x2="0.8" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`).join('');
  return (
    `<radialGradient id="mz-pud" cx="0.38" cy="0.3" r="0.85"><stop offset="0" style="stop-color:var(--pw1,#c4ecfb)"/><stop offset="0.55" style="stop-color:var(--pw2,#4b9fcf)"/><stop offset="1" style="stop-color:var(--pw2,#4b9fcf)"/></radialGradient>` +
    `<linearGradient id="mz-pud-d" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0d3f78" stop-opacity="0"/><stop offset="1" stop-color="#0d3f78" stop-opacity="0.34"/></linearGradient>` +
    `<radialGradient id="mz-bad" cx="0.38" cy="0.3" r="0.85"><stop offset="0" stop-color="#ffe0d6"/><stop offset="1" stop-color="#e98a74"/></radialGradient>` +
    `<linearGradient id="mz-sheen" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0.95"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>` +
    cats +
    `<linearGradient id="mz-gold" x1="0.2" y1="0" x2="0.8" y2="1"><stop offset="0" stop-color="#fff0b0"/><stop offset="1" stop-color="#f3bd3c"/></linearGradient>` +
    `<linearGradient id="mz-red" x1="0.2" y1="0" x2="0.8" y2="1"><stop offset="0" stop-color="#ffe3dc"/><stop offset="1" stop-color="#f19a88"/></linearGradient>` +
    `<linearGradient id="mz-star" x1="0.2" y1="0" x2="0.8" y2="1"><stop offset="0" stop-color="#ffe98a"/><stop offset="1" stop-color="#f2b02a"/></linearGradient>` +
    `<linearGradient id="mz-frame" x1="0" y1="0" x2="1" y2="1"><stop offset="0" style="stop-color:var(--frame-a,#6d9c54)"/><stop offset="1" style="stop-color:var(--frame-b,#4a7a3e)"/></linearGradient>` +
    `<linearGradient id="mz-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--sky1,#dff3ff)"/><stop offset="1" style="stop-color:var(--sky2,#fdf7dc)"/></linearGradient>` +
    `<linearGradient id="mz-vig" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0.35"/><stop offset="0.5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#3a2a10" stop-opacity="0.1"/></linearGradient>` +
    `<filter id="mz-grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="7" result="n"/><feColorMatrix in="n" type="matrix" values="0 0 0 0 0.35  0 0 0 0 0.28  0 0 0 0 0.18  0 0 0 0.55 -0.12"/></filter>` +
    `<filter id="mz-soft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="2.4"/></filter>`
  );
}
export const defsHtml = (): string => `<svg class="mz-defs" width="0" height="0" aria-hidden="true" focusable="false" style="position:absolute;width:0;height:0;overflow:hidden"><defs>${defsInner()}</defs></svg>`;

// ---------------------------------------------------------------- 部品
/** みずたまり 1 マス（0,0 〜 t,t）。bad = ルールに あわない（赤み）。seed = マスの 番号（形に ゆらぎ） */
export function puddleCell(t: number, bad = false, seed = 0): string {
  const cx = t / 2;
  const cy = t * 0.53;
  const rx = t * (0.395 + jit(seed, 1) * 0.02);
  const ry = t * (0.325 + jit(seed, 2) * 0.02);
  const rot = jit(seed, 3) * 7;
  const lobe = jit(seed, 4) * 0.12;
  // ゆるい 丸みの ある 水の かたち（左右が ほんの すこし ふくらむ）
  const d = `M${f2(cx - rx)} ${f2(cy)} C${f2(cx - rx)} ${f2(cy - ry * (1.1 + lobe))} ${f2(cx - rx * 0.4)} ${f2(cy - ry * 1.04)} ${f2(cx)} ${f2(cy - ry)} C${f2(cx + rx * 0.55)} ${f2(cy - ry * 1.06)} ${f2(cx + rx)} ${f2(cy - ry * 0.66)} ${f2(cx + rx)} ${f2(cy)} C${f2(cx + rx)} ${f2(cy + ry * (1.02 - lobe))} ${f2(cx + rx * 0.34)} ${f2(cy + ry)} ${f2(cx)} ${f2(cy + ry)} C${f2(cx - rx * 0.6)} ${f2(cy + ry * 1.08)} ${f2(cx - rx)} ${f2(cy + ry * 0.8)} ${f2(cx - rx)} ${f2(cy)} Z`;
  const sc = (s: number): string => `translate(${f2(cx)} ${f2(cy)}) scale(${s}) translate(${f2(-cx)} ${f2(-cy)})`;
  const edge = bad ? '#cf5a43' : 'rgba(24,88,150,0.78)';
  const sw = Math.max(1, t * 0.045);
  const lw = Math.max(0.8, t * 0.03);
  let o = `<g transform="rotate(${f2(rot)} ${f2(cx)} ${f2(cy)})">`;
  // ぬれた ふち（水が しみた 地面）
  o += `<path d="${d}" transform="${sc(1.17)}" fill="${bad ? '#d26c55' : '#3b6f93'}" fill-opacity="0.2" />`;
  o += `<path d="${d}" fill="url(#${bad ? 'mz-bad' : 'mz-pud'})" stroke="${edge}" stroke-width="${f2(sw)}" stroke-linejoin="round" />`;
  // 底の 深み
  o += `<path d="${d}" transform="${sc(0.9)}" fill="url(#mz-pud-d)" />`;
  // 波紋（ゆっくり ひろがる）
  o += `<ellipse class="rp" cx="${f2(cx + rx * 0.08)}" cy="${f2(cy + ry * 0.12)}" rx="${f2(rx * 0.55)}" ry="${f2(ry * 0.45)}" fill="none" stroke="#fff" stroke-opacity="0.5" stroke-width="${f2(lw)}" />`;
  o += `<ellipse cx="${f2(cx + rx * 0.08)}" cy="${f2(cy + ry * 0.12)}" rx="${f2(rx * 0.28)}" ry="${f2(ry * 0.22)}" fill="none" stroke="#fff" stroke-opacity="0.38" stroke-width="${f2(lw)}" />`;
  // 空の うつりこみ
  o += `<path d="M${f2(cx - rx * 0.62)} ${f2(cy - ry * 0.34)} Q${f2(cx - rx * 0.3)} ${f2(cy - ry * 0.78)} ${f2(cx + rx * 0.12)} ${f2(cy - ry * 0.62)}" fill="none" stroke="url(#mz-sheen)" stroke-width="${f2(Math.max(1.2, t * 0.07))}" stroke-linecap="round" />`;
  o += `<ellipse cx="${f2(cx + rx * 0.5)}" cy="${f2(cy - ry * 0.42)}" rx="${f2(rx * 0.1)}" ry="${f2(ry * 0.08)}" fill="#fff" fill-opacity="0.85" />`;
  o += `<path d="M${f2(cx - rx * 0.2)} ${f2(cy + ry * 0.55)} h${f2(rx * 0.55)}" stroke="${bad ? '#ffe9e2' : 'var(--refl,#e8f8ff)'}" stroke-opacity="0.8" stroke-width="${f2(lw)}" stroke-linecap="round" />`;
  return o + '</g>';
}

/** かわいたの しるし: 猫の 足あと。bad = ルールに あわない */
export function pawCell(t: number, color?: string, bad = false, seed = 0): string {
  const cx = t / 2;
  const cy = t / 2;
  const fill = bad ? 'fill="#e0705a"' : color ? `fill="${color}"` : 'class="paw-f"';
  const rot = jit(seed, 5) * 16;
  const pw = t * 0.15;
  const toe = (dx: number, dy: number, a: number): string => `<ellipse cx="${f2(cx + t * dx)}" cy="${f2(cy + t * dy)}" rx="${f2(t * 0.052)}" ry="${f2(t * 0.068)}" transform="rotate(${a} ${f2(cx + t * dx)} ${f2(cy + t * dy)})" ${fill} />`;
  return (
    `<g transform="rotate(${f2(rot)} ${f2(cx)} ${f2(cy)})" opacity="${bad ? 1 : 0.92}">` +
    `<path d="M${f2(cx)} ${f2(cy + t * 0.0)} C${f2(cx + pw * 1.35)} ${f2(cy - t * 0.02)} ${f2(cx + pw * 1.55)} ${f2(cy + t * 0.16)} ${f2(cx + pw * 0.55)} ${f2(cy + t * 0.19)} C${f2(cx + pw * 0.25)} ${f2(cy + t * 0.2)} ${f2(cx + pw * 0.2)} ${f2(cy + t * 0.16)} ${f2(cx)} ${f2(cy + t * 0.16)} C${f2(cx - pw * 0.2)} ${f2(cy + t * 0.16)} ${f2(cx - pw * 0.25)} ${f2(cy + t * 0.2)} ${f2(cx - pw * 0.55)} ${f2(cy + t * 0.19)} C${f2(cx - pw * 1.55)} ${f2(cy + t * 0.16)} ${f2(cx - pw * 1.35)} ${f2(cy - t * 0.02)} ${f2(cx)} ${f2(cy)} Z" ${fill} />` +
    toe(-0.17, -0.045, -22) +
    toe(-0.065, -0.14, -7) +
    toe(0.065, -0.14, 7) +
    toe(0.17, -0.045, 22) +
    `</g>`
  );
}

/** 猫の 顔の 数字（にわの 左上の すみ）。state: done = そろった（金）/ over = 多すぎ・たりない */
export function roomCat(t: number, label: string, variant: number, state: 'normal' | 'done' | 'over' = 'normal'): string {
  const grad = state === 'done' ? 'mz-gold' : state === 'over' ? 'mz-red' : `mz-cat${variant % 4}`;
  const stroke = state === 'over' ? '#c4553e' : state === 'done' ? '#b98216' : '#8a7560';
  const s = t * 0.29;
  const cx = t * 0.33;
  const cy = t * 0.37;
  const sw = Math.max(1, t * 0.042);
  const inner = state === 'done' ? '#ffd9a0' : '#f5b8b0';
  let o = `<ellipse cx="${f2(cx)}" cy="${f2(cy + s * 0.98)}" rx="${f2(s * 0.8)}" ry="${f2(s * 0.2)}" fill="#3b2a3c" fill-opacity="0.16" />`;
  const ear = (sg: number): string => `<path d="M${f2(cx + sg * s * 0.98)} ${f2(cy - s * 0.1)} L${f2(cx + sg * s * 0.86)} ${f2(cy - s * 1.22)} L${f2(cx + sg * s * 0.08)} ${f2(cy - s * 0.78)} Z" fill="url(#${grad})" stroke="${stroke}" stroke-width="${f2(sw)}" stroke-linejoin="round" /><path d="M${f2(cx + sg * s * 0.8)} ${f2(cy - s * 0.4)} L${f2(cx + sg * s * 0.76)} ${f2(cy - s * 0.92)} L${f2(cx + sg * s * 0.34)} ${f2(cy - s * 0.7)} Z" fill="${inner}" opacity="0.85" />`;
  o += ear(-1) + ear(1);
  o += `<circle cx="${f2(cx)}" cy="${f2(cy)}" r="${f2(s)}" fill="url(#${grad})" stroke="${stroke}" stroke-width="${f2(sw)}" />`;
  o += `<ellipse cx="${f2(cx - s * 0.32)}" cy="${f2(cy - s * 0.52)}" rx="${f2(s * 0.3)}" ry="${f2(s * 0.14)}" fill="#fff" fill-opacity="0.5" transform="rotate(-24 ${f2(cx - s * 0.32)} ${f2(cy - s * 0.52)})" />`;
  const col = state === 'over' ? '#b6402b' : INK;
  o += `<text x="${f2(cx)}" y="${f2(cy + s * 0.08)}" text-anchor="middle" dominant-baseline="central" font-size="${f2(t * 0.43)}" font-weight="800" fill="${col}" stroke="#fff" stroke-opacity="0.7" stroke-width="${f2(t * 0.05)}" paint-order="stroke" stroke-linejoin="round">${label}</text>`;
  return o;
}

/** 星（SVG）。on = ひかる */
export function starSvg(on: boolean, cls = ''): string {
  return `<svg viewBox="0 0 24 24" class="star-svg ${cls}${on ? ' on' : ''}" aria-hidden="true"><path d="M12 2.6l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17l-5.7 3.1 1.2-6.4L2.8 9.3l6.4-.8z" fill="${on ? 'url(#mz-star)' : '#e9dfd6'}" stroke="${on ? '#d9971a' : '#d6cabf'}" stroke-width="1.2" stroke-linejoin="round" /></svg>`;
}

// ---------------------------------------------------------------- 猫（ホーム・クリア用）
/** すわった 猫（正面）。viewBox 0 0 120 120 */
export function catArt(fur = 'ginger'): string {
  const [a, b, stripe] = fur === 'cream' ? ['#fff6e6', '#ecd5b0', '#d9bb8e'] : ['#f9cf92', '#e49b52', '#c9783a'];
  return (
    `<g class="cat-tail"><path d="M86 104 C108 104 114 80 100 66" fill="none" stroke="${b}" stroke-width="10" stroke-linecap="round" /><path d="M86 104 C108 104 114 80 100 66" fill="none" stroke="${stripe}" stroke-width="10" stroke-linecap="round" stroke-dasharray="5 9" opacity="0.7" /></g>` +
    `<ellipse cx="60" cy="112" rx="34" ry="6" fill="#3b2a3c" fill-opacity="0.14" />` +
    `<path d="M30 108 C26 84 38 70 60 70 C82 70 94 84 90 108 Z" fill="${a}" stroke="${stripe}" stroke-width="1.6" stroke-linejoin="round" />` +
    `<path d="M30 108 C26 84 38 70 60 70 C82 70 94 84 90 108 Z" fill="url(#mz-vig)" />` +
    `<ellipse cx="49" cy="107" rx="9" ry="6" fill="#fff" stroke="${stripe}" stroke-width="1.4" /><ellipse cx="71" cy="107" rx="9" ry="6" fill="#fff" stroke="${stripe}" stroke-width="1.4" />` +
    `<path d="M33 40 L35 14 L55 29 Z" fill="${a}" stroke="${stripe}" stroke-width="1.8" stroke-linejoin="round" /><path d="M87 40 L85 14 L65 29 Z" fill="${a}" stroke="${stripe}" stroke-width="1.8" stroke-linejoin="round" />` +
    `<path d="M38 34 L38.6 21 L48 28.5 Z" fill="#f5b0a8" /><path d="M82 34 L81.4 21 L72 28.5 Z" fill="#f5b0a8" />` +
    `<ellipse cx="60" cy="52" rx="29" ry="25" fill="${a}" stroke="${stripe}" stroke-width="1.8" />` +
    `<ellipse cx="60" cy="52" rx="29" ry="25" fill="url(#mz-vig)" />` +
    `<path d="M60 28 v8 M52 30 l1.5 6 M68 30 l-1.5 6" stroke="${stripe}" stroke-width="2.2" stroke-linecap="round" />` +
    `<ellipse cx="42" cy="60" rx="6" ry="4" fill="#f4a0a0" fill-opacity="0.5" /><ellipse cx="78" cy="60" rx="6" ry="4" fill="#f4a0a0" fill-opacity="0.5" />` +
    `<g class="cat-eyes"><ellipse cx="48.5" cy="52" rx="4" ry="5" fill="#3b2a3c" /><ellipse cx="71.5" cy="52" rx="4" ry="5" fill="#3b2a3c" /><circle cx="49.9" cy="50.2" r="1.5" fill="#fff" /><circle cx="72.9" cy="50.2" r="1.5" fill="#fff" /></g>` +
    `<path d="M57.5 58 h5 l-2.5 3 z" fill="#e8808a" /><path d="M60 61 v2 M60 63 c-2 3 -6 3 -8 0 M60 63 c2 3 6 3 8 0" fill="none" stroke="#6b4a40" stroke-width="1.4" stroke-linecap="round" />` +
    `<path d="M34 56 l-12 -2 M34 60 l-12 3 M86 56 l12 -2 M86 60 l12 3" stroke="#8a7060" stroke-width="1.1" stroke-linecap="round" opacity="0.7" />`
  );
}

/** ホームの 絵: 雨上がりの 庭。猫が 水たまりを のぞく。波紋と しずくは CSS で 動く */
export function heroHtml(): string {
  const paws = [
    [58, 232, -14],
    [82, 218, 8],
    [100, 238, -10],
    [122, 222, 10],
  ]
    .map(([x, y, a], i) => `<g class="hero-paw" style="--pd:${i * 0.18}s" transform="translate(${x} ${y}) rotate(${a}) scale(0.7)">${pawCell(40, '#8d7a62', false, i).replace('opacity="0.92"', '')}</g>`)
    .join('');
  const tufts = (x: number, y: number, s = 1): string => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M0 0 q-3 -12 -7 -16 M0 0 q0 -14 1 -20 M0 0 q4 -10 9 -14" fill="none" stroke="#5f9a4c" stroke-width="3" stroke-linecap="round" /></g>`;
  const body =
    `<defs><clipPath id="hero-clip"><rect x="4" y="4" width="292" height="256" rx="30"/></clipPath>` +
    `<linearGradient id="hero-ground" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#cfe3b1"/><stop offset="1" stop-color="#a9c98a"/></linearGradient>` +
    `<linearGradient id="hero-rb" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ffb4b4"/><stop offset="0.25" stop-color="#ffd9a0"/><stop offset="0.5" stop-color="#fff0a0"/><stop offset="0.75" stop-color="#b6e8b0"/><stop offset="1" stop-color="#a6d4ff"/></linearGradient></defs>` +
    `<g clip-path="url(#hero-clip)">` +
    `<rect x="4" y="4" width="292" height="256" fill="url(#mz-sky)" />` +
    `<ellipse cx="226" cy="64" rx="38" ry="22" fill="#fff" opacity="0.7" /><ellipse cx="196" cy="74" rx="26" ry="14" fill="#fff" opacity="0.6" /><ellipse cx="256" cy="76" rx="24" ry="13" fill="#fff" opacity="0.6" />` +
    `<path d="M-20 170 A150 130 0 0 1 280 170" fill="none" stroke="url(#hero-rb)" stroke-width="16" opacity="0.38" transform="translate(20 0)" />` +
    `<path d="M0 168 C40 142 80 150 120 158 C170 140 230 144 300 164 V270 H0 Z" fill="#9cc47e" />` +
    `<path d="M0 182 C60 166 110 176 160 172 C210 168 260 176 300 180 V270 H0 Z" fill="url(#hero-ground)" />` +
    `<g opacity="0.55" stroke="#8fb06f" stroke-width="2" fill="none"><path d="M10 200 h60 M14 222 h50 M230 206 h56 M240 232 h44" stroke-linecap="round"/></g>` +
    `<ellipse cx="170" cy="212" rx="96" ry="30" fill="#4f7d9c" fill-opacity="0.2" />` +
    `<ellipse cx="170" cy="210" rx="88" ry="26" fill="url(#mz-pud)" stroke="rgba(24,88,150,0.6)" stroke-width="2.4" />` +
    `<ellipse cx="170" cy="216" rx="80" ry="18" fill="url(#mz-pud-d)" />` +
    `<path d="M104 204 Q130 190 170 194" fill="none" stroke="url(#mz-sheen)" stroke-width="5" stroke-linecap="round" /><ellipse cx="226" cy="200" rx="9" ry="3.2" fill="#fff" opacity="0.8" />` +
    `<path d="M120 218 h40 M180 222 h30" stroke="var(--refl,#e8f8ff)" stroke-width="2.2" stroke-linecap="round" opacity="0.8" />` +
    `<ellipse class="hero-rip" cx="150" cy="212" rx="14" ry="5" fill="none" stroke="#fff" stroke-width="2" />` +
    `<ellipse class="hero-rip r2" cx="150" cy="212" rx="14" ry="5" fill="none" stroke="#fff" stroke-width="2" />` +
    `<ellipse class="hero-rip r3" cx="210" cy="216" rx="14" ry="5" fill="none" stroke="#fff" stroke-width="2" />` +
    `<g class="hero-drop"><path d="M150 40 q-5 9 0 12 q5 -3 0 -12z" fill="#8fd0ee" stroke="#4b9fcf" stroke-width="1.2" /></g>` +
    `<g class="hero-drop d2"><path d="M210 36 q-5 9 0 12 q5 -3 0 -12z" fill="#8fd0ee" stroke="#4b9fcf" stroke-width="1.2" /></g>` +
    paws +
    `<g transform="translate(184 112) scale(0.92)" class="hero-cat">${catArt()}</g>` +
    tufts(24, 250, 1.2) + tufts(274, 246, 1) + tufts(256, 262, 0.8) +
    `<g fill="#9d98d8"><circle cx="34" cy="168" r="6"/><circle cx="46" cy="162" r="6"/><circle cx="40" cy="176" r="6"/><circle cx="52" cy="174" r="5"/></g><g fill="#c7c3ee"><circle cx="38" cy="165" r="2.6"/><circle cx="48" cy="165" r="2.6"/></g>` +
    `</g><rect x="4" y="4" width="292" height="256" rx="30" fill="none" stroke="url(#mz-frame)" stroke-width="6" />`;
  return `<div class="hero" role="img" aria-label="雨上がりの 庭で 猫が 水たまりを のぞいている 絵"><svg class="hero-svg" viewBox="0 0 300 264">${body}</svg></div>`;
}

// ---------------------------------------------------------------- ヘルプ・凡例の 絵
/** ヘルプ・凡例用の 絵（100×100 の 1 マス） */
export function pieceSvg(kind: string, cls = 'lg-svg'): string {
  const T = 100;
  const bg = `<rect x="2" y="2" width="96" height="96" rx="16" fill="var(--g1,#f6f3d6)" stroke="var(--edge,#4d7a40)" stroke-width="5" />`;
  let body = '';
  if (kind === 'puddle') body = bg + puddleCell(T);
  else if (kind === 'paw') body = bg + pawCell(T);
  else if (kind === 'clue') body = bg + `<g transform="translate(19 15)">${roomCat(T, '2', 0)}</g>`;
  else if (kind === 'room') body = `<rect x="2" y="2" width="96" height="96" rx="16" fill="var(--g1,#f6f3d6)" /><path d="M50 4 V96 M4 50 H96" stroke="var(--edge,#4d7a40)" stroke-width="5" stroke-linecap="round" /><rect x="3" y="3" width="94" height="94" rx="15" fill="none" stroke="var(--edge,#4d7a40)" stroke-width="6" />`;
  return wrap(100, 100, body, cls);
}

interface Mini {
  w: number;
  h: number;
  rm: number[];
  k: number[];
  sol: number[]; // みずの マス
}
// あそびかたの 絵の 例（4×4）。ぜんぶ ルールどおり。
const EXAMPLE: Mini = {
  w: 4,
  h: 4,
  rm: [0, 0, 1, 1, 0, 0, 1, 1, 2, 2, 3, 3, 2, 2, 3, 3],
  k: [1, 1, 1, 1],
  sol: [5, 7, 12, 14],
};
/** 小さな 盤の 絵（枠・にわ・みず・数字）。色は ワールドの 変数 */
function miniBoard(m: Mini, s: number, x0: number, y0: number, pud: boolean, cats: boolean): string {
  let o = '';
  const gv = ['var(--g1,#f6f3d6)', 'var(--g2,#ecf1d2)', 'var(--g3,#f2efd0)'];
  for (let i = 0; i < m.w * m.h; i++) {
    const r = Math.floor(i / m.w);
    const c = i % m.w;
    o += `<rect x="${x0 + c * s}" y="${y0 + r * s}" width="${s}" height="${s}" fill="${gv[m.rm[i]! % 3]}" />`;
  }
  const sw = Math.max(1.6, s * 0.1);
  let e = '';
  for (let i = 0; i < m.w * m.h; i++) {
    const r = Math.floor(i / m.w);
    const c = i % m.w;
    if (c < m.w - 1 && m.rm[i] !== m.rm[i + 1]) e += `M${x0 + (c + 1) * s} ${y0 + r * s} v${s}`;
    if (r < m.h - 1 && m.rm[i] !== m.rm[i + m.w]) e += `M${x0 + c * s} ${y0 + (r + 1) * s} h${s}`;
  }
  o += `<path d="${e}" stroke="var(--edge,#4d7a40)" stroke-width="${sw}" stroke-linecap="round" fill="none" />`;
  o += `<path d="${e}" stroke="var(--edge-hi,#8cbc6c)" stroke-width="${sw * 0.38}" stroke-linecap="round" fill="none" stroke-dasharray="0.1 ${sw * 0.8}" />`;
  o += `<rect x="${x0}" y="${y0}" width="${m.w * s}" height="${m.h * s}" rx="${s * 0.15}" fill="none" stroke="var(--edge,#4d7a40)" stroke-width="${sw * 1.3}" />`;
  if (pud) for (const i of m.sol) o += `<g transform="translate(${x0 + (i % m.w) * s} ${y0 + Math.floor(i / m.w) * s})">${puddleCell(s, false, i)}</g>`;
  if (cats) {
    const seen = new Set<number>();
    m.rm.forEach((r, i) => {
      if (seen.has(r)) return;
      seen.add(r);
      o += `<g transform="translate(${x0 + (i % m.w) * s} ${y0 + Math.floor(i / m.w) * s})">${roomCat(s, String(m.k[r]), r)}</g>`;
    });
  }
  return o;
}

/** あそびかた用: 4×4 の 小さな 例（にわごとに みずたまり 1 つ） */
export function demoSvg(): string {
  const s = 26;
  const o = `<rect x="2" y="2" width="116" height="116" rx="14" fill="url(#mz-frame)" />${miniBoard(EXAMPLE, s, 8, 8, true, true)}`;
  return `<svg viewBox="0 0 120 120" class="demo" aria-hidden="true">${o}</svg>`;
}

/** アプリアイコン: にわと みずたまり と 猫（単体の SVG なので 定義を 中に 持つ） */
export function iconSvg(): string {
  let o = `<defs>${defsInner()}</defs><rect width="100" height="100" fill="#f6f5ef" />`;
  o += `<rect x="6" y="6" width="88" height="88" rx="18" fill="#6d9c54" />`;
  o += miniBoard(EXAMPLE, 20, 10, 10, true, false);
  o += `<g transform="translate(10 10)">${roomCat(20, '1', 0)}</g>`;
  o += `<g transform="translate(50 10)">${roomCat(20, '1', 1)}</g>`;
  return o;
}
