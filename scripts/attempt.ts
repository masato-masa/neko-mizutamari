// 候補 1 つを 作る（build-levels と 試験用の スクリプトが 共有）。
import { BASE_RULES, humanSolve, levelAllow, puzOf, randomLog10, type LevelDef } from '../src/logic.ts';
import { countsOf, growRegions, makeCats, mergeRegions, mergeable, shuffle, splitRegion } from './gen-core.ts';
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

export function attempt(w: number, j: number, pl: Plan, rnd: () => number): Cand | null {
  const n = pl.sizes[j]!;
  const N = n * n;
  const allow = levelAllow(w, j);
  const cheap = allow & BASE_RULES;
  const need = pl.need[j]; // 必須（なければ 解けない）
  const want = need ?? pl.need[0] ?? pl.prefer; // 好み（なるべく 使う 面に する。できなくても 捨てない）
  const K = Math.max(3, Math.round(N * pl.density + (rnd() - 0.5) * 2));
  const sol = makeCats(n, rnd, K);
  if (!sol) return no('cats');
  const solStr = sol.map((b) => (b ? '#' : '.')).join('');
  const id = `${w + 1}-${j + 1}`;
  const mk = (rm: number[]): LevelDef => ({ id, w: n, h: n, rm, k: countsOf(rm, sol), sol: solStr, use: [] });
  // あらい エリアで はじめ、手筋で 解けるまで エリアを 割る（まだの マスが 多い エリアから。割ると 数が ふえる ので かならず 解ける 方向）
  let rm = growRegions(n, rnd, Math.max(3, Math.round(N / pl.seedArea)));
  let solved = false;
  for (let step = 0; step < 120; step++) {
    const hs = humanSolve(puzOf(mk(rm)), cheap);
    if (hs.solved) {
      solved = true;
      break;
    }
    const un = new Map<number, number>();
    hs.val.forEach((v, i) => {
      if (v === 0) un.set(rm[i]!, (un.get(rm[i]!) ?? 0) + 1);
    });
    const regs = shuffle([...un.keys()], rnd).sort((a, b) => un.get(b)! - un.get(a)!);
    let done = false;
    for (const r of regs) {
      for (let t = 0; t < 6 && !done; t++) {
        const rm2 = splitRegion(n, rm, r, rnd);
        if (rm2) {
          rm = rm2;
          done = true;
        }
      }
      if (done) break;
    }
    if (!done) return no('split');
  }
  if (!solved) return no('refine');
  // へらせる だけ へらす: エリアを くっつける（解ける かぎり。ねこ 0 の エリアは 先に 消しに いく）
  let spent = 0;
  const reduce = (al: number): void => {
    for (let guard = 0; guard < 80 && spent < pl.budget; guard++) {
      const k0 = countsOf(rm, sol);
      const size = new Array<number>(k0.length).fill(0);
      rm.forEach((r) => size[r]!++);
      const list = shuffle(mergeable(n, rm), rnd).sort((a, b) => Number(k0[b[0]] === 0 || k0[b[1]] === 0) - Number(k0[a[0]] === 0 || k0[a[1]] === 0));
      let hit = false;
      for (const [a, b] of list) {
        if (spent >= pl.budget) break;
        if (k0[a]! + k0[b]! > pl.maxK || size[a]! + size[b]! > pl.areaMax) continue;
        if (rnd() > pl.pMerge && k0[a] !== 0 && k0[b] !== 0) continue;
        const rm2 = mergeRegions(rm, a, b);
        spent++;
        if (humanSolve(puzOf(mk(rm2)), al).solved) {
          rm = rm2;
          hit = true;
          break;
        }
      }
      if (!hit) break;
    }
  };
  // その 面で ならう 手筋 X が ひつよう になるように: X なしで へらせる だけ へらして から、
  // 「X ありなら 解けるが X なしでは 解けない」くっつけかたを 先に 1 つ 探し、そのあと X ありで さらに へらす
  if (want !== undefined) {
    const less = allow & ~(1 << want);
    reduce(less);
    const list = shuffle(mergeable(n, rm), rnd);
    const k0 = countsOf(rm, sol);
    const size = new Array<number>(k0.length).fill(0);
    rm.forEach((r) => size[r]!++);
    for (const [a, b] of list) {
      if (spent >= pl.budget * 2) break;
      if (k0[a]! + k0[b]! > pl.maxK || size[a]! + size[b]! > pl.areaMax) continue;
      const rm2 = mergeRegions(rm, a, b);
      const p2 = puzOf(mk(rm2));
      spent++;
      if (!humanSolve(p2, less).solved && humanSolve(p2, allow).solved) {
        rm = rm2;
        break;
      }
    }
  }
  reduce(allow);
  let def = mk(rm);
  if (def.k.filter((x) => x === 0).length > pl.maxZero) return no('zero');
  if (def.k.length > pl.maxR) return no('maxR');
  if (def.k.length < 3) return no('minR');
  const p = puzOf(def);
  const hs = humanSolve(p, allow);
  if (!hs.solved) return no('unsolved');
  if (need !== undefined) {
    if ((hs.used[need] ?? 0) < 1 || humanSolve(p, allow, new Set([need])).solved) return no('need');
  }
  def = { ...def, use: Object.keys(hs.used).map(Number).sort((a, b) => a - b) };
  return { def, odds: randomLog10(p), nClue: def.k.length };
}
