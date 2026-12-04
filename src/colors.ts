// エリアの 色。1 面の 中で エリアごとに ちがう 色（と しるし）を 使う。
// ・色は 明るさが ちかい パステル 12 色（ねこの 顔と × が よめる）。となりあう エリアは 色が ちかく ならないように 割りあてる。
// ・色だけに たよらない ため、色ごとに きまった しるし（形）を エリアの 左上の マスと 一覧に そえる。
export interface RegColor {
  name: string; // 読みあげ・ヒント用
  hex: string;
  mark: 'circle' | 'triangle' | 'square' | 'diamond' | 'star' | 'plus' | 'pentagon' | 'hexagon' | 'tridown' | 'ring' | 'bars' | 'heart';
}
/** エリアの 色は「そのエリアに 入る ねこの かず」で きまる（0 ひき = はいいろ、1 = あか、2 = あお、3 = きいろ、4 = みどり、5 = むらさき）。エリアごとに ちがう 色は 使わない（2026-12-05 MZ-10）。 */
export const COUNT_COLOR = [11, 0, 7, 2, 4, 8];
export const colorOfCount = (n: number): number => COUNT_COLOR[Math.min(Math.max(n, 0), COUNT_COLOR.length - 1)]!;

export const COLORS: RegColor[] = [
  { name: 'あか', hex: '#f3a0a0', mark: 'circle' },
  { name: 'だいだい', hex: '#f6bb7e', mark: 'triangle' },
  { name: 'きいろ', hex: '#f4e27a', mark: 'square' },
  { name: 'きみどり', hex: '#c8e47c', mark: 'diamond' },
  { name: 'みどり', hex: '#86d49a', mark: 'star' },
  { name: 'みずいろ', hex: '#84d6d9', mark: 'plus' },
  { name: 'そらいろ', hex: '#8cc5f2', mark: 'pentagon' },
  { name: 'あお', hex: '#8f9bf5', mark: 'hexagon' },
  { name: 'むらさき', hex: '#cf9cf0', mark: 'tridown' },
  { name: 'もも', hex: '#f3a3d6', mark: 'ring' },
  { name: 'ちゃいろ', hex: '#d0ad8a', mark: 'bars' },
  { name: 'はいいろ', hex: '#c9ccd2', mark: 'heart' },
];

const lin = (c: number): number => {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
};
/** CIE L*a*b*（D65）と 相対輝度 Y */
export function labOf(hex: string): { L: number; a: number; b: number; Y: number } {
  const r = lin(parseInt(hex.slice(1, 3), 16));
  const g = lin(parseInt(hex.slice(3, 5), 16));
  const b = lin(parseInt(hex.slice(5, 7), 16));
  const X = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047;
  const Y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const Z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883;
  const f = (t: number): number => (t > 216 / 24389 ? Math.cbrt(t) : ((24389 / 27) * t + 16) / 116);
  const fx = f(X);
  const fy = f(Y);
  const fz = f(Z);
  return { L: 116 * fy - 16, a: 500 * (fx - fy), b: 200 * (fy - fz), Y };
}
const LABS = COLORS.map((c) => labOf(c.hex));
/** 色 i と j の 色の ちがい（CIE76 ΔE） */
export const deltaE = (i: number, j: number): number => Math.hypot(LABS[i]!.L - LABS[j]!.L, LABS[i]!.a - LABS[j]!.a, LABS[i]!.b - LABS[j]!.b);

/** たて・よこで ふれている エリアの 組 */
export function edgesOf(rm: number[], w: number): [number, number][] {
  const s = new Set<number>();
  const nR = Math.max(...rm) + 1;
  const h = rm.length / w;
  for (let i = 0; i < rm.length; i++) {
    const r = Math.floor(i / w);
    const c = i % w;
    if (c < w - 1 && rm[i] !== rm[i + 1]) s.add(Math.min(rm[i]!, rm[i + 1]!) * nR + Math.max(rm[i]!, rm[i + 1]!));
    if (r < h - 1 && rm[i] !== rm[i + w]) s.add(Math.min(rm[i]!, rm[i + w]!) * nR + Math.max(rm[i]!, rm[i + w]!));
  }
  return [...s].map((x) => [Math.floor(x / nR), x % nR] as [number, number]);
}

/** エリアごとの 色の 番号（0〜11）。同じ 面の エリアは ちがう 色。となりあう 組の 色の ちがいの 最小が 大きく なるように（決定的） */
export function colorsOf(rm: number[], w: number): number[] {
  const nR = Math.max(...rm) + 1;
  const edges = edgesOf(rm, w);
  const nbs: number[][] = Array.from({ length: nR }, () => []);
  for (const [a, b] of edges) {
    nbs[a]!.push(b);
    nbs[b]!.push(a);
  }
  // 費用: となりあう 組の ΔE の 小さい 順の 並びを 辞書式で くらべる（最小を 最優先）
  const score = (asg: number[]): number[] => edges.map(([a, b]) => deltaE(asg[a]!, asg[b]!)).sort((x, y) => x - y);
  const better = (x: number[], y: number[]): boolean => {
    for (let i = 0; i < Math.min(x.length, y.length); i++) if (Math.abs(x[i]! - y[i]!) > 1e-9) return x[i]! > y[i]!;
    return false;
  };
  const K = COLORS.length;
  // はじめ: 次数の 多い エリアから、すでに きまった となりと の ΔE の 最小が 最大の 色
  const order = Array.from({ length: nR }, (_, i) => i).sort((a, b) => nbs[b]!.length - nbs[a]!.length || a - b);
  const asg = new Array<number>(nR).fill(-1);
  const used = new Set<number>();
  for (const r of order) {
    let best = -1;
    let bv = -1;
    for (let c = 0; c < K; c++) {
      if (used.has(c) && used.size < K) continue;
      let m = 1e9;
      for (const q of nbs[r]!) if (asg[q]! >= 0) m = Math.min(m, deltaE(c, asg[q]!));
      if (m > bv) {
        bv = m;
        best = c;
      }
    }
    asg[r] = best;
    used.add(best);
  }
  // 山のぼり: 2 つの エリアの 色を 入れかえる / 使って いない 色に かえる（よく なる ときだけ）
  let cur = score(asg);
  for (let pass = 0; pass < 6; pass++) {
    let moved = false;
    for (let a = 0; a < nR; a++) {
      for (let b = a + 1; b < nR; b++) {
        const t = asg.slice();
        [t[a], t[b]] = [t[b]!, t[a]!];
        const s = score(t);
        if (better(s, cur)) {
          asg[a] = t[a]!;
          asg[b] = t[b]!;
          cur = s;
          moved = true;
        }
      }
      for (let c = 0; c < K; c++) {
        if (asg.includes(c)) continue;
        const t = asg.slice();
        t[a] = c;
        const s = score(t);
        if (better(s, cur)) {
          asg[a] = c;
          cur = s;
          moved = true;
        }
      }
    }
    if (!moved) break;
  }
  return asg;
}

/** しるしの 形（0〜24 の 正方形に 描く SVG の 中身）。色は currentColor ではなく 呼び出し側の fill に まかせる */
export function markPath(m: RegColor['mark']): string {
  const poly = (n: number, r: number, rot = -90): string =>
    Array.from({ length: n }, (_, i) => {
      const a = ((rot + (360 * i) / n) * Math.PI) / 180;
      return `${(12 + r * Math.cos(a)).toFixed(2)},${(12 + r * Math.sin(a)).toFixed(2)}`;
    }).join(' ');
  switch (m) {
    case 'circle':
      return '<circle cx="12" cy="12" r="7.5"/>';
    case 'ring':
      return '<circle cx="12" cy="12" r="6.2" fill="none" stroke-width="3.2"/>';
    case 'triangle':
      return `<polygon points="${poly(3, 9.5)}"/>`;
    case 'tridown':
      return `<polygon points="${poly(3, 9.5, 90)}"/>`;
    case 'square':
      return '<rect x="5" y="5" width="14" height="14" rx="1.5"/>';
    case 'diamond':
      return `<polygon points="${poly(4, 10)}"/>`;
    case 'star':
      return `<polygon points="${Array.from({ length: 10 }, (_, i) => {
        const a = ((-90 + 36 * i) * Math.PI) / 180;
        const r = i % 2 ? 4.4 : 10;
        return `${(12 + r * Math.cos(a)).toFixed(2)},${(12 + r * Math.sin(a)).toFixed(2)}`;
      }).join(' ')}"/>`;
    case 'plus':
      return '<path d="M9.4 3.5h5.2v5.9h5.9v5.2h-5.9v5.9H9.4v-5.9H3.5V9.4h5.9z"/>';
    case 'pentagon':
      return `<polygon points="${poly(5, 9.5)}"/>`;
    case 'hexagon':
      return `<polygon points="${poly(6, 9.5, 0)}"/>`;
    case 'bars':
      return '<rect x="4" y="5" width="16" height="3.6" rx="1.4"/><rect x="4" y="10.2" width="16" height="3.6" rx="1.4"/><rect x="4" y="15.4" width="16" height="3.6" rx="1.4"/>';
    case 'heart':
      return '<path d="M12 20.2C5 15 3.4 11.7 3.4 8.9A4.6 4.6 0 0 1 12 6.8a4.6 4.6 0 0 1 8.6 2.1c0 2.8-1.6 6.1-8.6 11.3z"/>';
  }
}
