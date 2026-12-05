// 監査（npm test）。実装 A（src/logic.ts: 手筋の推論 + 深さ優先）と、まったく別の 実装 B
// （この ファイル: マスを 左上から 順に ねこ / なしと きめて いく 全探索）が 一致することを 確かめる。
//   一致させるもの: 解の数（1）・解・でたらめ成功率（BigInt で 正確に 数える）
// そのうえで 面の 並び・各 ワールドの 手筋の 必須性・ヒント完走（途中・まちがいの あと）・まちがい検出・難しさの 上がり幅・エリアの 色を 測る。
import { readFileSync } from 'node:fs';
import { COLORS, COUNT_COLOR, deltaE, labOf } from '../src/colors.ts';
import { RULE_BY_ID, WORLD_TEXT, errorsOf, hintFor, humanSolve, isSolved, levelAllow, puzOf, randomLog10, solveAll, type LevelDef } from '../src/logic.ts';
import { mulberry32 } from '../src/rng.ts';
import { PLAN } from './plan.ts';
import { hardOf } from './hard.ts';

const worlds = JSON.parse(readFileSync(new URL('../src/levels.json', import.meta.url), 'utf8')) as { name: string; levels: LevelDef[] }[];
const fails: string[] = [];
const ok = (cond: boolean, msg: string): void => {
  if (!cond) fails.push(msg);
};

// ====== 実装 B ======
/** 全部の 解（'#' / '.' の 文字列）。左上から 1 マスずつ きめ、その 場で 確かめられる 条件で 枝を 切る。 */
function solveB(d: LevelDef, limit = 3): string[] {
  const { w, h } = d;
  const N = w * h;
  const nR = d.k.length;
  const g = new Array<number>(N).fill(-1); // -1 まだ / 0 なし / 1 ねこ
  const blk = new Array<number>(nR).fill(0);
  const rem = new Array<number>(nR).fill(0);
  for (const r of d.rm) rem[r]!++;
  const sols: string[] = [];
  const at = (r: number, c: number): number => (r < 0 || c < 0 || r >= h || c >= w ? -2 : g[r * w + c]!);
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
      if (v === 1 && (at(r - 1, c - 1) === 1 || at(r - 1, c) === 1 || at(r - 1, c + 1) === 1 || at(r, c - 1) === 1)) continue;
      g[i] = v;
      rem[room]!--;
      if (v === 1) blk[room]!++;
      if (blk[room]! <= kk && blk[room]! + rem[room]! >= kk) rec(i + 1);
      g[i] = -1;
      rem[room]!++;
      if (v === 1) blk[room]!--;
    }
  };
  rec(0);
  return sols;
}

/** 正解を ルールどおりに 検算（B 流: 周りの 8 マスを 自分で 数える） */
function checkSolB(d: LevelDef): string | null {
  const { w, h, sol } = d;
  const cat = (r: number, c: number): boolean => r >= 0 && c >= 0 && r < h && c < w && sol[r * w + c] === '#';
  for (let r = 0; r < h; r++)
    for (let c = 0; c < w; c++) if (cat(r, c) && (cat(r + 1, c - 1) || cat(r + 1, c) || cat(r + 1, c + 1) || cat(r, c + 1))) return 'ねこが となりあっている';
  const cnt = new Array<number>(d.k.length).fill(0);
  for (let i = 0; i < w * h; i++) if (sol[i] === '#') cnt[d.rm[i]!]!++;
  for (let r = 0; r < d.k.length; r++) if (d.k[r] !== cnt[r]) return `エリア ${r} の 数 ${d.k[r]} != ${cnt[r]}`;
  return null;
}

/** B の でたらめ成功率: Π C(エリアの マス, 数) を BigInt で 正確に 数えて 常用対数 */
function oddsB(d: LevelDef): number {
  const size = new Array<number>(d.k.length).fill(0);
  for (const r of d.rm) size[r]!++;
  const tri: bigint[][] = [[1n]];
  for (let n = 1; n <= 90; n++) {
    tri[n] = [1n];
    for (let k = 1; k <= n; k++) tri[n]![k] = tri[n - 1]![k - 1]! + (tri[n - 1]![k] ?? 0n);
  }
  let num = 1n;
  d.k.forEach((k, r) => {
    num *= tri[size[r]!]![k]!;
  });
  const s = num.toString();
  const lead = Number(s.slice(0, 15)) / 10 ** Math.min(14, s.length - 1);
  return s.length - 1 + Math.log10(lead);
}

/** エリアが たて・よこで つながって いるか */
function connected(d: LevelDef, r: number): boolean {
  const cs = d.rm.map((x, i) => (x === r ? i : -1)).filter((i) => i >= 0);
  const seen = new Set<number>([cs[0]!]);
  const st = [cs[0]!];
  while (st.length) {
    const c = st.pop()!;
    const rr = Math.floor(c / d.w);
    const cc = c % d.w;
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const r2 = rr + dr;
      const c2 = cc + dc;
      if (r2 < 0 || c2 < 0 || r2 >= d.h || c2 >= d.w) continue;
      const y = r2 * d.w + c2;
      if (d.rm[y] === r && !seen.has(y)) {
        seen.add(y);
        st.push(y);
      }
    }
  }
  return seen.size === cs.length;
}

// ====== 面の 検査 ======
const tbl: string[][] = [];
ok(worlds.length === 10, `ワールド数 ${worlds.length}`);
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
let maxRegs = 0;
let zeroLevels = 0;
const rnd = mulberry32(777);
const RISE = 2.0; // 前の 面より これを こえて 難しくなる 上がり幅は 許さない
const FALL = 0.45; // 前の 面の これより 下がる 逆転も 許さない
const INK_Y = labOf('#3b2a3c').Y;

// 色: 12 色の 明るさ（ねこ・× の インクと の コントラスト）と 色の ちがい
{
  let minContrast = 1e9;
  for (const c of COLORS) minContrast = Math.min(minContrast, (labOf(c.hex).Y + 0.05) / (INK_Y + 0.05));
  ok(minContrast >= 4.5, `色と インクの コントラストが 足りない（${minContrast.toFixed(2)}）`);
  console.log(`色: ${COLORS.length} 色、インクとの コントラスト 最小 ${minContrast.toFixed(2)}`);
  // ねこの かず（0〜5）ごとの 色は ぜんぶ ちがい、色の ちがい ΔE は 20 以上
  let mn = 1e9;
  for (let i = 0; i < COUNT_COLOR.length; i++) for (let j = i + 1; j < COUNT_COLOR.length; j++) mn = Math.min(mn, deltaE(COUNT_COLOR[i]!, COUNT_COLOR[j]!));
  ok(new Set(COUNT_COLOR).size === COUNT_COLOR.length, 'かずごとの 色が 重なる');
  ok(mn >= 20, `かずごとの 色が ちかい（ΔE ${mn.toFixed(1)}）`);
  console.log(`かずごとの 色（0〜5 ひき）: 色の ちがい 最小 ΔE ${mn.toFixed(1)}`);
}

worlds.forEach((wd, wi) => {
  const pl = PLAN[wi]!;
  ok(wd.levels.length === 10, `W${wi + 1} の 面数 ${wd.levels.length}`);
  const odds: number[] = [];
  wd.levels.forEach((l, li) => {
    total++;
    const id = `${wi + 1}-${li + 1}`;
    ok(l.id === id, `id ${l.id} != ${id}`);
    const { w, h } = l;
    const N = w * h;
    ok(w === h && w === pl.sizes[li], `${id} 盤 ${w}×${h}`);
    ok(w >= 6 && w <= 9, `${id} 盤の 大きさ ${w}（6〜9。320 幅で マス 34px 以上に なるのは 9 まで）`);
    ok(l.sol.length === N && l.rm.length === N, `${id} 長さ`);
    const nR = l.k.length;
    ok(Math.max(...l.rm) + 1 === nR && new Set(l.rm).size === nR, `${id} エリアの 番号`);
    ok(nR >= 3 && nR <= COLORS.length, `${id} エリアの 数 ${nR}`);
    for (let r = 0; r < nR; r++) ok(connected(l, r), `${id} エリア ${r} が つながって いない`);
    const zeros = l.k.filter((x) => x === 0).length;
    ok(zeros <= pl.maxZero, `${id} ねこ 0 ひきの エリアが ${zeros} つ`);
    if (zeros) zeroLevels++;
    ok(l.k.every((x) => x >= 0 && x <= pl.maxK), `${id} ねこの 数`);
    maxRegs = Math.max(maxRegs, nR);
    const bad = checkSolB(l);
    ok(bad === null, `${id} 正解が ルール違反: ${bad}`);
    // 色は ねこの かずで きまる（MZ-10）。どの かずも COUNT_COLOR の 範囲に 入る
    ok(l.k.every((x) => x <= COUNT_COLOR.length - 1), `${id} ねこの かずに 色が ない`);
    const p = puzOf(l);
    // A / B の 解
    const a = solveAll(p, 2);
    const b = solveB(l);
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
        ok(hh.cats.every((c) => l.sol[c] === '#' && val[c] !== 2) && hh.nots.every((c) => l.sol[c] === '.' && val[c] !== 1), `${id} ヒントが 正解と ちがう`);
        for (const c of hh.cats) val[c] = 2;
        for (const c of hh.nots) val[c] = 1;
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
        for (const c of hh.cats) val[c] = 2;
        for (const c of hh.nots) val[c] = 1;
      }
      ok(isSolved(p, val), `${id} 途中 / まちがいの あとから 完走できない`);
    }
    // まちがい検出: 正解に 向かう 途中の 状態では 赤が 出ない
    for (let r = 0; r < 25; r++) {
      const val = new Int8Array(N);
      for (let i = 0; i < N; i++) if (rnd() < 0.6) val[i] = l.sol[i] === '#' ? 2 : rnd() < 0.5 ? 1 : 0;
      falseTrials++;
      const e = errorsOf(p, val);
      if (e.cells.size || e.regs.size) falseAlarm++;
    }
    // ねこの ならび（たて・よこ・ななめ）は 赤に なる
    for (let r = 0; r < 6; r++) {
      const val = new Int8Array(N);
      const rr = Math.floor(rnd() * (h - 1));
      const cc = Math.floor(rnd() * (w - 1));
      const dd = [1, w, w + 1][r % 3]!;
      const a0 = rr * w + cc;
      val[a0] = 2;
      val[a0 + dd] = 2;
      adjTrials++;
      const e = errorsOf(p, val);
      if (e.cells.has(a0) && e.cells.has(a0 + dd)) adjDetected++;
    }
    // 数より 多い ねこは 赤に なる（ふれない 位置に 数+1 ひき 置ける とき）
    for (let r0 = 0; r0 < nR; r0++) {
      const cells = over(p, l, r0);
      if (cells === null) continue;
      const val = new Int8Array(N);
      for (const c of cells) val[c] = 2;
      overTrials++;
      const e = errorsOf(p, val);
      if (cells.every((c) => e.cells.has(c)) && e.regs.has(r0)) overDetected++;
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
  tbl.push([
    `W${wi + 1} ${WORLD_TEXT[wi]!.name}`,
    wd.levels.map((l) => `${l.w}×${l.h}`).join(','),
    wd.levels.map((l) => l.k.length).join(','),
    wd.levels.map((l) => l.k.reduce((x, y) => x + y, 0)).join(','),
    wd.levels.map((l) => l.use.filter((r) => r >= 2).map((r) => RULE_BY_ID[r]!.name[0]).join('') || '-').join(','),
  ]);
});

/** エリア r に 数+1 ひきの ねこを（ふれないように）置く。置けなければ null */
function over(p: ReturnType<typeof puzOf>, l: LevelDef, r: number): number[] | null {
  const need = l.k[r]! + 1;
  const cells = p.rc[r]!;
  const pick: number[] = [];
  const near = (x: number, c: number): boolean => Math.abs(Math.floor(x / l.w) - Math.floor(c / l.w)) <= 1 && Math.abs((x % l.w) - (c % l.w)) <= 1;
  const rec = (from: number): boolean => {
    if (pick.length === need) return true;
    for (let q = from; q < cells.length; q++) {
      const c = cells[q]!;
      if (pick.some((x) => near(x, c))) continue;
      pick.push(c);
      if (rec(q + 1)) return true;
      pick.pop();
    }
    return false;
  };
  return rec(0) ? pick.slice() : null;
}

// 100 面を 通した 並び: ワールドの 境目でも 急な 山・大きな 逆転を 作らない
{
  const all = worlds.flatMap((w) => w.levels.map((l) => hardOf(l)));
  all.forEach((x, k) => {
    if (k === 0 || k % 10 === 0) return;
  });
  for (let k = 10; k < all.length; k += 10) {
    ok(all[k]! <= all[k - 1]! * RISE + 1, `${k + 1} 面目 ワールドの 境目で 急な 山（${all[k - 1]!.toFixed(1)} → ${all[k]!.toFixed(1)}）`);
    ok(all[k]! >= all[k - 1]! * 0.4 - 0.5, `${k + 1} 面目 ワールドの 境目で 大きく 下がった（${all[k - 1]!.toFixed(1)} → ${all[k]!.toFixed(1)}）`);
  }
  // 10 面ごとの 移動平均が 上がり続ける（5 面ずつ ずらして も）
  const win = (a: number): number => all.slice(a, a + 10).reduce((x, y) => x + y, 0) / 10;
  for (let a = 5; a + 10 <= all.length; a += 5) ok(win(a) > win(a - 5) - 0.5, `${a + 1}〜${a + 10} 面の 難しさの 平均が 前の 5 面ずらしより 下がった（${win(a - 5).toFixed(1)} → ${win(a).toFixed(1)}）`);
  const last10 = all.slice(90).reduce((x, y) => x + y, 0) / 10;
  ok(all[99]! >= Math.max(...all.slice(0, 99)) * 0.9, `100 面目が 一番 むずかしい 部類で ない（${all[99]!.toFixed(1)}）`);
  ok(last10 >= Math.max(...worlds.slice(0, 9).map((w) => w.levels.reduce((x, l) => x + hardOf(l), 0) / 10)), '最後の ワールドが 一番 むずかしく ない');
}

// でたらめ成功率: ワールド順に 下がる（10 面の 平均 = 常用対数の 平均 が 上がる）
const meanLog = worldOdds.map((o) => o.reduce((x, y) => x + y, 0) / o.length);
for (let i = 1; i < meanLog.length; i++) ok(meanLog[i]! > meanLog[i - 1]!, `でたらめ成功率が W${i} → W${i + 1} で 下がらない（${meanLog[i - 1]!.toFixed(2)} → ${meanLog[i]!.toFixed(2)}）`);
for (let i = 1; i < worldHard.length; i++) ok(worldHard[i]! > worldHard[i - 1]!, `難しさ（手筋の 重みの 合計）が W${i} → W${i + 1} で 上がらない（${worldHard[i - 1]!.toFixed(1)} → ${worldHard[i]!.toFixed(1)}）`);
ok(falseAlarm === 0, `正しい 途中の 状態で 赤が 出た ${falseAlarm} 回`);
ok(adjDetected === adjTrials, `ねこの ならびを 赤に できない ${adjTrials - adjDetected}`);
ok(overDetected === overTrials, `数より 多い ねこを 赤に できない ${overTrials - overDetected}`);
ok(fallback === 0, `手筋で 進めず 正解から 教えた ヒント ${fallback} 回`);
ok(longText === 0, `ヒントの 文が 長すぎる ${longText} 回`);
ok(total === 100, `面の 数 ${total}`);
ok(newUse >= Math.ceil(newUseTotal * 0.6), `2〜10 面目で ワールドの 新手筋を 使う 面が 少ない（${newUse}/${newUseTotal}）`);

console.log('ワールド | 盤 | エリア数 | ねこの 数 | 使った 手筋（CAP=は COMMON=い PAIR=ふ TRY=た POS=な の 頭文字）');
for (const r of tbl) console.log(r.join(' | '));
console.log('難しさ（重みつきの 手筋の 回数）:');
for (const r of hardRows) console.log('  ' + r);
console.log('難しさ W 平均:', worldHard.map((x) => x.toFixed(1)).join(' → '));
console.log('でたらめ成功率（1 / 10^x の x, 10 面の 平均）:', meanLog.map((x) => x.toFixed(2)).join(' → '));
console.log(`2〜10 面目で その ワールドの 新手筋を 使う 面: ${newUse}/${newUseTotal}`);
console.log(`エリア数 最大 ${maxRegs} / ねこ 0 ひきの エリアが ある 面 ${zeroLevels}/100`);
console.log(`ヒント完走 最大 ${hintMax} 回 / 途中 ${partialRuns} 回・まちがいの あと ${mistakeRuns} 回 / 手筋で 進めず ${fallback} / 偽の 赤 ${falseAlarm}/${falseTrials} / ねこの ならび 検出 ${adjDetected}/${adjTrials} / 数ごえ 検出 ${overDetected}/${overTrials}`);
if (fails.length) {
  console.log(`\n失敗 ${fails.length} 件`);
  for (const f of fails.slice(0, 40)) console.log(' ×', f);
  process.exit(1);
}
console.log('\nすべて OK');
