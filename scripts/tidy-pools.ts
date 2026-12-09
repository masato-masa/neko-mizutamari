// 候補プール（scripts/lv-w<ワールド>.<面>.tmp.json）の 上位を tidy して scripts/lv-w<ワールド>.<面>.tidy.json に 書く。
//   node --experimental-strip-types scripts/tidy-pools.ts <ワールド>.<面> [候補の 数]
// 引数なしで 100 面ぶん 11 並列。
import { readFileSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { levelAllow, puzOf, randomLog10 } from '../src/logic.ts';
import { mulberry32 } from '../src/rng.ts';
import { PLAN } from './plan.ts';
import { hardOf } from './hard.ts';
import { sameAdj, tidy } from './tidy.ts';

const here = (f: string): URL => new URL(f, import.meta.url);
const arg = process.argv[2];
const HB = Number(process.env.HB ?? 0); // 難しい 候補を 優先する 度合い（0 = 接触の 少なさだけ）
const SUF = process.env.SUF ?? 'tidy';
const WFROM = Number(process.env.WFROM ?? 1);
if (arg) {
  const [w, j] = arg.split('.').map(Number) as [number, number];
  const keep = Number(process.argv[3] ?? 40);
  const pool = JSON.parse(readFileSync(here(`./lv-w${w}.${j}.tmp.json`), 'utf8'))[0] as { def: any; hard: number; odds: number }[];
  const pl = PLAN[w - 1]!;
  const allow = levelAllow(w - 1, j - 1);
  const need = pl.need[j - 1];
  // 接触の 少ない 候補から（動かす 量が 少なく、元の 性質を 保ちやすい）
  const order = pool.map((c) => ({ c, f: sameAdj(c.def) - HB * c.hard })).sort((a, b) => a.f - b.f).slice(0, keep);
  const out: { def: any; hard: number; odds: number; f: number }[] = [];
  const seen = new Set<string>();
  const t0 = Date.now();
  order.forEach(({ c }, i) => {
    const def = tidy(c.def, allow, need, pl, mulberry32((w * 100 + j) * 1000 + i));
    const key = def.sol + def.rm.join(',');
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ def, hard: hardOf(def), odds: randomLog10(puzOf(def)), f: sameAdj(def) });
  });
  writeFileSync(here(`./lv-w${w}.${j}.${SUF}.json`), JSON.stringify(out));
  const z = out.filter((x) => x.f === 0).length;
  console.log(`W${w}-${j}: ${out.length} 候補 / 接触 0 = ${z} (${((Date.now() - t0) / 1000).toFixed(0)}s)`);
} else {
  const jobs: string[] = [];
  for (let w = WFROM; w <= 10; w++) for (let j = 1; j <= 10; j++) jobs.push(`${w}.${j}`);
  let next = 0;
  const run = (): Promise<void> =>
    new Promise((res) => {
      const a = jobs[next++];
      if (!a) return res();
      const c = spawn(process.execPath, ['--experimental-strip-types', 'scripts/tidy-pools.ts', a, process.argv[3] ?? '40'], { stdio: 'inherit' });
      c.on('exit', () => run().then(res));
    });
  await Promise.all(Array.from({ length: 11 }, run));
}
