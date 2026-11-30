// 絵はすべてコード製の SVG（画像ファイルは持たない）。
// 地面 = あたたかい 色の 土。にわは 太い 線で 区切る。みずたまり = 青い しずく型の 水。かわいた しるし = 肉球。数字 = 猫の 顔（にわの 左上）。

export const INK = '#3b2a3c';
export const GROUND = ['#f7efd6', '#f0e8cc', '#f4ecd2'];
export const EDGE = '#7a5c43';
const CAT_COLORS = ['#fff6e6', '#f6c88a', '#e6e1ee', '#d9c2a3'];
const PUD = '#8fd0ee';
const PUD_EDGE = '#4a98c2';
const wrap = (w: number, h: number, body: string, cls = ''): string => `<svg viewBox="0 0 ${w} ${h}" aria-hidden="true" class="${cls}">${body}</svg>`;

/** みずたまり 1 マス（0,0 〜 t,t）。bad = ルールに あわない（赤み） */
export function puddleCell(t: number, bad = false): string {
  const cx = t / 2;
  const cy = t * 0.54;
  const rx = t * 0.36;
  const ry = t * 0.3;
  const edge = bad ? '#c4553e' : PUD_EDGE;
  const sw = Math.max(1.2, t * 0.06);
  // ゆるい 丸みの ある 水の かたち
  const d = `M${cx - rx} ${cy} C${cx - rx} ${cy - ry * 1.15} ${cx - rx * 0.35} ${cy - ry * 1.05} ${cx} ${cy - ry} C${cx + rx * 0.5} ${cy - ry * 1.1} ${cx + rx} ${cy - ry * 0.7} ${cx + rx} ${cy} C${cx + rx} ${cy + ry * 1.05} ${cx + rx * 0.3} ${cy + ry} ${cx} ${cy + ry} C${cx - rx * 0.6} ${cy + ry * 1.1} ${cx - rx} ${cy + ry * 0.8} ${cx - rx} ${cy} Z`;
  return (
    `<path d="${d}" fill="${bad ? '#f4c3b6' : PUD}" stroke="${edge}" stroke-width="${sw}" stroke-linejoin="round" />` +
    `<ellipse cx="${cx - rx * 0.38}" cy="${cy - ry * 0.4}" rx="${rx * 0.26}" ry="${ry * 0.17}" fill="#fff" fill-opacity="0.8" transform="rotate(-24 ${cx - rx * 0.38} ${cy - ry * 0.4})" />` +
    `<path d="M${cx + rx * 0.05} ${cy + ry * 0.35} q${rx * 0.22} ${-ry * 0.2} ${rx * 0.44} 0" fill="none" stroke="${bad ? '#c4553e' : '#5fa9cf'}" stroke-width="${Math.max(1, t * 0.045)}" stroke-linecap="round" />`
  );
}

/** かわいたの しるし: 小さな 肉球 */
export function pawCell(t: number, color = '#c9b58b', bad = false): string {
  const cx = t / 2;
  const cy = t / 2;
  const col = bad ? '#d9705a' : color;
  const pad = t * 0.13;
  const toe = t * 0.06;
  return (
    `<ellipse cx="${cx}" cy="${cy + t * 0.07}" rx="${pad}" ry="${pad * 0.85}" fill="${col}" />` +
    [[-0.16, -0.06], [-0.055, -0.15], [0.055, -0.15], [0.16, -0.06]].map(([dx, dy]) => `<circle cx="${cx + t * dx!}" cy="${cy + t * dy!}" r="${toe}" fill="${col}" />`).join('')
  );
}

/** 猫の 顔の 数字（にわの 左上の すみ）。state: done = そろった（金）/ over = 多すぎ・たりない */
export function roomCat(t: number, label: string, variant: number, state: 'normal' | 'done' | 'over' = 'normal'): string {
  const col = state === 'done' ? '#ffe39a' : CAT_COLORS[variant % CAT_COLORS.length]!;
  const stroke = state === 'over' ? '#c4553e' : state === 'done' ? '#b98a1e' : '#7a6a58';
  const s = t * 0.27;
  const cx = t * 0.31;
  const cy = t * 0.35;
  const sw = Math.max(1, t * 0.045);
  let o = `<path d="M${cx - s * 0.98} ${cy - s * 0.1} L${cx - s * 0.86} ${cy - s * 1.2} L${cx - s * 0.1} ${cy - s * 0.78} Z M${cx + s * 0.98} ${cy - s * 0.1} L${cx + s * 0.86} ${cy - s * 1.2} L${cx + s * 0.1} ${cy - s * 0.78} Z" fill="${col}" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round" />`;
  o += `<circle cx="${cx}" cy="${cy}" r="${s}" fill="${col}" stroke="${stroke}" stroke-width="${sw}" />`;
  o += `<text x="${cx}" y="${cy + s * 0.07}" text-anchor="middle" dominant-baseline="central" font-size="${t * 0.4}" font-weight="800" fill="${state === 'over' ? '#c4553e' : INK}">${label}</text>`;
  return o;
}

/** ヘルプ・凡例用の 絵（100×100 の 1 マス） */
export function pieceSvg(kind: string, cls = 'lg-svg'): string {
  const T = 100;
  const bg = `<rect x="2" y="2" width="96" height="96" rx="16" fill="${GROUND[0]}" stroke="${EDGE}" stroke-width="5" />`;
  let body = '';
  if (kind === 'puddle') body = bg + puddleCell(T);
  else if (kind === 'paw') body = bg + pawCell(T, '#b8a077');
  else if (kind === 'clue') body = bg + `<g transform="translate(19 15)">${roomCat(T, '2', 0)}</g>`;
  else if (kind === 'room') body = `<rect x="2" y="2" width="96" height="96" rx="16" fill="${GROUND[0]}" /><path d="M50 4 V96 M4 50 H96" stroke="${EDGE}" stroke-width="5" stroke-linecap="round" /><rect x="3" y="3" width="94" height="94" rx="15" fill="none" stroke="${EDGE}" stroke-width="6" />`;
  return wrap(100, 100, body, cls);
}

interface Mini {
  w: number;
  h: number;
  rm: number[];
  k: number[];
  sol: number[]; // みずの マス
}
// あそびかたと ホームの 絵の 例（4×4）。ぜんぶ ルールどおり。
const EXAMPLE: Mini = {
  w: 4,
  h: 4,
  rm: [0, 0, 1, 1, 0, 0, 1, 1, 2, 2, 3, 3, 2, 2, 3, 3],
  k: [1, 1, 1, 1],
  sol: [5, 7, 12, 14],
};
const HERO: Mini = {
  w: 5,
  h: 5,
  rm: [0, 0, 0, 1, 1, 0, 0, 0, 1, 1, 2, 2, 3, 3, 3, 2, 2, 3, 3, 3, 4, 4, 4, 5, 5],
  k: [1, 1, 1, 2, 1, 1],
  sol: [1, 4, 11, 13, 17, 21, 24],
};
/** 小さな 盤の 絵（枠・にわ・みず・数字） */
function miniBoard(m: Mini, s: number, x0: number, y0: number, pud: boolean, cats: boolean): string {
  let o = '';
  for (let i = 0; i < m.w * m.h; i++) {
    const r = Math.floor(i / m.w);
    const c = i % m.w;
    o += `<rect x="${x0 + c * s}" y="${y0 + r * s}" width="${s}" height="${s}" fill="${GROUND[m.rm[i]! % 3]}" />`;
  }
  const sw = Math.max(1.4, s * 0.09);
  for (let i = 0; i < m.w * m.h; i++) {
    const r = Math.floor(i / m.w);
    const c = i % m.w;
    if (c < m.w - 1 && m.rm[i] !== m.rm[i + 1]) o += `<path d="M${x0 + (c + 1) * s} ${y0 + r * s} v${s}" stroke="${EDGE}" stroke-width="${sw}" stroke-linecap="round" />`;
    if (r < m.h - 1 && m.rm[i] !== m.rm[i + m.w]) o += `<path d="M${x0 + c * s} ${y0 + (r + 1) * s} h${s}" stroke="${EDGE}" stroke-width="${sw}" stroke-linecap="round" />`;
  }
  o += `<rect x="${x0}" y="${y0}" width="${m.w * s}" height="${m.h * s}" rx="${s * 0.15}" fill="none" stroke="${EDGE}" stroke-width="${sw * 1.4}" />`;
  if (pud) for (const i of m.sol) o += `<g transform="translate(${x0 + (i % m.w) * s} ${y0 + Math.floor(i / m.w) * s})">${puddleCell(s)}</g>`;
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
  const o = `<rect x="2" y="2" width="116" height="116" rx="12" fill="#e7d9b8" />${miniBoard(EXAMPLE, s, 8, 8, true, true)}`;
  return `<svg viewBox="0 0 120 120" class="demo" aria-hidden="true">${o}</svg>`;
}

/** アプリアイコン: にわと みずたまり と 猫 */
export function iconSvg(): string {
  let o = `<rect width="100" height="100" fill="#f6f5ef" />`;
  o += `<rect x="6" y="6" width="88" height="88" rx="18" fill="#e7d9b8" />`;
  o += miniBoard(EXAMPLE, 20, 10, 10, true, false);
  o += `<g transform="translate(10 10)">${roomCat(20, '1', 0)}</g>`;
  o += `<g transform="translate(50 10)">${roomCat(20, '1', 1)}</g>`;
  return o;
}

/** ホームの 絵: ゆらゆら する 4×4 の にわ。猫が みずたまりを のぞく（CSS） */
export function heroHtml(): string {
  const s = 54;
  let o = `<rect x="6" y="6" width="288" height="288" rx="26" fill="#e7d9b8" stroke="#cdb98f" stroke-width="6" />`;
  const x0 = (300 - 5 * s) / 2;
  o += `<g class="hero-tw">${miniBoard(HERO, s, x0, x0, true, true)}</g>`;
  return `<div class="hero" role="img" aria-label="にわと みずたまりと 猫の 絵"><svg class="hero-svg" viewBox="0 0 300 300">${o}</svg></div>`;
}
