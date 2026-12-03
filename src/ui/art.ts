// 絵は ChatGPT で 生成した 画像（assets-src/ の シート → scripts/slice-art.mjs で public/art/ に 切り出し）。
// 世界観 = 雨上がりの庭。にわ = 石畳や草の地面を 生け垣・石垣で 区切った 部屋、みず = 水たまりの 画像、
// かわいた = 肉球の スタンプ、数字 = 猫の 顔の 画像。地面・生け垣などの 色は ワールドごとに PALETTES で 差し替える（CSS 変数）。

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


const f2 = (n: number): string => (Math.round(n * 100) / 100).toString();
const wrap = (w: number, h: number, body: string, cls = ''): string => `<svg viewBox="0 0 ${w} ${h}" aria-hidden="true" class="${cls}">${body}</svg>`;
/** マスの 番号から 決まる ゆらぎ（-1〜1）。同じ マスは いつも 同じ 向き */
const jit = (i: number, k: number): number => {
  const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return (x - Math.floor(x)) * 2 - 1;
};

// ---------------------------------------------------------------- 画像（public/art/、scripts/slice-art.mjs が 作る）
export type ArtName = 'cat-umbrella' | 'cat-splash' | 'puddle' | 'umbrella' | 'boots' | 'leaf1' | 'leaf2' | 'paw1' | 'paw2' | `face-${'tabby' | 'cream' | 'orange' | 'blue' | 'brown' | 'tuxedo'}`;
export const artUrl = (n: ArtName): string => `${import.meta.env.BASE_URL}art/${n}.webp`;
/** 数字の 猫（毛色 6 種）。ステージの にわの 番号で 毛色が かわる */
const FACES: ArtName[] = ['face-tabby', 'face-cream', 'face-orange', 'face-blue', 'face-brown', 'face-tuxedo'];
export const faceOf = (variant: number): ArtName => FACES[((variant % 6) + 6) % 6]!;
/** 画像の 縦横比（public/art の 実寸） */
const PUDDLE_AR = 173 / 360;

// ---------------------------------------------------------------- 共通の 定義（画面に 1 つ。枠・空・星の 色だけ）
export function defsInner(): string {
  return (
    `<linearGradient id="mz-star" x1="0.2" y1="0" x2="0.8" y2="1"><stop offset="0" stop-color="#ffe98a"/><stop offset="1" stop-color="#f2b02a"/></linearGradient>` +
    `<linearGradient id="mz-frame" x1="0" y1="0" x2="1" y2="1"><stop offset="0" style="stop-color:var(--frame-a,#6d9c54)"/><stop offset="1" style="stop-color:var(--frame-b,#4a7a3e)"/></linearGradient>` +
    `<linearGradient id="mz-vig" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0.35"/><stop offset="0.5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#3a2a10" stop-opacity="0.1"/></linearGradient>`
  );
}
export const defsHtml = (): string => `<svg class="mz-defs" width="0" height="0" aria-hidden="true" focusable="false" style="position:absolute;width:0;height:0;overflow:hidden"><defs>${defsInner()}</defs></svg>`;

// ---------------------------------------------------------------- 部品（盤の 1 マス 0,0 〜 t,t に 画像を 置く）
const img = (n: ArtName, x: number, y: number, w: number, h: number, extra = ''): string => `<image href="${artUrl(n)}" x="${f2(x)}" y="${f2(y)}" width="${f2(w)}" height="${f2(h)}" preserveAspectRatio="none" ${extra}/>`;

/** みずたまり 1 マス。bad = ルールに あわない（赤み）。seed = マスの 番号（向きに ゆらぎ） */
export function puddleCell(t: number, bad = false, seed = 0): string {
  const w = t * 0.98;
  const h = Math.min(t * 0.74, w * PUDDLE_AR * 1.5);
  const rot = jit(seed, 3) * 5;
  let o = `<g transform="rotate(${f2(rot)} ${f2(t / 2)} ${f2(t * 0.53)})">`;
  o += img('puddle', (t - w) / 2, t * 0.53 - h / 2, w, h);
  if (bad) o += `<ellipse cx="${f2(t / 2)}" cy="${f2(t * 0.53)}" rx="${f2(w * 0.4)}" ry="${f2(h * 0.38)}" fill="#e5484d" fill-opacity="0.55" />`;
  return o + '</g>';
}

/** かわいたの しるし: 肉球の スタンプ（2 種を マスの 番号で 使いわけ）。 */
export function pawCell(t: number, seed = 0, opacity = 0.92): string {
  const s = t * 0.68;
  const rot = jit(seed, 5) * 18;
  return `<g transform="rotate(${f2(rot)} ${f2(t / 2)} ${f2(t / 2)})" opacity="${opacity}">${img(seed % 2 ? 'paw2' : 'paw1', (t - s) / 2, (t - s) / 2, s, s)}</g>`;
}

/** 数字の 猫（にわの 左上の すみ）。猫の 顔の 画像に 数字を のせる。state: done = そろった（金の 輪）/ over = 多すぎ・たりない（赤の 輪） */
export function roomCat(t: number, label: string, variant: number, state: 'normal' | 'done' | 'over' = 'normal'): string {
  const fs = t * 0.7;
  const cx = t * 0.36;
  const cy = t * 0.4;
  let o = `<ellipse cx="${f2(cx)}" cy="${f2(cy + fs * 0.46)}" rx="${f2(fs * 0.42)}" ry="${f2(fs * 0.09)}" fill="#3b2a3c" fill-opacity="0.16" />`;
  if (state !== 'normal') {
    const c = state === 'done' ? '#f3bd3c' : '#e5484d';
    o += `<circle cx="${f2(cx)}" cy="${f2(cy)}" r="${f2(fs * 0.56)}" fill="${state === 'done' ? '#fff3c4' : '#ffd9d3'}" stroke="${c}" stroke-width="${f2(Math.max(1.5, t * 0.06))}" />`;
  }
  o += img(faceOf(variant), cx - fs / 2, cy - fs / 2, fs, fs);
  if (label) {
    const col = state === 'over' ? '#b6402b' : INK;
    o += `<text x="${f2(cx)}" y="${f2(cy + fs * 0.06)}" text-anchor="middle" dominant-baseline="central" font-size="${f2(t * 0.5)}" font-weight="900" fill="${col}" stroke="#fff" stroke-width="${f2(t * 0.16)}" paint-order="stroke" stroke-linejoin="round">${label}</text>`;
  }
  return o;
}

/** 星（SVG）。on = ひかる */
export function starSvg(on: boolean, cls = ''): string {
  return `<svg viewBox="0 0 24 24" class="star-svg ${cls}${on ? ' on' : ''}" aria-hidden="true"><path d="M12 2.6l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17l-5.7 3.1 1.2-6.4L2.8 9.3l6.4-.8z" fill="${on ? 'url(#mz-star)' : '#e9dfd6'}" stroke="${on ? '#d9971a' : '#d6cabf'}" stroke-width="1.2" stroke-linejoin="round" /></svg>`;
}

/** HTML の 画像（ホーム・クリア・ボタンの 絵） */
export const artImg = (n: ArtName, cls = '', style = ''): string => `<img class="${cls}" src="${artUrl(n)}" alt="" draggable="false" decoding="async"${style ? ` style="${style}"` : ''} />`;

// ---------------------------------------------------------------- ホーム
/** ホームの 絵: 水たまりの そばで 傘を さす 猫。小物は 散らばる。波紋・ゆれは CSS */
export function heroHtml(): string {
  return (
    `<div class="hero" role="img" aria-label="傘を さした 猫と 水たまりの 絵">` +
    `<div class="hero-sky"></div><div class="hero-grass"></div>` +
    artImg('puddle', 'hero-puddle') +
    `<span class="hero-rip"></span><span class="hero-rip r2"></span>` +
    artImg('boots', 'hero-boots') +
    artImg('leaf1', 'hero-leaf l1') +
    artImg('leaf2', 'hero-leaf l2') +
    artImg('paw1', 'hero-paw p1') +
    artImg('paw2', 'hero-paw p2') +
    artImg('cat-umbrella', 'hero-cat') +
    `</div>`
  );
}

/** クリアの カード: 水しぶきの 猫と、まわりに 散る 小物 */
export function clearHtml(): string {
  return (
    `<div class="clear-art" aria-hidden="true">` +
    artImg('umbrella', 'ca-item ca-umb') +
    artImg('leaf1', 'ca-item ca-leaf1') +
    artImg('leaf2', 'ca-item ca-leaf2') +
    artImg('boots', 'ca-item ca-boots') +
    artImg('cat-splash', 'msg-cat') +
    `</div>`
  );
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
