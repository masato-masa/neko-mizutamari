import { RULE_BY_ID, humanSolve, levelAllow, puzOf, randomLog10, type LevelDef } from '../src/logic.ts';

// 難しさの めやす（build-levels と audit が 共有）。 手筋の 使った 回数 × 重み（RULES の w）+ でたらめ成功率（1/10^x の x）× ODDS_K。
// 手筋の 重みだけだと 基本の 手筋だけの 面（W1）が 全部 同じ 値に なり、ヒントの 少なさ（エリアが 大きい = でたらめ成功率が 低い）が 見えない ので 足す。重みで 足すだけ（条件では 縛らない）。
export const ODDS_K = 1.2;
export function hardOf(def: LevelDef): number {
  const wi = Number(def.id.split('-')[0]) - 1;
  const li = Number(def.id.split('-')[1]) - 1;
  const hs = humanSolve(puzOf(def), levelAllow(wi, li));
  let s = 0;
  for (const [r, c] of Object.entries(hs.used)) s += (RULE_BY_ID[Number(r)]?.w ?? 1) * c;
  return s + ODDS_K * randomLog10(puzOf(def));
}
