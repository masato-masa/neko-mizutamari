// 面の 材料づくり（build-levels が 使う）。にわの 区切り → 正解（みず）→ 数字。
// 手順: あらい 区切りで はじめて、手筋で 解けるまで にわを 2 つに 割って いく（割ると 数字が ふえるので かならず 解ける 方向に 進む）。
import { lineOf, puzOf, type LevelDef } from '../src/logic.ts';

export interface Layout {
  w: number;
  h: number;
  rm: number[];
  sol: boolean[];
}
type Rnd = () => number;
const D4: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/** 長方形に 区切る（ギロチン分割）。areaMax より 大きければ かならず 割り、areaMin より 大きければ 確率 pSplit で 割る */
export function makeRooms(w: number, h: number, rnd: Rnd, areaMin: number, areaMax: number, pSplit: number): number[] {
  const rm = new Array<number>(w * h).fill(0);
  let nid = 0;
  const rec = (r0: number, r1: number, c0: number, c1: number): void => {
    const hh = r1 - r0 + 1;
    const ww = c1 - c0 + 1;
    const area = hh * ww;
    const must = area > areaMax;
    if ((!must && (area <= areaMin || rnd() > pSplit)) || area < 2) {
      const id = nid++;
      for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) rm[r * w + c] = id;
      return;
    }
    const byRow = hh > ww ? true : ww > hh ? false : rnd() < 0.5;
    if (byRow ? hh < 2 : ww < 2) {
      const id = nid++;
      for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) rm[r * w + c] = id;
      return;
    }
    if (byRow) {
      const cut = r0 + 1 + Math.floor(rnd() * (hh - 1));
      rec(r0, cut - 1, c0, c1);
      rec(cut, r1, c0, c1);
    } else {
      const cut = c0 + 1 + Math.floor(rnd() * (ww - 1));
      rec(r0, r1, c0, cut - 1);
      rec(r0, r1, cut, c1);
    }
  };
  rec(0, h - 1, 0, w - 1);
  return rm;
}

const connectedWhite = (w: number, h: number, black: boolean[]): boolean => {
  const N = w * h;
  let s = -1;
  let tot = 0;
  for (let i = 0; i < N; i++)
    if (!black[i]) {
      tot++;
      if (s < 0) s = i;
    }
  if (s < 0) return false;
  const seen = new Uint8Array(N);
  seen[s] = 1;
  const st = [s];
  let got = 0;
  while (st.length) {
    const c = st.pop()!;
    got++;
    const r = Math.floor(c / w);
    const cc = c % w;
    for (const [dr, dc] of D4) {
      const r2 = r + dr;
      const c2 = cc + dc;
      if (r2 < 0 || c2 < 0 || r2 >= h || c2 >= w) continue;
      const y = r2 * w + c2;
      if (!black[y] && !seen[y]) {
        seen[y] = 1;
        st.push(y);
      }
    }
  }
  return got === tot;
};
const hasBlackNb = (w: number, h: number, black: boolean[], i: number): boolean => {
  const r = Math.floor(i / w);
  const c = i % w;
  for (const [dr, dc] of D4) {
    const r2 = r + dr;
    const c2 = c + dc;
    if (r2 >= 0 && c2 >= 0 && r2 < h && c2 < w && black[r2 * w + c2]) return true;
  }
  return false;
};

/** 区切りに 対して 正解が ルールを みたすか（つらぬけない ルールを ふくむ） */
export function solOk(w: number, h: number, rm: number[], sol: boolean[], line: boolean): boolean {
  const def: LevelDef = { id: line ? '5-1' : '1-1', w, h, rm, k: [], sol: '', use: [] };
  const nR = Math.max(...rm) + 1;
  def.k = new Array<number>(nR).fill(0);
  const p = puzOf(def);
  for (const wn of p.win) if (!wn.some((i) => sol[i])) return false;
  return true;
}

/** つらぬく 窓に みずを 足して いく（いちばん 多くの 窓に 入る マスから）。できなければ false */
export function hitWindows(w: number, h: number, rm: number[], black: boolean[], rnd: Rnd): boolean {
  const nR = Math.max(...rm) + 1;
  const def: LevelDef = { id: '5-1', w, h, rm, k: new Array<number>(nR).fill(0), sol: '', use: [] };
  const p = puzOf(def);
  for (let guard = 0; guard < 200; guard++) {
    const bad = p.win.filter((wn) => !wn.some((i) => black[i]));
    if (!bad.length) return true;
    const score = new Map<number, number>();
    for (const wn of bad) for (const i of wn) score.set(i, (score.get(i) ?? 0) + 1);
    const cs = [...score.keys()].filter((i) => !hasBlackNb(w, h, black, i)).sort((a, b) => score.get(b)! - score.get(a)! + (rnd() - 0.5) * 1.5);
    let done = false;
    for (const i of cs) {
      black[i] = true;
      if (connectedWhite(w, h, black)) {
        done = true;
        break;
      }
      black[i] = false;
    }
    if (!done) {
      // どこにも 置けない: 窓の まわりの みずを ひとつ はずして やりなおす
      const wn = bad[Math.floor(rnd() * bad.length)]!;
      const nbs: number[] = [];
      for (const i of wn)
        for (let d = 0; d < 4; d++) {
          const y = p.nb[i * 4 + d]!;
          if (y >= 0 && black[y]) nbs.push(y);
        }
      if (!nbs.length) return false;
      black[nbs[Math.floor(rnd() * nbs.length)]!] = false;
    }
  }
  return false;
}

/** 正解を つくる。みずは ふれず、かわいたは つながる。line なら つらぬく 窓に みずを 足す。 */
export function makeSol(w: number, h: number, rm: number[], rnd: Rnd, density: number, line: boolean): boolean[] | null {
  const N = w * h;
  for (let attempt = 0; attempt < 8; attempt++) {
    const black = new Array<boolean>(N).fill(false);
    if (line) {
      if (!hitWindows(w, h, rm, black, rnd)) continue;
      fillSol(w, h, black, rnd, density);
      return black;
    }
    fillSol(w, h, black, rnd, density);
    return black;
  }
  return null;
}

/** みずが すくなければ、ふれない かぎり ランダムに 足す */
export function fillSol(w: number, h: number, black: boolean[], rnd: Rnd, density: number): void {
  const N = w * h;
  let cnt = black.filter(Boolean).length;
  const order = Array.from({ length: N }, (_, i) => i).sort(() => rnd() - 0.5);
  for (const i of order) {
    if (cnt >= Math.round(N * density)) break;
    if (black[i] || hasBlackNb(w, h, black, i)) continue;
    black[i] = true;
    if (!connectedWhite(w, h, black)) black[i] = false;
    else cnt++;
  }
}

export const countsOf = (rm: number[], sol: boolean[]): number[] => {
  const nR = Math.max(...rm) + 1;
  const k = new Array<number>(nR).fill(0);
  rm.forEach((r, i) => {
    if (sol[i]) k[r]!++;
  });
  return k;
};

/** にわ r を 2 つに 割る（長方形の まま）。割れなければ null。新しい 部屋の 番号は 末尾。 */
export function splitRoom(w: number, rm: number[], r: number, rnd: Rnd): number[] | null {
  const cells: number[] = [];
  rm.forEach((x, i) => {
    if (x === r) cells.push(i);
  });
  let r0 = 1e9;
  let r1 = -1;
  let c0 = 1e9;
  let c1 = -1;
  for (const i of cells) {
    const rr = Math.floor(i / w);
    const cc = i % w;
    r0 = Math.min(r0, rr);
    r1 = Math.max(r1, rr);
    c0 = Math.min(c0, cc);
    c1 = Math.max(c1, cc);
  }
  const hh = r1 - r0 + 1;
  const ww = c1 - c0 + 1;
  const opts: ['r' | 'c', number][] = [];
  for (let q = 1; q < hh; q++) opts.push(['r', q]);
  for (let q = 1; q < ww; q++) opts.push(['c', q]);
  if (!opts.length) return null;
  const [dir, q] = opts[Math.floor(rnd() * opts.length)]!;
  const nid = Math.max(...rm) + 1;
  const out = rm.slice();
  for (const i of cells) {
    const rr = Math.floor(i / w);
    const cc = i % w;
    if (dir === 'r' ? rr >= r0 + q : cc >= c0 + q) out[i] = nid;
  }
  return out;
}

export { lineOf };

/** くっつけると 長方形に なる となりあう にわの 組（a < b） */
export function mergeable(w: number, rm: number[]): [number, number][] {
  const nR = Math.max(...rm) + 1;
  const r0 = new Array<number>(nR).fill(1e9);
  const r1 = new Array<number>(nR).fill(-1);
  const c0 = new Array<number>(nR).fill(1e9);
  const c1 = new Array<number>(nR).fill(-1);
  rm.forEach((r, i) => {
    const rr = Math.floor(i / w);
    const cc = i % w;
    r0[r] = Math.min(r0[r]!, rr);
    r1[r] = Math.max(r1[r]!, rr);
    c0[r] = Math.min(c0[r]!, cc);
    c1[r] = Math.max(c1[r]!, cc);
  });
  const out: [number, number][] = [];
  for (let a = 0; a < nR; a++)
    for (let b = a + 1; b < nR; b++) {
      if (r0[a] === r0[b] && r1[a] === r1[b] && (c1[a]! + 1 === c0[b] || c1[b]! + 1 === c0[a])) out.push([a, b]);
      else if (c0[a] === c0[b] && c1[a] === c1[b] && (r1[a]! + 1 === r0[b] || r1[b]! + 1 === r0[a])) out.push([a, b]);
    }
  return out;
}
/** b を a に くっつけて 番号を つめる */
export function mergeRooms(rm: number[], a: number, b: number): number[] {
  return rm.map((r) => {
    const x = r === b ? a : r;
    return x > b ? x - 1 : x;
  });
}
