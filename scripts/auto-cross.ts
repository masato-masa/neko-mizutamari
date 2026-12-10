// 自動 × の検証: 100 面それぞれで、正解のねこの 部分集合（空 〜 全部、ランダム 60 通り + 1 匹ずつ増やす）を 盤に おいた 状態を 作り、
// 自動 × が 正解の ねこの マスに 1 つも つかないことを 確かめる（つくと 不正解の 誘導に なる）。
import { readFileSync } from 'node:fs';
import { autoCross, puzOf, type LevelDef } from '../src/logic.ts';
import { mulberry32 } from '../src/rng.ts';

const worlds = JSON.parse(readFileSync(new URL('../src/levels.json', import.meta.url), 'utf8')) as { name: string; levels: LevelDef[] }[];
let levels = 0, states = 0, bad = 0, badLevels = 0, autoTotal = 0;
for (const w of worlds) for (const l of w.levels) {
  const p = puzOf(l);
  const cats: number[] = [];
  for (let i = 0; i < p.N; i++) if (l.sol[i] === '#') cats.push(i);
  const rnd = mulberry32(Number(l.id.replace(/\D/g, '')) + 7);
  const subsets: number[][] = [];
  const order = cats.slice();
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [order[i], order[j]] = [order[j]!, order[i]!]; }
  for (let k = 0; k <= order.length; k++) subsets.push(order.slice(0, k));
  for (let r = 0; r < 60; r++) subsets.push(cats.filter(() => rnd() < 0.5));
  let levelBad = 0;
  for (const sub of subsets) {
    const val = new Int8Array(p.N);
    for (const c of sub) val[c] = 2;
    const a = autoCross(p, val);
    states++;
    for (let i = 0; i < p.N; i++) if (a[i]) { autoTotal++; if (l.sol[i] === '#') levelBad++; }
  }
  levels++;
  if (levelBad) { badLevels++; bad += levelBad; console.log('NG', l.id, levelBad); }
}
console.log(`面 ${levels} / 状態 ${states} / 自動 × のべ ${autoTotal} / 正解の猫に付いた ${bad}（面 ${badLevels}）`);
if (bad) process.exit(1);
