import { R } from '../src/logic.ts';

// 盤の 大きさは 100 面を 通して 小さく ならない（ワールドの 境目で 戻さない）。
// 面の 設計図（build-levels と audit が 共有）。 1 ワールド = 10 面（10 ワールドで 100 面）。盤は 正方形（n×n）。
export interface Plan {
  sizes: number[]; // 盤の 大きさ n（面ごと）
  need: Record<number, number>; // 面（0 始まり）→ その 面で なければ 解けない 手筋
  density: number; // ねこの 数 = 盤の マス × この 割合（ねらい）
  seedArea: number; // はじめの エリアの 平均の 大きさ（マス）。これより 小さく 割る
  areaMax: number; // くっつけた エリアの 最大の 大きさ（マス）
  maxK: number; // 1 エリアの ねこの 最大
  maxR: number; // エリアの 数の 上限（色の 数）
  maxZero: number; // ねこ 0 ひきの エリアの 数の 上限
  pMerge: number; // エリアを くっつける ことを 試す 確率
  K: number; // 候補を 集める 数
  tries: number; // 試す 回数の 上限
  budget: number; // くっつけ 試行（解けるか 調べる 回数）の 上限
  prefer?: number; // 必須では ないが なるべく 使う 手筋（need の ない ワールド用）
}
const base = { density: 0.2, seedArea: 4, areaMax: 20, maxK: 4, maxR: 12, maxZero: 2, pMerge: 0.9, K: 150, tries: 12000, budget: 400 };
const deep = { ...base, K: 200, tries: 16000, budget: 500 };
export const PLAN: Plan[] = [
  { ...base, maxZero: 0, sizes: [6, 6, 6, 6, 6, 6, 6, 7, 7, 7], need: { 0: R.ADJ } },
  { ...base, maxZero: 0, sizes: [7, 7, 7, 7, 7, 7, 7, 7, 7, 7], need: { 0: R.CAP } },
  { ...base, sizes: [7, 7, 7, 7, 7, 8, 8, 8, 8, 8], need: { 0: R.COMMON } },
  { ...base, sizes: [8, 8, 8, 8, 8, 8, 8, 8, 8, 8], need: { 0: R.PAIR } },
  { ...deep, sizes: [8, 8, 8, 8, 8, 8, 8, 8, 8, 8], need: { 0: R.TRY } },
  { ...deep, sizes: [8, 8, 8, 9, 9, 9, 9, 9, 9, 9], need: { 0: R.POS } },
  { ...deep, density: 0.21, areaMax: 22, maxK: 5, sizes: [9, 9, 9, 9, 9, 9, 9, 9, 9, 9], need: {}, prefer: R.TRY },
  { ...deep, density: 0.22, areaMax: 24, maxK: 5, sizes: [9, 9, 9, 9, 9, 9, 9, 9, 9, 9], need: {}, prefer: R.POS },
  { ...deep, density: 0.23, areaMax: 26, maxK: 5, sizes: [9, 9, 9, 9, 9, 9, 9, 9, 9, 9], need: {}, prefer: R.POS },
  { ...deep, density: 0.24, areaMax: 28, maxK: 5, sizes: [9, 9, 9, 9, 9, 9, 9, 9, 9, 9], need: {}, prefer: R.POS },
];
