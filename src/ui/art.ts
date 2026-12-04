// 絵は ChatGPT で 生成した 画像（assets-src/ の シート → scripts/slice-art.mjs で public/art/ に 切り出し）。
// 世界観 = 雨上がりの 庭で ねこさがし。エリア = 色で ぬり分けた 区画（色・しるしは src/colors.ts）、ねこ = 猫の 顔の 画像、
// ねこなし = ×。生け垣・石垣・枠の 色は ワールドごとに PALETTES で 差し替える（CSS 変数）。
import { COLORS, markPath } from '../colors.ts';

export const INK = '#3b2a3c';

export interface Palette {
  name: string;
  joint: string; // 同じ エリアの 中の 目地
  edge: string; // 生け垣・石垣の 濃い色
  hi: string; // 生け垣・石垣の ハイライト
  frameA: string;
  frameB: string;
  tint: string; // 画面の 背景に うっすら
  stone: boolean; // true = 石垣、false = 生け垣
  sky1: string;
  sky2: string;
  dot: string; // ワールド 札の 色
}
// ワールド（W1〜W8）の 世界観。盤の 色は エリアの 色が 主役なので、枠・境目だけが ワールドで かわる。
export const PALETTES: Palette[] = [
  { name: 'あさの にわ', joint: '#ffffff', edge: '#4d7a40', hi: '#8cbc6c', frameA: '#6d9c54', frameB: '#4a7a3e', tint: '#edf4e0', stone: false, sky1: '#dff3ff', sky2: '#fdf7dc', dot: '#7fb35f' },
  { name: 'こもれびの にわ', joint: '#ffffff', edge: '#7c8c34', hi: '#bccb5a', frameA: '#a6b255', frameB: '#7c8c34', tint: '#f8f3d9', stone: false, sky1: '#fff3c4', sky2: '#fbfae8', dot: '#d9c54e' },
  { name: 'いしだたみの にわ', joint: '#ffffff', edge: '#797266', hi: '#b8b0a2', frameA: '#9b9588', frameB: '#6c665b', tint: '#eeece6', stone: true, sky1: '#e3ecf2', sky2: '#f6f3ea', dot: '#a7a091' },
  { name: 'つゆの にわ', joint: '#ffffff', edge: '#3d7b70', hi: '#76b9a8', frameA: '#5a9b8d', frameB: '#3d7b70', tint: '#e6f3ee', stone: false, sky1: '#d5f1ee', sky2: '#f1fbf6', dot: '#5fb3a2' },
  { name: 'ゆうやけの にわ', joint: '#ffffff', edge: '#8f563e', hi: '#d69b7b', frameA: '#b7724f', frameB: '#88503a', tint: '#fbeadc', stone: true, sky1: '#ffd9b3', sky2: '#fff0e0', dot: '#f0a26a' },
  { name: 'あじさいの にわ', joint: '#ffffff', edge: '#5d5a9e', hi: '#9d98d8', frameA: '#7f7bbe', frameB: '#59549a', tint: '#eeebf7', stone: false, sky1: '#dedcf5', sky2: '#f3effa', dot: '#8e8ad2' },
  { name: 'つきよの にわ', joint: '#ffffff', edge: '#3d5478', hi: '#7f9cc6', frameA: '#586f98', frameB: '#364b6d', tint: '#e2e8f3', stone: true, sky1: '#cdd9ee', sky2: '#eef1f9', dot: '#6a86b8' },
  { name: 'にじの にわ', joint: '#ffffff', edge: '#9b5588', hi: '#e8a0c6', frameA: '#c978ae', frameB: '#96507f', tint: '#fbeff3', stone: false, sky1: '#e6f1ff', sky2: '#fff2f6', dot: '#e688b8' },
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
  set('--joint', p.joint);
  set('--edge', p.edge);
  set('--edge-hi', p.hi);
  set('--frame-a', p.frameA);
  set('--frame-b', p.frameB);
  set('--tint', p.tint);
  set('--sky1', p.sky1);
  set('--sky2', p.sky2);
  set('--wdot', p.dot);
}

const f2 = (n: number): string => (Math.round(n * 100) / 100).toString();
const wrap = (w: number, h: number, body: string, cls = ''): string => `<svg viewBox="0 0 ${w} ${h}" aria-hidden="true" class="${cls}">${body}</svg>`;

// ---------------------------------------------------------------- 画像（public/art/、scripts/slice-art.mjs が 作る）
export type ArtName = 'cat-umbrella' | 'umbrella' | 'boots' | 'leaf1' | 'leaf2' | 'paw1' | 'paw2' | `face-${'tabby' | 'cream' | 'orange' | 'blue' | 'brown' | 'tuxedo'}`;
export const artUrl = (n: ArtName): string => `${import.meta.env.BASE_URL}art/${n}.webp`;
/** ねこ（毛色 6 種）。エリアの 番号で 毛色が かわる */
const FACES: ArtName[] = ['face-tabby', 'face-cream', 'face-orange', 'face-blue', 'face-brown', 'face-tuxedo'];
export const faceOf = (variant: number): ArtName => FACES[((variant % 6) + 6) % 6]!;

// ---------------------------------------------------------------- 共通の 定義（画面に 1 つ。枠・星の 色だけ）
export function defsInner(): string {
  return (
    `<linearGradient id="mz-star" x1="0.2" y1="0" x2="0.8" y2="1"><stop offset="0" stop-color="#ffe98a"/><stop offset="1" stop-color="#f2b02a"/></linearGradient>` +
    `<linearGradient id="mz-frame" x1="0" y1="0" x2="1" y2="1"><stop offset="0" style="stop-color:var(--frame-a,#6d9c54)"/><stop offset="1" style="stop-color:var(--frame-b,#4a7a3e)"/></linearGradient>` +
    `<linearGradient id="mz-vig" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0.28"/><stop offset="0.5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#3a2a10" stop-opacity="0.08"/></linearGradient>`
  );
}
export const defsHtml = (): string => `<svg class="mz-defs" width="0" height="0" aria-hidden="true" focusable="false" style="position:absolute;width:0;height:0;overflow:hidden"><defs>${defsInner()}</defs></svg>`;

// ---------------------------------------------------------------- 部品（盤の 1 マス 0,0 〜 t,t に 置く）
const img = (n: ArtName, x: number, y: number, w: number, h: number, extra = ''): string => `<image href="${artUrl(n)}" x="${f2(x)}" y="${f2(y)}" width="${f2(w)}" height="${f2(h)}" preserveAspectRatio="none" ${extra}/>`;

/** ねこ 1 マス。白い 座布団の 上に 顔。variant = 毛色。bad = ルールに あわない（赤み）。 */
export function catCell(t: number, variant: number, bad = false): string {
  const cx = t / 2;
  const cy = t * 0.5;
  const R = t * 0.4;
  const fs = t * 0.74;
  let o = `<ellipse cx="${f2(cx)}" cy="${f2(cy + R * 0.82)}" rx="${f2(R * 0.78)}" ry="${f2(R * 0.16)}" fill="#3b2a3c" fill-opacity="0.16" />`;
  o += `<circle cx="${f2(cx)}" cy="${f2(cy)}" r="${f2(R)}" fill="#fff" fill-opacity="0.94" stroke="${bad ? '#d12f3a' : '#fff'}" stroke-width="${f2(bad ? Math.max(2, t * 0.07) : 1)}" />`;
  o += img(faceOf(variant), cx - fs / 2, cy - fs / 2 + t * 0.01, fs, fs);
  if (bad) o += `<circle cx="${f2(cx)}" cy="${f2(cy)}" r="${f2(R)}" fill="#e5484d" fill-opacity="0.28" />`;
  return o;
}

/** ねこなしの しるし（×）。bad = 赤 */
export function xCell(t: number, bad = false): string {
  const a = t * 0.3;
  const b = t * 0.7;
  const sw = Math.max(2, t * 0.085);
  const col = bad ? '#d12f3a' : INK;
  return `<path d="M${f2(a)} ${f2(a)}L${f2(b)} ${f2(b)}M${f2(b)} ${f2(a)}L${f2(a)} ${f2(b)}" stroke="${col}" stroke-opacity="${bad ? 0.9 : 0.46}" stroke-width="${f2(sw)}" stroke-linecap="round" fill="none" />`;
}

/** 色ごとの しるし（形）。x,y = 左上、s = 大きさ */
export function markSvg(color: number, x: number, y: number, s: number, opacity = 0.62): string {
  const m = COLORS[color % COLORS.length]!.mark;
  return `<g transform="translate(${f2(x)} ${f2(y)}) scale(${f2(s / 24)})" fill="${INK}" stroke="${m === 'ring' ? INK : 'none'}" opacity="${opacity}">${markPath(m)}</g>`;
}

/** マスの 番号から 決まる ゆらぎ（-1〜1）。同じ マスは いつも 同じ 向き */
const jit = (i: number, k: number): number => {
  const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return (x - Math.floor(x)) * 2 - 1;
};
/** 猫の 足あと（クリアの 演出・ヒント）。2 種を マスの 番号で 使いわけ */
export function pawCell(t: number, seed = 0, opacity = 0.92): string {
  const s = t * 0.68;
  const rot = jit(seed, 5) * 18;
  return `<g transform="rotate(${f2(rot)} ${f2(t / 2)} ${f2(t / 2)})" opacity="${opacity}">${img(seed % 2 ? 'paw2' : 'paw1', (t - s) / 2, (t - s) / 2, s, s)}</g>`;
}

/** 星（SVG）。on = ひかる */
export function starSvg(on: boolean, cls = ''): string {
  return `<svg viewBox="0 0 24 24" class="star-svg ${cls}${on ? ' on' : ''}" aria-hidden="true"><path d="M12 2.6l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17l-5.7 3.1 1.2-6.4L2.8 9.3l6.4-.8z" fill="${on ? 'url(#mz-star)' : '#e9dfd6'}" stroke="${on ? '#d9971a' : '#d6cabf'}" stroke-width="1.2" stroke-linejoin="round" /></svg>`;
}

/** HTML の 画像（ホーム・クリア・一覧の 絵） */
export const artImg = (n: ArtName, cls = '', style = ''): string => `<img class="${cls}" src="${artUrl(n)}" alt="" draggable="false" decoding="async"${style ? ` style="${style}"` : ''} />`;

/** 一覧の しるし付きの 色の 札（HTML の SVG） */
export function swatchSvg(color: number, cls = 'chip-sw'): string {
  const c = COLORS[color % COLORS.length]!;
  return `<svg viewBox="0 0 24 24" class="${cls}" aria-hidden="true"><rect x="0.5" y="0.5" width="23" height="23" rx="6.5" fill="${c.hex}" stroke="rgb(59 42 60 / 0.28)" /><g transform="translate(4.8 4.8) scale(0.6)" fill="${INK}" stroke="${c.mark === 'ring' ? INK : 'none'}" opacity="0.72">${markPath(c.mark)}</g></svg>`;
}

// ---------------------------------------------------------------- ホーム
/** ホームの 絵: 雨上がりの 庭で 傘を さす 猫。草の かげから ねこが のぞく。小物・ゆれは CSS */
export function heroHtml(): string {
  return (
    `<div class="hero" role="img" aria-label="傘を さした 猫と、草の かげから のぞく ねこたちの 絵">` +
    `<div class="hero-sky"></div>` +
    artImg('face-orange', 'hero-face f1') +
    artImg('face-blue', 'hero-face f2') +
    artImg('face-cream', 'hero-face f3') +
    `<div class="hero-grass"></div>` +
    artImg('boots', 'hero-boots') +
    artImg('leaf1', 'hero-leaf l1') +
    artImg('leaf2', 'hero-leaf l2') +
    artImg('paw1', 'hero-paw p1') +
    artImg('paw2', 'hero-paw p2') +
    artImg('cat-umbrella', 'hero-cat') +
    `</div>`
  );
}

/** クリアの カード: 傘の 猫と、まわりに 散る 小物 */
export function clearHtml(): string {
  return (
    `<div class="clear-art" aria-hidden="true">` +
    artImg('umbrella', 'ca-item ca-umb') +
    artImg('leaf1', 'ca-item ca-leaf1') +
    artImg('leaf2', 'ca-item ca-leaf2') +
    artImg('boots', 'ca-item ca-boots') +
    artImg('cat-umbrella', 'msg-cat') +
    `</div>`
  );
}

// ---------------------------------------------------------------- ヘルプ・凡例の 絵
/** ヘルプ・凡例用の 絵（100×100 の 1 マス） */
export function pieceSvg(kind: string, cls = 'lg-svg'): string {
  const T = 100;
  const bg = (c = 3) => `<rect x="2" y="2" width="96" height="96" rx="16" fill="${COLORS[c]!.hex}" stroke="var(--edge,#4d7a40)" stroke-width="5" />`;
  let body = '';
  if (kind === 'cat') body = bg(5) + catCell(T, 2);
  else if (kind === 'x') body = bg(6) + xCell(T);
  else if (kind === 'area') body = `<rect x="2" y="2" width="46" height="46" rx="10" fill="${COLORS[0]!.hex}"/><rect x="52" y="2" width="46" height="46" rx="10" fill="${COLORS[2]!.hex}"/><rect x="2" y="52" width="46" height="46" rx="10" fill="${COLORS[5]!.hex}"/><rect x="52" y="52" width="46" height="46" rx="10" fill="${COLORS[8]!.hex}"/>${markSvg(0, 8, 8, 24, 0.7)}${markSvg(2, 58, 8, 24, 0.7)}${markSvg(5, 8, 58, 24, 0.7)}${markSvg(8, 58, 58, 24, 0.7)}`;
  return wrap(100, 100, body, cls);
}

interface Mini {
  w: number;
  h: number;
  rm: number[];
  colors: number[];
  cats: number[]; // ねこの マス
}
// あそびかたの 絵の 例（4×4）。ぜんぶ ルールどおり（エリアごとに 1 ひき、ねこは となりあわない）。
const EXAMPLE: Mini = {
  w: 4,
  h: 4,
  rm: [0, 0, 1, 1, 0, 0, 1, 1, 2, 2, 3, 3, 2, 2, 3, 3],
  colors: [0, 2, 5, 8],
  cats: [0, 3, 12, 15],
};
/** 小さな 盤の 絵（枠・エリア・ねこ・しるし） */
function miniBoard(m: Mini, s: number, x0: number, y0: number): string {
  let o = '';
  for (let i = 0; i < m.w * m.h; i++) {
    const r = Math.floor(i / m.w);
    const c = i % m.w;
    o += `<rect x="${x0 + c * s}" y="${y0 + r * s}" width="${s}" height="${s}" fill="${COLORS[m.colors[m.rm[i]!]!]!.hex}" />`;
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
  o += `<rect x="${x0}" y="${y0}" width="${m.w * s}" height="${m.h * s}" rx="${s * 0.15}" fill="none" stroke="var(--edge,#4d7a40)" stroke-width="${sw * 1.3}" />`;
  const seen = new Set<number>();
  m.rm.forEach((r, i) => {
    if (seen.has(r)) return;
    seen.add(r);
    o += markSvg(m.colors[r]!, x0 + (i % m.w) * s + s * 0.07, y0 + Math.floor(i / m.w) * s + s * 0.07, s * 0.26, 0.7);
  });
  for (const i of m.cats) o += `<g transform="translate(${x0 + (i % m.w) * s} ${y0 + Math.floor(i / m.w) * s})">${catCell(s, m.rm[i]!)}</g>`;
  return o;
}

/** あそびかた用: 4×4 の 小さな 例（エリアごとに ねこ 1 ひき） */
export function demoSvg(): string {
  const o = `<rect x="2" y="2" width="116" height="116" rx="14" fill="url(#mz-frame)" />${miniBoard(EXAMPLE, 26, 8, 8)}`;
  return `<svg viewBox="0 0 120 120" class="demo" aria-hidden="true">${o}</svg>`;
}
