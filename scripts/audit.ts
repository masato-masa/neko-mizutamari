// 監査（npm test）。実装 A（src/logic.ts: 手筋の推論 + 深さ優先）と、まったく別の 実装 B
// （この ファイル: マスを 左上から 順に みず / かわいたと きめて いく 全探索）が 一致することを 確かめる。
//   一致させるもの: 解の数（1）・解・でたらめ成功率（BigInt で 正確に 数える）
// そのうえで 面の 並び・各 ワールドの 手筋の 必須性・ヒント完走（途中・まちがいの あと）・まちがい検出・難しさの 上がり幅を 測る。
import { readFileSync } from 'node:fs';
import { R, RULE_BY_ID, WORLD_TEXT, errorsOf, hintFor, humanSolve, isSolved, levelAllow, puzOf, randomLog10, solveAll, type LevelDef } from '../src/logic.ts';
import { mulberry32 } from '../src/rng.ts';
import { PLAN } from './plan.ts';
import { hardOf } from './hard.ts';

const worlds = JSON.parse(readFileSync(new URL('../src/levels.json', import.meta.url), 'utf8')) as { name: string; levels: LevelDef[] }[];
const fails: string[] = [];
const ok = (cond: boolean, msg: string): void => {
  if (!cond) fails.push(msg);
};
const D4 = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

// ====== 実装 B ======
/** つらぬく 窓（B 独自の 求め方: 行・列を 端から 見て、同じ にわの つづきを 1 まとまりと みる。ふたつ 先の まとまりまで 届く 3 まとまりが 窓） */
function windowsB(d: LevelDef): number[][] {
  const { w, h, rm } = d;
  const out: number[][] = [];
  const scan = (len: number, at: (t: number) => number): void => {
    const segs: [number, number][] = [];
    let s = 0;
    for (let t = 1; t <= len; t++) {
      if (t === len || rm[at(t)] !== rm[at(s)]) {
        segs.push([s, t - 1]);
        s = t;
      }
    }
    for (let q = 1; q + 1 < segs.length; q++) {
      const cells: number[] = [];
      for (let t = segs[q]![0] - 1; t <= segs[q]![1] + 1; t++) cells.push(at(t));
      out.push(cells);
    }
  };
  for (let r = 0; r < h; r++) scan(w, (t) => r * w + t);
  for (let c = 0; c < w; c++) scan(h, (t) => t * w + c);
  return out;
}

/** 全部の 解（'#' / '.' の 文字列）。左上から 1 マスずつ きめ、その 場で 確かめられる 条件で 枝を 切る。 */
function solveB(d: LevelDef, line: boolean, limit = 3): string[] {
  const { w, h } = d;
  const N = w * h;
  const nR = d.k.length;
  const g = new Array<number>(N).fill(-1); // -1 まだ / 0 かわいた / 1 みず
  const blk = new Array<number>(nR).fill(0);
  const rem = new Array<number>(nR).fill(0);
  for (const r of d.rm) rem[r]!++;
  const wins = line ? windowsB(d) : [];
  const winsAt: number[][][] = Array.from({ length: N }, () => []);
  for (const wn of wins) winsAt[Math.max(...wn)]!.push(wn);
  const sols: string[] = [];
  const at = (r: number, c: number): number => (r < 0 || c < 0 || r >= h || c >= w ? -2 : g[r * w + c]!);
  const comps = (maxRow: number): { id: Int16Array; n: number } => {
    const id = new Int16Array(N).fill(-1);
    let n = 0;
    for (let s = 0; s <= maxRow * w + w - 1; s++) {
      if (g[s] !== 0 || id[s]! >= 0) continue;
      id[s] = n;
      const st = [s];
      while (st.length) {
        const c = st.pop()!;
        for (const [dr, dc] of D4) {
          const r2 = Math.floor(c / w) + dr;
          const c2 = (c % w) + dc;
          if (r2 < 0 || c2 < 0 || r2 > maxRow || c2 >= w) continue;
          const y = r2 * w + c2;
          if (g[y] === 0 && id[y]! < 0) {
            id[y] = n;
            st.push(y);
          }
        }
      }
      n++;
    }
    return { id, n };
  };
  const rowOk = (r: number): boolean => {
    const { id, n } = comps(r);
    if (r === h - 1) return n === 1;
    if (n <= 1) return true;
    // 最後の 行に ふれない かたまりが あれば、もう つながらない
    const touch = new Set<number>();
    for (let c = 0; c < w; c++) if (id[r * w + c]! >= 0) touch.add(id[r * w + c]!);
    return touch.size === n;
  };
  const rec = (i: number): void => {
    if (sols.length >= limit) return;
    if (i === N) {
      sols.push(g.map((v) => (v === 1 ? '#' : '.')).join(''));
      return;
    }
    const r = Math.floor(i / w);
    const c = i % w;
    const room = d.rm[i]!;
    const kk = d.k[room]!;
    for (const v of [1, 0]) {
      if (v === 1 && (at(r - 1, c) === 1 || at(r, c - 1) === 1)) continue;
      g[i] = v;
      rem[room]!--;
      if (v === 1) blk[room]!++;
      let good = true;
      if (kk >= 0 && (blk[room]! > kk || blk[room]! + rem[room]! < kk)) good = false;
      if (good && v === 0) for (const wn of winsAt[i]!) if (!wn.some((x) => g[x] === 1)) good = false;
      if (good && v === 1) for (const wn of winsAt[i]!) if (!wn.some((x) => g[x] === 1)) good = false;
      if (good && c === w - 1 && !rowOk(r)) good = false;
      if (good) rec(i + 1);
      g[i] = -1;
      rem[room]!++;
      if (v === 1) blk[room]!--;
    }
  };
  rec(0);
  return sols;
}

/** 正解を ルールどおりに 検算（B 流: 窓も かたまりも 自分で 数える） */
function checkSolB(d: LevelDef, line: boolean): string | null {
  const { w, h, sol } = d;
  const b = (r: number, c: number): boolean => r >= 0 && c >= 0 && r < h && c < w && sol[r * w + c] === '#';
  for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) if (b(r, c) && (b(r + 1, c) || b(r, c + 1))) return 'みずが ふれている';
  const cnt = new Array<number>(d.k.length).fill(0);
  for (let i = 0; i < w * h; i++) if (sol[i] === '#') cnt[d.rm[i]!]!++;
  for (let r = 0; r < d.k.length; r++) if (d.k[r]! >= 0 && d.k[r] !== cnt[r]) return `にわ ${r} の 数 ${d.k[r]} != ${cnt[r]}`;
  if (line) for (const wn of windowsB(d)) if (!wn.some((x) => sol[x] === '#')) return 'つらぬく 道が ある';
  const s0 = sol.indexOf('.');
  const seen = new Set<number>([s0]);
  const st = [s0];
  while (st.length) {
    const c = st.pop()!;
    for (const [dr, dc] of D4) {
      const r2 = Math.floor(c / w) + dr;
      const c2 = (c % w) + dc;
      if (r2 >= 0 && c2 >= 0 && r2 < h && c2 < w && sol[r2 * w + c2] === '.' && !seen.has(r2 * w + c2)) {
        seen.add(r2 * w + c2);
        st.push(r2 * w + c2);
      }
    }
  }
  const white = sol.split('').filter((x) => x === '.').length;
  return seen.size === white ? null : 'かわいたが つながらない';
}

/** B の でたらめ成功率: Π（C(にわの マス, 数) または 2^マス）を BigInt で 正確に 数えて 常用対数 */
function oddsB(d: LevelDef): number {
  const size = new Array<number>(d.k.length).fill(0);
  for (const r of d.rm) size[r]!++;
  const tri: bigint[][] = [[1n]];
  for (let n = 1; n <= 40; n++) {
    tri[n] = [1n];
    for (let k = 1; k <= n; k++) tri[n]![k] = tri[n - 1]![k - 1]! + (tri[n - 1]![k] ?? 0n);
  }
  let num = 1n;
  d.k.forEach((k, r) => {
    num *= k >= 0 ? tri[size[r]!]![k]! : 1n << BigInt(size[r]!);
  });
  const s = num.toString();
  const lead = Number(s.slice(0, 15)) / 10 ** Math.min(14, s.length - 1);
  return s.length - 1 + Math.log10(lead);
}

// ====== 面の 検査 ======
const tbl: string[][] = [];
ok(worlds.length === 8, `ワールド数 ${worlds.length}`);
let total = 0;
const worldOdds: number[][] = [];
const worldHard: number[] = [];
const hardRows: string[] = [];
let hintMax = 0;
let fallback = 0;
let mistakeRuns = 0;
let partialRuns = 0;
let falseAlarm = 0;
let falseTrials = 0;
let adjDetected = 0;
let adjTrials = 0;
let overDetected = 0;
let overTrials = 0;
let longText = 0;
let newUse = 0;
let newUseTotal = 0;
const rnd = mulberry32(777);
const RISE = 1.9; // 前の 面より これを こえて 難しくなる 上がり幅は 許さない
const FALL = 0.45; // 前の 面の これより 下がる 逆転も 許さない

worlds.forEach((wd, wi) => {
  const pl = PLAN[wi]!;
  const line = wi >= 4;
  ok(wd.levels.length === 5, `W${wi + 1} の 面数 ${wd.levels.length}`);
  const odds: number[] = [];
  wd.levels.forEach((l, li) => {
    total++;
    const id = `${wi + 1}-${li + 1}`;
    ok(l.id === id, `id ${l.id} != ${id}`);
    const { w, h } = l;
    const N = w * h;
    ok(w === pl.sizes[li]![0] && h === pl.sizes[li]![1], `${id} 盤 ${w}×${h}`);
    ok(Math.max(w, h) <= 10, `${id} 盤が 大きすぎる（320 幅で セル 30px 以上に ならない）`);
    ok(l.sol.length === N && l.rm.length === N, `${id} 長さ`);
    const nR = l.k.length;
    ok(Math.max(...l.rm) + 1 === nR && new Set(l.rm).size === nR, `${id} にわの 番号`);
    // にわが 長方形か
    for (let r = 0; r < nR; r++) {
      const cs = l.rm.map((x, i) => (x === r ? i : -1)).filter((i) => i >= 0);
      const rows = cs.map((i) => Math.floor(i / w));
      const cols = cs.map((i) => i % w);
      const area = (Math.max(...rows) - Math.min(...rows) + 1) * (Math.max(...cols) - Math.min(...cols) + 1);
      ok(area === cs.length, `${id} にわ ${r} が 長方形じゃない`);
    }
    const bad = checkSolB(l, line);
    ok(bad === null, `${id} 正解が ルール違反: ${bad}`);
    const p = puzOf(l);
    // A / B の 解
    const a = solveAll(p, 2);
    const b = solveB(l, line);
    ok(a.length === 1, `${id} A の 解の数 ${a.length}`);
    ok(b.length === 1, `${id} B の 解の数 ${b.length}`);
    ok(a[0] === l.sol && b[0] === l.sol, `${id} 解が 一致しない`);
    // でたらめ成功率
    const oa = randomLog10(p);
    const ob = oddsB(l);
    ok(Math.abs(oa - ob) < 1e-6, `${id} でたらめ成功率 A=${oa} B=${ob}`);
    odds.push(oa);
    // 手筋: そのワールドで 使える 手筋だけで 解ける・必須性
    const allow = levelAllow(wi, li);
    const hs = humanSolve(p, allow);
    ok(hs.solved, `${id} 手筋だけで 解けない`);
    ok(JSON.stringify(Object.keys(hs.used).map(Number).sort((x, y) => x - y)) === JSON.stringify(l.use), `${id} use が 保存と ちがう`);
    const need = pl.need[li];
    if (need !== undefined) {
      ok((hs.used[need] ?? 0) >= 1, `${id} で ${RULE_BY_ID[need]!.name} を 使わない`);
      ok(!humanSolve(p, allow, new Set([need])).solved, `${id} は ${RULE_BY_ID[need]!.name} なしでも 解ける`);
    }
    for (const r of l.use) ok(((allow >> r) & 1) === 1, `${id} まだ 出ない 手筋 ${RULE_BY_ID[r]!.name} を 使う`);
    const nw = pl.need[0];
    if (li > 0 && nw !== undefined) {
      newUseTotal++;
      if (l.use.includes(nw)) newUse++;
    }
    // ヒント: 最初から 手筋だけで 最後まで
    {
      const val = new Int8Array(N);
      let hints = 0;
      for (; hints < 400 && !isSolved(p, val); hints++) {
        const hh = hintFor(p, val, l.sol, allow);
        if (hh.kind !== 'move') {
          fails.push(`${id} ヒント ${hh.kind}`);
          break;
        }
        if (hh.rule < 0) fallback++;
        if (hh.text.length + hh.name.length > 95) longText++;
        ok(hh.black.every((c) => l.sol[c] === '#' && val[c] !== 2) && hh.white.every((c) => l.sol[c] === '.' && val[c] !== 1), `${id} ヒントが 正解と ちがう`);
        for (const c of hh.black) val[c] = 2;
        for (const c of hh.white) val[c] = 1;
      }
      ok(isSolved(p, val), `${id} ヒントで 完走できない`);
      hintMax = Math.max(hintMax, hints);
    }
    // ヒント: 途中の 正しい 状態 / まちがいの あと から
    for (let r = 0; r < 8; r++) {
      const val = new Int8Array(N);
      const partial = r % 2 === 0;
      for (let i = 0; i < N; i++) if (rnd() < 0.3) val[i] = l.sol[i] === '#' ? 2 : 1;
      if (!partial) {
        for (let m = 0; m < 1 + Math.floor(rnd() * 3); m++) {
          const c = Math.floor(rnd() * N);
          val[c] = l.sol[c] === '#' ? 1 : 2;
        }
        mistakeRuns++;
      } else partialRuns++;
      let guard = 0;
      for (; guard < 400 && !isSolved(p, val); guard++) {
        const hh = hintFor(p, val, l.sol, allow);
        if (hh.kind === 'done') break;
        if (hh.kind === 'mistake') {
          ok(!partial, `${id} 正しい 途中なのに まちがい と 言った`);
          for (const c of hh.cells) val[c] = 0;
          continue;
        }
        if (hh.rule < 0) fallback++;
        for (const c of hh.black) val[c] = 2;
        for (const c of hh.white) val[c] = 1;
      }
      ok(isSolved(p, val), `${id} 途中 / まちがいの あとから 完走できない`);
    }
    // まちがい検出: 正解に 向かう 途中の 状態では 赤が 出ない
    for (let r = 0; r < 25; r++) {
      const val = new Int8Array(N);
      for (let i = 0; i < N; i++) if (rnd() < 0.6) val[i] = l.sol[i] === '#' ? 2 : rnd() < 0.5 ? 1 : 0;
      falseTrials++;
      const e = errorsOf(p, val);
      if (e.cells.size || e.rooms.size) falseAlarm++;
    }
    // みずの 2 つ ならびは 赤に なる
    for (let r = 0; r < 4; r++) {
      const val = new Int8Array(N);
      const rr = Math.floor(rnd() * h);
      const cc = Math.floor(rnd() * (w - 1));
      val[rr * w + cc] = 2;
      val[rr * w + cc + 1] = 2;
      adjTrials++;
      const e = errorsOf(p, val);
      if (e.cells.has(rr * w + cc) && e.cells.has(rr * w + cc + 1)) adjDetected++;
    }
    // 数より 多い みずは 赤に なる（数字の ある にわ。ふれない 位置に 数+1 こ 置ける とき）
    for (let r0 = 0; r0 < nR; r0++) {
      const k = l.k[r0]!;
      if (k < 0 || over(p, l, r0) === null) continue;
      const cells = over(p, l, r0)!;
      const val = new Int8Array(N);
      for (const c of cells) val[c] = 2;
      overTrials++;
      const e = errorsOf(p, val);
      if (cells.every((c) => e.cells.has(c)) && e.rooms.has(r0)) overDetected++;
      break;
    }
  });
  for (let k = 1; k < odds.length; k++) ok(odds[k]! >= odds[k - 1]! - 0.9, `W${wi + 1}-${k + 1} でたらめ成功率が 前の 面より 下がった（${odds[k - 1]!.toFixed(2)} → ${odds[k]!.toFixed(2)}）`);
  worldOdds.push(odds);
  // 難しさ: 上がり幅（前の 面の RISE 倍まで）と 逆転（前の 面の FALL 倍より 下げない）
  const hs = wd.levels.map((l) => hardOf(l));
  hs.forEach((x, k) => {
    if (k === 0) return;
    ok(x <= hs[k - 1]! * RISE + 1, `${wd.levels[k]!.id} 難しさの 上がり幅が 急（${hs[k - 1]!.toFixed(1)} → ${x.toFixed(1)}）`);
    ok(x >= hs[k - 1]! * FALL - 0.5, `${wd.levels[k]!.id} 難しさが 前の 面より 大きく 下がった（${hs[k - 1]!.toFixed(1)} → ${x.toFixed(1)}）`);
  });
  worldHard.push(hs.reduce((x, y) => x + y, 0) / hs.length);
  hardRows.push(`W${wi + 1}: ${hs.map((x) => x.toFixed(1)).join(' ')}`);
  tbl.push([`W${wi + 1} ${WORLD_TEXT[wi]!.name}`, wd.levels.map((l) => `${l.w}×${l.h}`).join(','), wd.levels.map((l) => `${l.k.filter((x) => x >= 0).length}/${l.k.length}`).join(','), wd.levels.map((l) => l.use.length).join(',')]);
});

/** にわ r に 数+1 この みずを（ふれないように）置く。置けなければ null */
function over(p: ReturnType<typeof puzOf>, l: LevelDef, r: number): number[] | null {
  const need = l.k[r]! + 1;
  const cells = p.rc[r]!;
  const pick: number[] = [];
  const rec = (from: number): boolean => {
    if (pick.length === need) return true;
    for (let q = from; q < cells.length; q++) {
      const c = cells[q]!;
      const ax = pick.some((x) => Math.abs(x - c) === 1 && Math.floor(x / l.w) === Math.floor(c / l.w)) || pick.some((x) => Math.abs(x - c) === l.w);
      if (ax) continue;
      pick.push(c);
      if (rec(q + 1)) return true;
      pick.pop();
    }
    return false;
  };
  return rec(0) ? pick.slice() : null;
}

// でたらめ成功率: ワールド順に 下がる（5 面の 平均 = 常用対数の 平均 が 上がる）
const meanLog = worldOdds.map((o) => o.reduce((x, y) => x + y, 0) / o.length);
for (let i = 1; i < meanLog.length; i++) ok(meanLog[i]! > meanLog[i - 1]!, `でたらめ成功率が W${i} → W${i + 1} で 下がらない（${meanLog[i - 1]!.toFixed(2)} → ${meanLog[i]!.toFixed(2)}）`);
for (let i = 1; i < worldHard.length; i++) ok(worldHard[i]! > worldHard[i - 1]!, `難しさ（手筋の 重みの 合計）が W${i} → W${i + 1} で 上がらない（${worldHard[i - 1]!.toFixed(1)} → ${worldHard[i]!.toFixed(1)}）`);
ok(falseAlarm === 0, `正しい 途中の 状態で 赤が 出た ${falseAlarm} 回`);
ok(adjDetected === adjTrials, `みずの ならびを 赤に できない ${adjTrials - adjDetected}`);
ok(overDetected === overTrials, `数より 多い みずを 赤に できない ${overTrials - overDetected}`);
ok(fallback === 0, `手筋で 進めず 正解から 教えた ヒント ${fallback} 回`);
ok(longText === 0, `ヒントの 文が 長すぎる ${longText} 回`);
ok(total === 40, `面の 数 ${total}`);
ok(newUse >= Math.ceil(newUseTotal * 0.6), `2〜5 面目で ワールドの 新手筋を 使う 面が 少ない（${newUse}/${newUseTotal}）`);
void R;

console.log('ワールド | 盤 | 数字の あるにわ/にわ | 使った 手筋の 数');
for (const r of tbl) console.log(r.join(' | '));
console.log('難しさ（重みつきの 手筋の 回数）:');
for (const r of hardRows) console.log('  ' + r);
console.log('難しさ W 平均:', worldHard.map((x) => x.toFixed(1)).join(' → '));
console.log('でたらめ成功率（1 / 10^x の x, 5 面の 平均）:', meanLog.map((x) => x.toFixed(2)).join(' → '));
console.log(`2〜5 面目で その ワールドの 新手筋を 使う 面: ${newUse}/${newUseTotal}`);
console.log(`ヒント完走 最大 ${hintMax} 回 / 途中 ${partialRuns} 回・まちがいの あと ${mistakeRuns} 回 / 手筋で 進めず ${fallback} / 偽の 赤 ${falseAlarm}/${falseTrials} / みずの ならび 検出 ${adjDetected}/${adjTrials} / 数ごえ 検出 ${overDetected}/${overTrials}`);
if (fails.length) {
  console.log(`\n失敗 ${fails.length} 件`);
  for (const f of fails.slice(0, 40)) console.log(' ×', f);
  process.exit(1);
}
console.log('\nすべて OK');
