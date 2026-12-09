// 面の 仕上げ: となりあう エリアが 同じ 数（= 同じ 色）に ならない ように、マスを となりの エリアへ 移して 整える（2026-12-09）。
// 色は「エリアの ねこの 数」で 決まるので、同じ 数の エリアが 接して いると 色が くっついて 境が 見えない。
// ねこの 位置（正解）は 動かさず、エリアの 境だけを 動かす。動かした あとも 手筋だけで 解けて（= 唯一解）、
// その 面の 条件（必須の 手筋・ねこ 0 の エリアの 数・大きさ）を 満たす ものだけ 受け入れる。
import { humanSolve, puzOf, type LevelDef } from '../src/logic.ts';
import { countsOf, mergeRegions, mergeable, moves, shuffle } from './gen-core.ts';
import type { Plan } from './plan.ts';

/** 色が 同じ（= ねこの 数が 同じ）で 接している エリアの 組の 数 */
export function sameAdj(def: Pick<LevelDef, 'w' | 'h' | 'rm' | 'k'>): number {
  const { w, h, rm, k } = def;
  const s = new Set<number>();
  const nR = k.length;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const a = rm[y * w + x]!;
      if (x + 1 < w) {
        const b = rm[y * w + x + 1]!;
        if (a !== b && k[a] === k[b]) s.add(Math.min(a, b) * nR + Math.max(a, b));
      }
      if (y + 1 < h) {
        const b = rm[(y + 1) * w + x]!;
        if (a !== b && k[a] === k[b]) s.add(Math.min(a, b) * nR + Math.max(a, b));
      }
    }
  return s.size;
}

/** 戻り値: いちばん 同じ 色の 接触が 少なく なった 面（動かせなければ 元の 面）。 */
export function tidy(def: LevelDef, allow: number, need: number | undefined, pl: Plan, rnd: () => number, maxIter = 5000, maxMs = 15000): LevelDef {
  const n = def.w;
  const sol = def.sol.split('').map((c) => c === '#');
  let rm = def.rm.slice();
  const mk = (r: number[]): LevelDef => ({ ...def, rm: r, k: countsOf(r, sol) });
  let cur = mk(rm);
  let f = sameAdj(cur);
  let best = f;
  let bestDef: LevelDef = cur;
  const t0 = Date.now();
  for (let it = 0; it < maxIter && best > 0 && Date.now() - t0 < maxMs; it++) {
    const ms = shuffle(moves(n, rm, sol), rnd);
    const cand: number[][] = [];
    // 同じ 数の エリアどうしを くっつける 手（色が 同じ なら 1 つの エリアに して 境を 消す）
    const k0 = countsOf(rm, sol);
    const same = shuffle(mergeable(n, rm).filter(([a, b]) => k0[a] === k0[b]), rnd);
    if (same.length && rnd() < 0.35) cand.push(mergeRegions(rm, same[0]![0], same[0]![1]));
    for (const [c, t] of ms.slice(0, 60)) {
      const rm2 = rm.slice();
      rm2[c] = t;
      cand.push(rm2);
    }
    let moved = false;
    for (const rm2 of cand) {
      const d2 = mk(rm2);
      if (d2.k.some((x) => x > pl.maxK) || d2.k.filter((x) => x === 0).length > pl.maxZero) continue;
      const size = new Array<number>(d2.k.length).fill(0);
      rm2.forEach((r) => size[r]!++);
      if (size.some((x) => x > pl.areaMax || x < 1)) continue;
      const f2 = sameAdj(d2);
      if (f2 > f && rnd() > Math.exp(-(f2 - f) / 0.7)) continue;
      if (f2 === f && rnd() < 0.3) continue;
      const p = puzOf(d2);
      const hs = humanSolve(p, allow);
      if (!hs.solved) continue;
      if (need !== undefined && ((hs.used[need] ?? 0) < 1 || humanSolve(p, allow, new Set([need])).solved)) continue;
      rm = rm2;
      if (f2 < best) {
        best = f2;
        bestDef = { ...d2, use: Object.keys(hs.used).map(Number).sort((a, b) => a - b) };
      }
      cur = { ...d2, use: Object.keys(hs.used).map(Number).sort((a, b) => a - b) };
      f = f2;
      moved = true;
      break;
    }
  }
  return bestDef;
}
