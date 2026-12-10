// ねこのいろさがし（色の エリアごとに ねこの 数が きまる 配置パズル）の 論理。実装 A: 手筋ごとの 推論 + 深さ優先。
// 実装 B（マスを 順に きめる 全探索）は scripts/audit.ts にある。2 つが 解の数・解・でたらめ成功率で 一致することを 毎回 確かめる。
//
// 盤 w×h（正方形）は 色の「エリア」に ぜんぶ 分けられて いる。各 マスには ねこが いる か いない か。
//   ルール 1: エリアごとに ねこの 数が きまっている（その 数ちょうど）
//   ルール 2: ねこは 周りの 8 マス（ななめも）で となりあわない
// 状態: val[c] = 0（まだ）/ 1（ねこなし = ×）/ 2（ねこ）。

export interface LevelDef {
  id: string; // '1-1'
  w: number;
  h: number;
  rm: number[]; // マスごとの エリアの 番号
  k: number[]; // エリアごとの ねこの 数（1 以上）
  sol: string; // w*h 文字。'#' ねこ / '.' なし
  use: number[]; // 解くのに つかった 手筋
}

export const R = { COUNT: 0, ADJ: 1, CAP: 2, COMMON: 3, PAIR: 4, TRY: 5, POS: 6 } as const;
export interface RuleMeta {
  id: number;
  name: string;
  text: string;
  world: number; // 登場する ワールド（0 始まり）
  w: number; // 難しさの 重み
}
export const RULES: RuleMeta[] = [
  { id: R.COUNT, name: '数が揃う', text: 'エリアの猫が揃ったら残りは猫なし。残りの数とマスが同じなら全部猫', world: 0, w: 0.3 },
  { id: R.ADJ, name: '周りは猫なし', text: '猫の周り 8 マスには猫はいない', world: 0, w: 0.4 },
  { id: R.CAP, name: 'はいりきらない', text: 'ここに猫を置くと（置かないと）エリアの猫が入りきらない', world: 1, w: 1.3 },
  { id: R.COMMON, name: '一緒の隣', text: 'エリアの猫はどこにいてもこのマスの隣 → ここは猫なし', world: 2, w: 1.6 },
  { id: R.PAIR, name: '二つまとめて', text: '隣り合う 2 つのエリアの猫をまとめて数えると入りきらない', world: 3, w: 1.8 },
  { id: R.TRY, name: 'ためしてみる', text: 'ここに猫を置く（置かない）と、すぐ矛盾する → 反対が正しい', world: 4, w: 3 },
  { id: R.POS, name: '並べ方調べ', text: 'エリアの猫の並べ方を全部調べて、矛盾する並べ方を消す。残った並べ方で必ず決まるマス', world: 5, w: 4 },
];
export const RULE_BY_ID: Record<number, RuleMeta> = Object.fromEntries(RULES.map((r) => [r.id, r]));
const ORDER: number[] = [R.COUNT, R.ADJ, R.CAP, R.COMMON, R.PAIR, R.TRY, R.POS];
const DEEP = (1 << R.TRY) | (1 << R.POS);
const SHALLOW = (1 << R.COUNT) | (1 << R.ADJ); // ためしてみる の 進め方（すぐ わかる 矛盾だけ）
/** ワールド wi（0 始まり）で 使える 手筋（そのワールドまでの ぜんぶ） */
export function allowOf(wi: number): number {
  let m = 0;
  for (const r of RULES) if (r.world <= wi) m |= 1 << r.id;
  return m;
}
export const levelAllow = (wi: number, _li = 0): number => allowOf(wi);
/** 解くのに 使える ぜんぶ（深い 手筋 = ためす・ならべかた しらべ は のぞく） */
export const BASE_RULES = RULES.reduce((m, r) => (DEEP & (1 << r.id) ? m : m | (1 << r.id)), 0);
const on = (allow: number, r: number): boolean => ((allow >> r) & 1) === 1;

export interface WorldText {
  name: string;
  teach: string;
}
export const WORLD_TEXT: WorldText[] = [
  { name: '猫の並べ方', teach: 'エリアの色ごとに猫の数が決まってる。猫の周り 8 マスには猫はいない' },
  { name: 'はいりきらない', teach: 'エリアに数ぶんの猫が入るか考える。狭いエリアは置ける場所が決まる' },
  { name: '一緒の隣', teach: 'エリアの猫がどこにいても隣になるマスは、猫なし' },
  { name: '二つまとめて', teach: '隣り合う 2 つのエリアをまとめて数えて、入りきるか考える' },
  { name: '試してみる', teach: 'ここに猫がいると考えて進めて矛盾したら、そこは猫なし' },
  { name: '並べ方調べ', teach: 'エリアの猫の並べ方を全部調べる。矛盾する並べ方を消すと決まるマスがある' },
  { name: '広いにわ', teach: '全部の手筋を組みあわせよう。大きな盤は、決まるところから少しずつ' },
  { name: 'しあげ', teach: '一番大きな盤。試す・並べ方調べも使って、猫を全部見つけよう' },
  { name: 'ひろい野原', teach: '大きな盤で、エリアの数をぎりぎりまで減らした面。手筋を順に組みあわせよう' },
  { name: 'ねこの森', teach: '少ないヒントで全部の手筋を使う、最後の盤。あわてず、決まるところから' },
];

// ---------------------------------------------------------------- 盤の 下ごしらえ
export interface Puz {
  w: number;
  h: number;
  N: number;
  nb: Int16Array; // 周りの 8 マス（なければ -1）。マスごとに 8 つ
  rm: Int16Array;
  nR: number;
  rc: number[][]; // エリアごとの マス
  k: Int16Array;
  rn: number[][]; // となりあう エリア（周りの 8 マスで ふれる）
}
export function puzOf(def: LevelDef): Puz {
  const { w, h } = def;
  const N = w * h;
  const nb = new Int16Array(N * 8).fill(-1);
  for (let r = 0; r < h; r++)
    for (let c = 0; c < w; c++) {
      let q = 0;
      for (let dr = -1; dr <= 1; dr++)
        for (let dc = -1; dc <= 1; dc++) {
          if (!dr && !dc) continue;
          const r2 = r + dr;
          const c2 = c + dc;
          if (r2 >= 0 && c2 >= 0 && r2 < h && c2 < w) nb[(r * w + c) * 8 + q++] = r2 * w + c2;
        }
    }
  const nR = def.k.length;
  const rc: number[][] = Array.from({ length: nR }, () => []);
  def.rm.forEach((r, i) => rc[r]!.push(i));
  const rnS: Set<number>[] = Array.from({ length: nR }, () => new Set());
  for (let i = 0; i < N; i++)
    for (let d = 0; d < 8; d++) {
      const y = nb[i * 8 + d]!;
      if (y >= 0 && def.rm[y] !== def.rm[i]) rnS[def.rm[i]!]!.add(def.rm[y]!);
    }
  return { w, h, N, nb, rm: Int16Array.from(def.rm), nR, rc, k: Int16Array.from(def.k), rn: rnS.map((s) => [...s].sort((a, b) => a - b)) };
}
export const initVal = (p: Puz): Int8Array => new Int8Array(p.N);

// ---------------------------------------------------------------- 小さな 道具
const catNb = (p: Puz, val: ArrayLike<number>, i: number): boolean => {
  for (let d = 0; d < 8; d++) {
    const y = p.nb[i * 8 + d]!;
    if (y >= 0 && val[y] === 2) return true;
  }
  return false;
};
const adj = (p: Puz, a: number, b: number): boolean => Math.abs(Math.floor(a / p.w) - Math.floor(b / p.w)) <= 1 && Math.abs((a % p.w) - (b % p.w)) <= 1 && a !== b;
const regStat = (p: Puz, val: ArrayLike<number>, r: number): { b: number; us: number[] } => {
  let b = 0;
  const us: number[] = [];
  for (const i of p.rc[r]!) {
    if (val[i] === 2) b++;
    else if (val[i] === 0) us.push(i);
  }
  return { b, us };
};
/** エリアの まだの マスの うち、ねこの となりでない（ねこを おける）マス */
const availOf = (p: Puz, val: ArrayLike<number>, r: number): number[] => regStat(p, val, r).us.filter((i) => !catNb(p, val, i));

// 最大の ねこの 数（周りの 8 マスで ふれない 並べかたの 最大）: 行ごとの 動的計画法（1 行の 並べかたは 横に ふれない 部分集合）
const POP = new Uint8Array(1 << 11);
for (let i = 1; i < POP.length; i++) POP[i] = POP[i >> 1]! + (i & 1);
const subsCache = new Map<number, Int32Array>();
function subsOf(mask: number): Int32Array {
  let s = subsCache.get(mask);
  if (s) return s;
  const out: number[] = [];
  let sub = mask;
  for (;;) {
    if ((sub & (sub << 1)) === 0) out.push(sub);
    if (sub === 0) break;
    sub = (sub - 1) & mask;
  }
  s = Int32Array.from(out);
  subsCache.set(mask, s);
  return s;
}
export function capOf(p: Puz, cells: ArrayLike<number>): number {
  const rows = new Int32Array(p.h);
  let r0 = p.h;
  let r1 = -1;
  for (let q = 0; q < cells.length; q++) {
    const c = cells[q]!;
    const r = Math.floor(c / p.w);
    rows[r] = rows[r]! | (1 << (c % p.w));
    if (r < r0) r0 = r;
    if (r > r1) r1 = r;
  }
  if (r1 < 0) return 0;
  let ps: Int32Array = Int32Array.of(0);
  let pb: number[] = [0];
  for (let r = r0; r <= r1; r++) {
    const subs = subsOf(rows[r]!);
    const cb = new Array<number>(subs.length);
    for (let a = 0; a < subs.length; a++) {
      const s = subs[a]!;
      let best = 0;
      for (let b = 0; b < ps.length; b++) {
        const q = ps[b]!;
        if ((q & s) === 0 && ((q << 1) & s) === 0 && ((q >> 1) & s) === 0 && pb[b]! > best) best = pb[b]!;
      }
      cb[a] = best + POP[s]!;
    }
    ps = subs;
    pb = cb;
  }
  return Math.max(...pb);
}

/** ルール違反が はっきり している か（手筋ではなく ルールの 検査） */
function contra(p: Puz, val: ArrayLike<number>): boolean {
  for (let i = 0; i < p.N; i++) if (val[i] === 2 && catNb(p, val, i)) return true;
  for (let r = 0; r < p.nR; r++) {
    const { b, us } = regStat(p, val, r);
    if (b > p.k[r]! || b + us.length < p.k[r]!) return true;
  }
  return false;
}

// ---------------------------------------------------------------- 手筋
export interface Inf {
  cell: number;
  v: 1 | 2;
  why: number[]; // 見る マス
  regs: number[]; // かかわる エリア
  text?: string;
  rule?: number;
}
export interface Step {
  rule: number;
  infs: Inf[];
}
type Out = Inf[];
export const CONTRA = 'contra' as const;
export type Found = Step | null | typeof CONTRA;

const unkCells = (p: Puz, val: ArrayLike<number>): number[] => {
  const o: number[] = [];
  for (let i = 0; i < p.N; i++) if (val[i] === 0) o.push(i);
  return o;
};

/** エリア（群）の 入りきらない 判定。U = ねこを おける マス、m = のこりの ねこ */
function capGroup(p: Puz, val: ArrayLike<number>, regs: number[], out: Out, rule: number): void {
  const U: number[] = [];
  let m = 0;
  for (const r of regs) {
    m += p.k[r]! - regStat(p, val, r).b;
    for (const i of availOf(p, val, r)) U.push(i);
  }
  if (m <= 0 || !U.length) return;
  const cap = capOf(p, U);
  const slack = cap - m;
  if (slack > 3) return;
  const mk = (cell: number, v: 1 | 2, text: string): Inf => ({ cell, v, why: U.slice(), regs: regs.slice(), text, rule });
  if (slack < 0) {
    out.push(mk(U[0]!, 1, ''), mk(U[0]!, 2, ''));
    return;
  }
  const nat = rule === R.PAIR ? 'この 2 つのエリアの猫が入りきらない' : 'エリアの猫が入りきらない';
  for (const x of U) {
    const near = U.filter((u) => u !== x && !adj(p, u, x));
    if (capOf(p, near) + 1 < m) out.push(mk(x, 1, `ここに猫を置くと ${nat} → 猫なし`));
    if (slack <= 0) {
      const rest = U.filter((u) => u !== x);
      if (capOf(p, rest) < m) out.push(mk(x, 2, `ここが猫なしだと ${nat} → 猫`));
    }
  }
}

const COLLECT: Record<number, (p: Puz, val: Int8Array, out: Out) => void> = {
  [R.COUNT]: (p, val, out) => {
    for (let r = 0; r < p.nR; r++) {
      const { b, us } = regStat(p, val, r);
      if (!us.length) continue;
      const k = p.k[r]!;
      const why = p.rc[r]!.slice();
      if (b === k) for (const u of us) out.push({ cell: u, v: 1, why, regs: [r], text: 'このエリアの猫は揃った → 残りは猫なし' });
      else if (b + us.length === k) for (const u of us) out.push({ cell: u, v: 2, why, regs: [r], text: '残りのマスの数と猫の数が同じ → 全部猫' });
    }
  },
  [R.ADJ]: (p, val, out) => {
    for (let i = 0; i < p.N; i++) {
      if (val[i] !== 2) continue;
      for (let d = 0; d < 8; d++) {
        const y = p.nb[i * 8 + d]!;
        if (y >= 0 && val[y] === 0) out.push({ cell: y, v: 1, why: [i], regs: [p.rm[i]!], text: '猫の周り 8 マスには猫はいない' });
      }
    }
  },
  [R.CAP]: (p, val, out) => {
    for (let r = 0; r < p.nR; r++) capGroup(p, val, [r], out, R.CAP);
  },
  [R.COMMON]: (p, val, out) => {
    for (let r = 0; r < p.nR; r++) {
      if (p.k[r]! - regStat(p, val, r).b < 1) continue;
      const U = availOf(p, val, r);
      if (!U.length) continue;
      const inU = new Set(U);
      for (let d = 0; d < 8; d++) {
        const x = p.nb[U[0]! * 8 + d]!;
        if (x < 0 || val[x] !== 0 || inU.has(x)) continue;
        if (U.every((u) => adj(p, u, x))) out.push({ cell: x, v: 1, why: U.slice(), regs: [r, p.rm[x]!], text: 'このエリアの猫はどこにいてもここの隣 → ここは猫なし' });
      }
    }
  },
  [R.PAIR]: (p, val, out) => {
    for (let a = 0; a < p.nR; a++) {
      if (p.k[a]! - regStat(p, val, a).b < 1) continue;
      for (const b of p.rn[a]!) {
        if (b <= a || p.k[b]! - regStat(p, val, b).b < 1) continue;
        capGroup(p, val, [a, b], out, R.PAIR);
      }
    }
  },
};

const wrapInfs = (rule: number, raw: Out): Found => {
  if (!raw.length) return null;
  return { rule, infs: raw };
};

/** 手筋 1 つぶん（そのときの 全部）を 見つける。状態が かわる ものだけ。矛盾を 見つけたら CONTRA。 */
export function findStep(p: Puz, val: Int8Array, allow: number): Found {
  const basic = allow & ~DEEP;
  for (const rule of ORDER) {
    if (!on(allow, rule)) continue;
    let raw: Out = [];
    if (rule === R.TRY) {
      const f = tryStep(p, val, basic & SHALLOW);
      if (f) return f;
      continue;
    }
    if (rule === R.POS) {
      const f = posStep(p, val, basic);
      if (f) return f;
      continue;
    }
    COLLECT[rule]!(p, val, (raw = []));
    if (!raw.length) continue;
    const seen = new Map<number, Inf>();
    const infs: Inf[] = [];
    for (const f of raw) {
      const cur = val[f.cell]!;
      if (cur !== 0) {
        if (cur !== f.v) return CONTRA;
        continue;
      }
      const prev = seen.get(f.cell);
      if (prev) {
        if (prev.v !== f.v) return CONTRA;
        continue;
      }
      seen.set(f.cell, f);
      infs.push(f);
    }
    const st = wrapInfs(rule, infs);
    if (st) return st;
  }
  return null;
}
function tryStep(p: Puz, val: Int8Array, allow: number): Found {
  const infs: Inf[] = [];
  for (const i of unkCells(p, val)) {
    for (const v of [2, 1] as const) {
      const t = val.slice();
      t[i] = v;
      if (propagate(p, t, allow).contra) {
        const o: 1 | 2 = v === 2 ? 1 : 2;
        infs.push({ cell: i, v: o, why: [i], regs: [p.rm[i]!], text: `ここに猫が ${v === 2 ? 'いる' : 'いない'}と進めて矛盾する → ${o === 1 ? '猫なし' : '猫'}` });
        break;
      }
    }
  }
  if (!infs.length) return null;
  return { rule: R.TRY, infs };
}
/** ならべかた しらべ: エリアの ねこの ならべかたを ぜんぶ 出して、進めて 矛盾する ものを 消す */
function posStep(p: Puz, val: Int8Array, allow: number): Found {
  for (let r = 0; r < p.nR; r++) {
    const m = p.k[r]! - regStat(p, val, r).b;
    if (m < 1) continue;
    const U = availOf(p, val, r);
    if (U.length < 2) continue;
    const arr = arrangements(p, U, m, 64);
    if (!arr || arr.length < 2) continue;
    const f = branches(p, val, allow, arr, r, R.POS, 'どの並べ方でもここは');
    if (f) return f;
  }
  return null;
}
function arrangements(p: Puz, U: number[], m: number, limit: number): number[][] | null {
  const out: number[][] = [];
  const pick: number[] = [];
  let over = false;
  const rec = (from: number): void => {
    if (over) return;
    if (pick.length === m) {
      if (out.length >= limit) over = true;
      else out.push(pick.slice());
      return;
    }
    for (let q = from; q < U.length; q++) {
      const c = U[q]!;
      if (pick.some((x) => adj(p, x, c))) continue;
      pick.push(c);
      rec(q + 1);
      pick.pop();
    }
  };
  rec(0);
  return over ? null : out;
}
/** 場合ごとに ねこを おいて 進める。矛盾しない 場合の どれでも 同じに きまる マスが 答え。全部 矛盾なら 矛盾 */
function branches(p: Puz, val: Int8Array, allow: number, cases: number[][], r: number, rule: number, say: string): Found {
  const res: Int8Array[] = [];
  for (const cs of cases) {
    const t = val.slice();
    for (const c of cs) t[c] = 2;
    for (const i of p.rc[r]!) if (t[i] === 0 && !cs.includes(i)) t[i] = 1;
    if (!propagate(p, t, allow).contra) res.push(t);
  }
  if (!res.length) return CONTRA;
  const infs: Inf[] = [];
  const why = cases.flat().filter((x, i, a) => a.indexOf(x) === i);
  for (let i = 0; i < p.N; i++) {
    if (val[i] !== 0) continue;
    const v0 = res[0]![i]!;
    if (v0 === 0) continue;
    if (res.every((t) => t[i] === v0)) infs.push({ cell: i, v: v0 as 1 | 2, why, regs: [r], text: `${say} ${v0 === 1 ? '猫なし' : '猫'}` });
  }
  return infs.length ? { rule, infs } : null;
}

export function applyStep(val: Int8Array, s: Step): void {
  for (const f of s.infs) val[f.cell] = f.v;
}

export function propagate(p: Puz, val: Int8Array, allow: number, trace?: Step[], onStep?: (s: Step) => boolean): { contra: boolean; used: Record<number, number> } {
  const used: Record<number, number> = {};
  for (let guard = 0; guard < 4000; guard++) {
    if (contra(p, val)) return { contra: true, used };
    const f = findStep(p, val, allow);
    if (f === null) break;
    if (f === CONTRA) return { contra: true, used };
    applyStep(val, f);
    used[f.rule] = (used[f.rule] ?? 0) + 1;
    trace?.push(f);
    if (onStep && onStep(f)) break;
  }
  return { contra: contra(p, val), used };
}

const decided = (p: Puz, val: ArrayLike<number>): boolean => {
  for (let i = 0; i < p.N; i++) if (val[i] === 0) return false;
  return true;
};

/** 手筋だけで（allow の 範囲で）最後まで 解けるか。used は 手筋ごとの 使った 回数 */
export function humanSolve(p: Puz, allow: number, disabled?: ReadonlySet<number>): { solved: boolean; used: Record<number, number>; val: Int8Array } {
  let a = allow;
  if (disabled) for (const r of disabled) a &= ~(1 << r);
  const val = initVal(p);
  const r = propagate(p, val, a);
  return { solved: !r.contra && decided(p, val) && validate(p, val), used: r.used, val };
}

// ---------------------------------------------------------------- 完成の 検算
/** 全体の 検算（実装 A 側）: val が 2 の マスを ねこ、それ以外を ねこなしと みて、ぜんぶの ルールを みたすか */
export function validate(p: Puz, val: ArrayLike<number>): boolean {
  for (let i = 0; i < p.N; i++) if (val[i] === 2 && catNb(p, val, i)) return false;
  for (let r = 0; r < p.nR; r++) {
    let b = 0;
    for (const i of p.rc[r]!) if (val[i] === 2) b++;
    if (b !== p.k[r]!) return false;
  }
  return true;
}
export const isSolved = (p: Puz, val: ArrayLike<number>): boolean => validate(p, val);

/** 解を すべて（limit まで）。実装 A: 手筋の 伝播（深い 手筋 以外）+ 深さ優先。 */
export function solveAll(p: Puz, limit = 2): string[] {
  const sols: string[] = [];
  const rec = (val: Int8Array): void => {
    if (sols.length >= limit) return;
    if (propagate(p, val, BASE_RULES).contra) return;
    let best = -1;
    let bu = 99;
    for (let r = 0; r < p.nR; r++) {
      const { us } = regStat(p, val, r);
      if (us.length > 0 && us.length < bu) {
        bu = us.length;
        best = us[0]!;
      }
    }
    if (best < 0) best = val.findIndex((x) => x === 0);
    if (best < 0) {
      if (validate(p, val)) sols.push(Array.from(val, (x) => (x === 2 ? '#' : '.')).join(''));
      return;
    }
    for (const x of [2, 1]) {
      const nx = val.slice();
      nx[best] = x;
      rec(nx);
    }
  };
  rec(initVal(p));
  return sols;
}

// ---------------------------------------------------------------- まちがい検出
export interface Errs {
  cells: Set<number>;
  regs: Set<number>; // 数が 合わなく なった エリア（ねこが 多すぎ・おけなく なった）
}
/** ルールに 反することが たしかな マスを 返す。正解に 向かう 途中の 状態では 何も 出さない（偽の 赤は 出さない）。 */
export function errorsOf(p: Puz, val: ArrayLike<number>): Errs {
  const cells = new Set<number>();
  const regs = new Set<number>();
  for (let i = 0; i < p.N; i++) {
    if (val[i] !== 2) continue;
    for (let d = 0; d < 8; d++) {
      const y = p.nb[i * 8 + d]!;
      if (y >= 0 && val[y] === 2) {
        cells.add(i);
        cells.add(y);
      }
    }
  }
  for (let r = 0; r < p.nR; r++) {
    const k = p.k[r]!;
    let b = 0;
    let free = 0;
    for (const i of p.rc[r]!) {
      if (val[i] === 2) b++;
      if (val[i] !== 1) free++; // ねこが いられる マス（ねこなしに していない）
    }
    if (b > k) {
      regs.add(r);
      for (const i of p.rc[r]!) if (val[i] === 2) cells.add(i);
    } else if (free < k) {
      regs.add(r);
      for (const i of p.rc[r]!) if (val[i] === 1) cells.add(i);
    }
  }
  return { cells, regs };
}

// ---------------------------------------------------------------- 自動 ×
/**
 * ルールだけで ×（ねこが いない）と きまる マス（1 = 自動 ×）。盤の 状態から 毎回 求める 派生表示で、保存・履歴・ヒント・検算には 使わない。
 *  1. ねこの 周りの 8 マス（ねこは 隣り合えない）
 *  2. ねこの 数が 目標に 達した エリアの 残りの マス
 * 手動の × は 数えない（空きマスだけが 対象）。連鎖の 推論は しない。
 */
export function autoCross(p: Puz, val: ArrayLike<number>): Uint8Array {
  const out = new Uint8Array(p.N);
  const cnt = new Int16Array(p.nR);
  for (let i = 0; i < p.N; i++) if (val[i] === 2) cnt[p.rm[i]!]!++;
  for (let i = 0; i < p.N; i++) {
    if (val[i] === 2) {
      for (let d = 0; d < 8; d++) {
        const y = p.nb[i * 8 + d]!;
        if (y >= 0 && val[y] === 0) out[y] = 1;
      }
    } else if (val[i] === 0 && cnt[p.rm[i]!]! >= p.k[p.rm[i]!]!) out[i] = 1;
  }
  return out;
}

// ---------------------------------------------------------------- ヒント
export type Hint =
  | { kind: 'done' }
  | { kind: 'mistake'; cells: number[]; text: string }
  | { kind: 'move'; rule: number; name: string; text: string; cells: number[]; cats: number[]; nots: number[]; regs: number[] };

/** val = 今の 盤（0 / 1 / 2）。sol = 正解（'#' / '.'）。 */
export function hintFor(p: Puz, val: Int8Array, sol: string, allow: number): Hint {
  if (isSolved(p, Int8Array.from(val, (v) => (v === 2 ? 2 : 0)))) return { kind: 'done' };
  const wrong: number[] = [];
  for (let i = 0; i < p.N; i++) if ((val[i] === 2 && sol[i] !== '#') || (val[i] === 1 && sol[i] === '#')) wrong.push(i);
  if (wrong.length) {
    const wl = wrong.filter((i) => val[i] === 2);
    return { kind: 'mistake', cells: wrong, text: wl.length ? 'ここの猫は違うみたい（オレンジのところ）。消すか、戻して見て' : 'ここの ×（猫なし）は違うみたい。ここには猫がいるよ' };
  }
  const cur = val.slice();
  const f = findStep(p, cur, allow);
  if (f && f !== CONTRA) {
    const m = RULE_BY_ID[f.rule]!;
    const text = f.infs[0]!.text ?? m.text;
    const why = [...new Set(f.infs.flatMap((x) => x.why))];
    // ヒント 1 回 = 1 箇所。同時に きまる マスが 複数でも、盤の 上から 左の 順で 先頭の 1 マスだけ 進める（のこりは 次の ヒント）
    const first = f.infs.reduce((a, b) => (b.cell < a.cell ? b : a));
    const regs = [...new Set(first.regs)];
    return {
      kind: 'move',
      rule: f.rule,
      name: m.name,
      text,
      cells: why,
      cats: first.v === 2 ? [first.cell] : [],
      nots: first.v === 1 ? [first.cell] : [],
      regs,
    };
  }
  // 手筋で 進めない とき（ふつうは 起きない）: 正解の ねこを 1 つ 教える
  for (let i = 0; i < p.N; i++) if (sol[i] === '#' && val[i] !== 2) return { kind: 'move', rule: -1, name: 'ここは猫', text: 'ここに猫がいる', cells: [], cats: [i], nots: [], regs: [p.rm[i]!] };
  return { kind: 'done' };
}

// ---------------------------------------------------------------- でたらめ成功率
const lgC = (n: number, k: number): number => {
  let s = 0;
  for (let i = 0; i < k; i++) s += Math.log10((n - i) / (i + 1));
  return s;
};
/** エリアごとに でたらめに ねこを えらんで ぴったり あたる 確率の 常用対数の 符号を かえた もの = Σ log10 C(エリアの マス, 数) */
export function randomLog10(p: Puz): number {
  let s = 0;
  for (let r = 0; r < p.nR; r++) s += lgC(p.rc[r]!.length, p.k[r]!);
  return s;
}

// ---------------------------------------------------------------- 画面用の 小道具
/** エリアごとの ねこの 数（いま おいた） */
export function catCounts(p: Puz, val: ArrayLike<number>): number[] {
  const c = new Array<number>(p.nR).fill(0);
  for (let i = 0; i < p.N; i++) if (val[i] === 2) c[p.rm[i]!]!++;
  return c;
}
/** そろった エリアの 数 / エリアの 数 */
export function regionProgress(p: Puz, val: ArrayLike<number>): { done: number; all: number } {
  const c = catCounts(p, val);
  let done = 0;
  for (let r = 0; r < p.nR; r++) if (c[r] === p.k[r]) done++;
  return { done, all: p.nR };
}

/** 面の 説明（1 面目は ワールドの 説明、2〜5 面目は その 面で 使う いちばん あたらしい 手筋）。 */
export function tipFor(wi: number, li: number, use: number[]): string {
  if (li === 0) return WORLD_TEXT[wi]!.teach;
  const cand = use.filter((r) => r !== R.COUNT && r !== R.ADJ);
  if (!cand.length) return WORLD_TEXT[wi]!.teach;
  cand.sort((a, b) => RULE_BY_ID[b]!.world - RULE_BY_ID[a]!.world || b - a);
  return `手筋「${RULE_BY_ID[cand[0]!]!.name}」`;
}
export const WORLD_NAMES = WORLD_TEXT.map((w) => w.name);
