// 面を 作って src/levels.json に 書く。  npm run levels   （引数なし: 8 ワールドの 候補 → combine を 続けて 走らせる）
//   node --experimental-strip-types scripts/build-levels.ts <1-10>   そのワールドの 候補プール → scripts/lv-w<n>.tmp.json（並列で 走らせて よい）
//   node --experimental-strip-types scripts/build-levels.ts combine  100 面を 通して えらぶ → src/levels.json
// 面の 番号（ワールド・面）→ 種 → 同じ 候補。環境変数は 読まない（同じ コマンドで 同じ 面）。
// 手筋だけで 解ける 候補しか 作らないので、解は かならず ひとつ（solveAll と audit の 実装 B で 確かめる）。
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync, spawn } from 'node:child_process';
import { RULE_BY_ID, WORLD_TEXT, hintFor, isSolved, levelAllow, puzOf, solveAll, type LevelDef } from '../src/logic.ts';
import { hash2, mulberry32 } from '../src/rng.ts';
import { PLAN } from './plan.ts';
import { hardOf } from './hard.ts';
import { attempt, why } from './attempt.ts';
import { sameAdj } from './tidy.ts';

const SEED = 20261204;
const NW = 10; // ワールド数
const L = 10; // 1 ワールドの 面数
const NL = NW * L;
const NEWT_W = 30; // その ワールドの 新手筋を 使わない 面（2〜5 面目）の 重み
const ODDS_W = 200; // 前の 面より でたらめ成功率が 下がる 分の 重み
const T_W = 0.7; // ねらいの 成功率との ずれ
const H_W = 45; // ねらいの 難しさ（面 0〜99 で 直線に ふえる）との ずれ（log）
const GROW = 1.25; // 同じ ワールドの 中で、前の 面より これだけ 難しく したい（重み。条件では ない）
const STEEP = 1.45; // これより 上がる 急な 山は 避ける（重み）
const BIG_W = 6; // 3 マス以上の エリアの 割合が ねらい（BIG_T）に 足りない 分の 重み（条件では ない）
const BIG_T = 0.6;
const SAME_W = 40; // となりあう エリアが 同じ 色（= 同じ ねこの 数）で 接している 組 1 つごとの 重み（ほぼ 条件。W1・W2 は 構造上 0 に できない 面が ある ので 条件には しない）
const ZERO_W = 1.5; // ねこ 0 ひきの エリア 1 つごとの 重み（なるべく 避ける。条件では ない）
const bigOf = (d: LevelDef): number => {
  const sz = new Array<number>(d.k.length).fill(0);
  for (const r of d.rm) sz[r]!++;
  return sz.filter((x) => x >= 3).length / sz.length;
};

interface Cand {
  def: LevelDef;
  hard: number;
  odds: number;
}

const arg = process.argv[2] ?? '';
const here = (f: string): URL => new URL(f, import.meta.url);

function pool(w: number, only = -1): Cand[][] {
  const pl = PLAN[w]!;
  const out: Cand[][] = [];
  for (let j = 0; j < L; j++) {
    if (only >= 0 && j !== only) continue;
    const rnd = mulberry32(hash2(w * 10 + j + 1, SEED));
    const cands: Cand[] = [];
    const seen = new Set<string>();
    let tries = 0;
    const t0 = Date.now();
    const K = pl.K;
    while (cands.length < K && tries < pl.tries) {
      tries++;
      let a: ReturnType<typeof attempt> = null;
      try {
        a = attempt(w, j, pl, rnd);
      } catch {
        why.error = (why.error ?? 0) + 1;
      }
      if (!a) continue;
      const key = a.def.sol + a.def.rm.join(',');
      if (seen.has(key)) continue;
      seen.add(key);
      cands.push({ def: a.def, hard: hardOf(a.def), odds: a.odds });
    }
    if (!cands.length) throw new Error(`W${w + 1}-${j + 1} が 作れない ${JSON.stringify(why)}`);
    console.log(`W${w + 1}-${j + 1} ${`${pl.sizes[j]}x${pl.sizes[j]}`} 候補=${cands.length} tries=${tries} ${(Date.now() - t0) / 1000}s 成功率 ${Math.min(...cands.map((c) => c.odds)).toFixed(1)}〜${Math.max(...cands.map((c) => c.odds)).toFixed(1)} 難 ${Math.min(...cands.map((c) => c.hard)).toFixed(0)}〜${Math.max(...cands.map((c) => c.hard)).toFixed(0)}`);
    out.push(cands);
  }
  return out;
}

function combine(): void {
  const load = (w: number): Cand[][] => {
    try {
      return JSON.parse(readFileSync(here(`./lv-w${w}.tmp.json`), 'utf8'));
    } catch {
      return Array.from({ length: L }, (_, j) => JSON.parse(readFileSync(here(`./lv-w${w}.${j + 1}.tmp.json`), 'utf8'))[0] as Cand[]);
    }
  };
  const pools: Cand[][][] = Array.from({ length: NW }, (_, i) => i + 1).map(load);
  // tidy-pools.ts が 作った「境を 動かして 同じ 色の 接触を 減らした 候補」が あれば それを 使う（元の 候補も 残す）
  pools.forEach((wp, wi) =>
    wp.forEach((cs, j) => {
      for (const suf of ['tidy', 'tidy2']) {
        try {
          const t = JSON.parse(readFileSync(here(`./lv-w${wi + 1}.${j + 1}.${suf}.json`), 'utf8')) as Cand[];
          cs.push(...t.map((x) => ({ def: x.def, hard: x.hard, odds: x.odds })));
        } catch {
          /* tidy していない 面は 元の 候補だけ */
        }
      }
    }),
  );
  const lv: Cand[][] = pools.flat();
  for (const cs of lv) for (const c of cs) c.hard = hardOf(c.def); // 重みを 変えても 古い 値を 使わない
  const med = (a: number[]): number => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)]!;
  const lo = med(lv[0]!.map((c) => c.odds));
  const hi = med(lv[NL - 1]!.map((c) => c.odds));
  const oddsT = (t: number): number => lo + ((hi - lo) * t) / (NL - 1);
  const h0 = Math.max(0.8, med(lv[0]!.map((c) => c.hard)));
  const h1 = med(lv[NL - 1]!.map((c) => c.hard));
  const hardT = (t: number): number => h0 + ((h1 - h0) * t) / (NL - 1); // 難しさは 手筋の 重み + でたらめ成功率 の 和なので 直線で ふやす
  const need0 = (t: number): number | undefined => PLAN[Math.floor(t / L)]!.need[0] ?? PLAN[Math.floor(t / L)]!.prefer;
  const unary = (t: number, c: Cand): number => {
    const j = t % L;
    let u = T_W * Math.abs(c.odds - oddsT(t)) + H_W * Math.abs(Math.log(Math.max(0.5, c.hard) / hardT(t)));
    u += BIG_W * Math.max(0, BIG_T - bigOf(c.def)) + ZERO_W * c.def.k.filter((x) => x === 0).length + SAME_W * sameAdj(c.def);
    // W7 以降は 難しさの 平均が 下がらない よう ワールドごとに 下限を 持つ（W7 → W10 で ゆるやかに 上げる）
    if (t >= 65 && t < 70) u += 3 * Math.max(0, c.hard - 25); // 66〜70 面目は 次の ワールドへ ゆるやかに つなぐ ため 上げすぎない
    if (t >= 70) u += 4 * Math.max(0, [25.5, 26.8, 27.4][Math.floor(t / L) - 7]! - c.hard);
    const nd = need0(t);
    if (j > 0 && nd !== undefined && !c.def.use.includes(nd)) u += NEWT_W;
    return u;
  };
  const trans = (t: number, a: Cand, b: Cand): number => {
    let c = ODDS_W * Math.max(0, a.odds - b.odds);
    if (t > 0) {
      c += 150 * Math.max(0, Math.log(a.hard / b.hard));
      c += 8 * Math.max(0, Math.log(b.hard / a.hard) - Math.log(STEEP));
      c += 1.5 * Math.abs(Math.log(b.hard / (a.hard * GROW)));
    }
    return c;
  };
  // 動的計画法: 100 面を 通して 費用が 最小の 並び（同じ 正解は 2 度 使わない）。bad に ある 候補は 使わない
  const bad = new Set<Cand>();
  const dp = (): Cand[] => {
    const best: number[][] = [];
    const from: number[][] = [];
    for (let t = 0; t < NL; t++) {
      best.push([]);
      from.push([]);
      lv[t]!.forEach((c, i) => {
        if (bad.has(c)) {
          best[t]![i] = 1e18;
          from[t]![i] = -1;
          return;
        }
        if (t === 0) {
          best[t]![i] = unary(t, c);
          from[t]![i] = -1;
          return;
        }
        let bv = 1e18;
        let bi = -1;
        lv[t - 1]!.forEach((a, k) => {
          const v = best[t - 1]![k]! + trans(t, a, c);
          if (v < bv) {
            bv = v;
            bi = k;
          }
        });
        best[t]![i] = bv + unary(t, c);
        from[t]![i] = bi;
      });
    }
    let bi = best[NL - 1]!.indexOf(Math.min(...best[NL - 1]!));
    const out: Cand[] = [];
    for (let t = NL - 1; t >= 0; t--) {
      out[t] = lv[t]![bi]!;
      bi = from[t]![bi]!;
    }
    return out;
  };
  // ヒントが 手筋で 進めなく なる 状態（正解の 一部を 置いた 途中）が ある 候補は 使わない（audit の 乱数に よらず 確かに 避ける）
  const stuck = (c: Cand, t: number): boolean => {
    const d = c.def;
    const p = puzOf(d);
    const allow = levelAllow(Math.floor(t / L), t % L);
    const N = d.w * d.h;
    const rnd = mulberry32(hash2(t + 1, 4242));
    for (let r = 0; r < 200; r++) {
      const val = new Int8Array(N);
      for (let i = 0; i < N; i++) if (rnd() < 0.3) val[i] = d.sol[i] === '#' ? 2 : 1;
      for (let g = 0; g < 400 && !isSolved(p, val); g++) {
        const h = hintFor(p, val, d.sol, allow);
        if (h.kind === 'done') break;
        if (h.kind !== 'move' || h.rule < 0) return true;
        for (const x of h.cats) val[x] = 2;
        for (const x of h.nots) val[x] = 1;
      }
    }
    return false;
  };
  // 同じ 盤・ほぼ 同じ 盤（同じ 大きさで ねこの 位置が 8 割 以上 重なる）は 2 度 使わない
  const near = (a: LevelDef, b: LevelDef): boolean => {
    if (a.w !== b.w) return false;
    let both = 0;
    let ca = 0;
    for (let i = 0; i < a.sol.length; i++) {
      if (a.sol[i] === '#') ca++;
      if (a.sol[i] === '#' && b.sol[i] === '#') both++;
    }
    return both >= 0.8 * ca;
  };
  let pick: Cand[] = dp();
  for (let round = 0; round < 300; round++) {
    let again = false;
    pick.forEach((c, t) => {
      if (stuck(c, t)) {
        console.log(`${c.def.id} 手筋で 進めない 状態が ある → 別の 候補へ`);
        bad.add(c);
        again = true;
      }
    });
    if (!again)
      for (let t = 1; t < pick.length && !again; t++)
        for (let u = 0; u < t; u++)
          if (near(pick[u]!.def, pick[t]!.def)) {
            console.log(`${pick[t]!.def.id} は ${pick[u]!.def.id} と ほぼ 同じ盤 → 別の 候補へ`);
            bad.add(pick[t]!);
            again = true;
            break;
          }
    if (!again) break;
    pick = dp();
  }
  const seen = new Set<string>();
  for (const c of pick) {
    if (seen.has(c.def.sol)) throw new Error('同じ 正解が 重なった');
    seen.add(c.def.sol);
  }
  const out = Array.from({ length: NW }, (_, w) => ({ name: WORLD_TEXT[w]!.name, levels: pick.slice(w * L, w * L + L).map((c) => c.def) }));
  for (const c of pick) {
    const sols = solveAll(puzOf(c.def), 2);
    if (sols.length !== 1 || sols[0] !== c.def.sol) throw new Error(`${c.def.id} 解が ${sols.length} 個`);
    console.log(`${c.def.id} ${c.def.w}x${c.def.h} エリア=${c.def.k.length} ねこ=${c.def.k.reduce((a, b) => a + b, 0)} ゼロ=${c.def.k.filter((x) => x === 0).length} 難=${c.hard.toFixed(1)} 成功率=${c.odds.toFixed(2)} 3マス以上=${(bigOf(c.def) * 100).toFixed(0)}% ${c.def.use.map((r) => RULE_BY_ID[r]!.name).join(',')}`);
  }
  writeFileSync(here('../src/levels.json'), JSON.stringify(out));
  console.log('combined');
}

if (arg === 'combine') combine();
else if (/^([1-9]|10)\.([1-9]|10)$/.test(arg)) {
  const [w, j] = arg.split('.').map(Number) as [number, number];
  writeFileSync(here(`./lv-w${w}.${j}.tmp.json`), JSON.stringify(pool(w - 1, j - 1)));
  console.log('done', JSON.stringify(why));
} else if (/^([1-9]|10)$/.test(arg)) {
  const w = Number(arg) - 1;
  writeFileSync(here(`./lv-w${arg}.tmp.json`), JSON.stringify(pool(w)));
  console.log('done', JSON.stringify(why));
} else {
  // 100 面ぶんの プールを 別々の プロセスで 並列に 走らせてから combine
  const jobs: string[] = [];
  for (let w = 1; w <= NW; w++) for (let j = 1; j <= L; j++) jobs.push(`${w}.${j}`);
  let next = 0;
  const run = (): Promise<void> =>
    new Promise((res) => {
      const a = jobs[next++];
      if (!a) return res();
      const c = spawn(process.execPath, ['--experimental-strip-types', 'scripts/build-levels.ts', a], { stdio: 'inherit' });
      c.on('exit', () => run().then(res));
    });
  await Promise.all(Array.from({ length: 11 }, run));
  execFileSync(process.execPath, ['--experimental-strip-types', 'scripts/build-levels.ts', 'combine'], { stdio: 'inherit' });
}
