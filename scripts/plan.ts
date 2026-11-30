import { R } from '../src/logic.ts';

// 面の 設計図（build-levels と audit が 共有）。 1 ワールド = 5 面。
export interface Plan {
  sizes: [number, number][]; // 盤の 大きさ（幅, 高さ）（面ごと）
  need: Record<number, number>; // 面（0 始まり）→ その 面で なければ 解けない 手筋
  areaMin: number; // にわの はじめの 区切り: これより 小さければ 割らない
  areaMax: number; // これより 大きければ かならず 割る
  pSplit: number; // その あいだは この 確率で 割る
  density: number; // 正解の みずの 割合の ねらい
  pMerge: number; // にわを くっつける ことを 試す 確率
  pHide: number; // 数字を かくす ことを 試す 確率
  ramp?: number[]; // 前の 面より どれだけ 難しく したいか（面ごと、重み。条件では ない）
  oddsT?: number[]; // でたらめ成功率の ねらい（面ごと、log10。重み）
  hiMerge?: boolean; // 数字の ない にわとも くっつける（大きな にわを 好む。W1〜W4）
  K: number; // 候補を 集める 数
  Kface?: Record<number, number>; // 面（0 始まり）ごとの 上書き（ヒントが 手筋で 進めなく なる 候補が 多い 面は 多めに 集める）
  tries: number; // 試す 回数の 上限
}
export const PLAN: Plan[] = [
  { sizes: [[5, 5], [5, 5], [6, 5], [6, 6], [6, 6]], need: { 0: R.ADJ }, areaMin: 5, areaMax: 10, pSplit: 0.6, density: 0.24, pMerge: 0.9, pHide: 0.7, hiMerge: true, K: 600, tries: 20000 },
  { sizes: [[6, 6], [6, 6], [7, 6], [7, 7], [7, 7]], need: { 0: R.CAP }, areaMin: 5, areaMax: 12, pSplit: 0.6, density: 0.24, pMerge: 0.9, pHide: 0.8, hiMerge: true, K: 600, tries: 20000 },
  { sizes: [[7, 7], [7, 7], [8, 7], [8, 8], [8, 8]], need: { 0: R.DEAD }, areaMin: 6, areaMax: 14, pSplit: 0.6, density: 0.24, pMerge: 0.9, pHide: 0.9, hiMerge: true, K: 600, tries: 20000 },
  { sizes: [[7, 7], [8, 7], [8, 8], [8, 8], [9, 8]], need: { 0: R.CONN }, areaMin: 6, areaMax: 14, pSplit: 0.6, density: 0.24, pMerge: 0.9, pHide: 0.9, hiMerge: true, K: 600, tries: 20000 },
  { sizes: [[8, 8], [8, 8], [9, 8], [9, 9], [9, 9]], need: { 0: R.LINE }, areaMin: 6, areaMax: 16, pSplit: 0.6, density: 0.26, pMerge: 0.9, pHide: 0.9, K: 50, tries: 20000 },
  { sizes: [[8, 8], [9, 8], [9, 9], [9, 9], [10, 9]], need: { 0: R.TRY }, areaMin: 6, areaMax: 16, pSplit: 0.6, density: 0.24, pMerge: 0.9, pHide: 0.9, K: 50, tries: 20000 },
  { sizes: [[9, 8], [9, 9], [9, 9], [10, 9], [10, 9]], need: { 0: R.POS }, areaMin: 6, areaMax: 16, pSplit: 0.6, density: 0.24, pMerge: 0.9, pHide: 0.9, K: 50, tries: 20000 },
  { sizes: [[9, 9], [10, 9], [10, 9], [10, 10], [10, 10]], need: { 0: R.CASE, 3: R.TRY, 4: R.TRY }, areaMin: 6, areaMax: 16, pSplit: 0.6, density: 0.24, pMerge: 0.9, pHide: 0.9, K: 50, Kface: { 0: 200 }, tries: 20000 },
];
