// 候補 1 つを 作る（build-levels と 試験用の スクリプトが 共有）。
import { LINE_WORLD, R, humanSolve, levelAllow, puzOf, randomLog10, type LevelDef } from '../src/logic.ts';
import { countsOf, hitWindows, makeRooms, makeSol, mergeRooms, mergeable, solOk, splitRoom } from './gen-core.ts';
import type { Plan } from './plan.ts';

export interface Cand {
  def: LevelDef;
  odds: number;
  nClue: number;
}
export const why: Record<string, number> = {};
const no = (k: string): null => {
  why[k] = (why[k] ?? 0) + 1;
  return null;
};
const shuffle = <T>(a: T[], rnd: () => number): T[] => {
  for (let k = a.length - 1; k > 0; k--) {
    const q = Math.floor(rnd() * (k + 1));
    [a[k], a[q]] = [a[q]!, a[k]!];
  }
  return a;
};

export function attempt(w: number, j: number, pl: Plan, rnd: () => number): Cand | null {
  const [W, H] = pl.sizes[j]!;
  const N = W * H;
  const line = w >= LINE_WORLD;
  const allow = levelAllow(w, j);
  const cheap = allow & ~(1 << R.TRY) & ~(1 << R.CASE);
  const need = pl.need[j];
  let rm = makeRooms(W, H, rnd, pl.areaMin, pl.areaMax, pl.pSplit);
  // W1〜W4（hiMerge）: みずの 割合を 候補ごとに ふって、0 や 少ない にわが ふえる（大きな にわが 解ける）ものも 集める。えらぶのは combine の 重み
  const dens = pl.hiMerge ? 0.14 + rnd() * 0.16 : pl.density;
  let sol = makeSol(W, H, rm, rnd, dens, line);
  if (!sol) return no('sol');
  let solStr = sol.map((b) => (b ? '#' : '.')).join('');
  const id = `${w + 1}-${j + 1}`;
  const mk = (rm2: number[], k: number[]): LevelDef => ({ id, w: W, h: H, rm: rm2, k, sol: solStr, use: [] });
  let k = countsOf(rm, sol);
  let solved = false;
  for (let step = 0; step < 80; step++) {
    const p = puzOf(mk(rm, k));
    const hs = humanSolve(p, cheap);
    if (hs.solved) {
      solved = true;
      break;
    }
    // 解けるまで 手がかりの すくない にわを 割る（まだの マスが 多い 順）
    const un = new Map<number, number>();
    hs.val.forEach((v, i) => {
      if (v === 0) un.set(rm[i]!, (un.get(rm[i]!) ?? 0) + 1);
    });
    const rooms = shuffle([...un.keys()], rnd).sort((a, b) => un.get(b)! - un.get(a)!);
    let done = false;
    for (const r of rooms) {
      for (let t = 0; t < 8 && !done; t++) {
        const rm2 = splitRoom(W, rm, r, rnd);
        if (!rm2) break;
        if (line && !solOk(W, H, rm2, sol, true)) {
          const s2 = sol.slice();
          if (!hitWindows(W, H, rm2, s2, rnd)) continue;
          sol = s2;
          solStr = sol.map((b) => (b ? '#' : '.')).join('');
        }
        rm = rm2;
        k = countsOf(rm, sol);
        done = true;
      }
      if (done) break;
    }
    if (!done) return no('split');
  }
  if (!solved) return no('refine');
  // へらせる だけ へらす: にわを くっつける → 数字を かくす（解ける かぎり）
  const reduce = (al: number): void => {
    for (let pass = 0; pass < (pl.hiMerge ? 4 : 2); pass++) {
      const prs = shuffle(mergeable(W, rm), rnd);
      let cur = rm;
      let ck = k;
      // 番号が ずれるので 1 つ 成功したら 作り直す
      for (let guard = 0; guard < 40; guard++) {
        const list = shuffle(mergeable(W, cur), rnd);
        let hit = false;
        for (const [a, b] of list) {
          if (rnd() > pl.pMerge) continue;
          const rm2 = mergeRooms(cur, a, b);
          if (line && !solOk(W, H, rm2, sol, true)) continue;
          const k2 = ck.filter((_, r) => r !== b);
          k2[a] = (ck[a]! < 0 ? 0 : ck[a]!) + (ck[b]! < 0 ? 0 : ck[b]!);
          if (ck[a]! < 0 || ck[b]! < 0) k2[a] = -1;
          // 数字の ない にわとも くっつけて よい（大きな にわを 好む: pl.hiMerge）。くっつけた にわは 数字なし
          if (k2[a]! < 0 && !pl.hiMerge) continue;
          if (humanSolve(puzOf(mk(rm2, k2)), al).solved) {
            cur = rm2;
            ck = k2;
            hit = true;
            break;
          }
        }
        if (!hit) break;
      }
      void prs;
      rm = cur;
      k = ck;
      const order = shuffle(k.map((_, r) => r), rnd);
      for (const r of order) {
        if (k[r]! < 0 || rnd() > pl.pHide) continue;
        const keep = k[r]!;
        k[r] = -1;
        if (!humanSolve(puzOf(mk(rm, k)), al).solved) k[r] = keep;
      }
    }
  };
  // その 面で ならう 手筋 X が ひつよう になるように: X なしで へらせる だけ へらして から、X ありで さらに へらす
  if (need !== undefined) reduce(allow & ~(1 << need));
  reduce(allow);
  let def = mk(rm, k);
  const p = puzOf(def);
  const hs = humanSolve(p, allow);
  if (!hs.solved) return no('unsolved');
  if (need !== undefined) {
    if ((hs.used[need] ?? 0) < 1 || humanSolve(p, allow, new Set([need])).solved) return no('need');
  }
  def = { ...def, use: Object.keys(hs.used).map(Number).sort((a, b) => a - b) };
  return { def, odds: randomLog10(p), nClue: k.filter((x) => x >= 0).length };
}
