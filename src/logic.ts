// ねこのみずたまり（部屋ごとに黒マスの数が決まる塗りつぶしパズル系）の 論理。実装 A: 手筋ごとの 推論 + 深さ優先。
// 実装 B（マスを 順に きめる 全探索）は scripts/audit.ts にある。2 つが 解の数・解・でたらめ成功率で 一致することを 毎回 確かめる。
//
// 盤 w×h は 長方形の「にわ」（部屋）に 区切られて いる。各マスは 「みず（みずたまり）」か「かわいた じめん」。
//   ルール 1: 数字の ある にわは、その 数の マスが みず
//   ルール 2: みずは たて・よこで ふれない
//   ルール 3: かわいた マスは ひとつに つながる（猫の 道）
//   ルール 4（W5〜）: かわいた マスの まっすぐな 道は、にわを 3 つ つらぬけない
// 状態: val[c] = 0（まだ）/ 1（かわいた）/ 2（みず）。

export interface LevelDef {
  id: string; // '1-1'
  w: number;
  h: number;
  rm: number[]; // マスごとの にわの 番号
  k: number[]; // にわごとの 数。-1 = 数なし
  sol: string; // w*h 文字。'#' みず / '.' かわいた
  use: number[]; // 解くのに つかった 手筋
}

export const R = { COUNT: 0, ADJ: 1, CAP: 2, DEAD: 3, CONN: 4, LINE: 5, TRY: 6, POS: 7, CASE: 8 } as const;
export interface RuleMeta {
  id: number;
  name: string;
  text: string;
  world: number; // 登場する ワールド（0 始まり）
  w: number; // 難しさの 重み
}
export const RULES: RuleMeta[] = [
  { id: R.COUNT, name: '数を そろえる', text: 'にわの 数が そろったら のこりは かわいた。のこりの 数と マスが おなじなら ぜんぶ みず', world: 0, w: 0.3 },
  { id: R.ADJ, name: 'となりは かわいた', text: 'みずの たて・よこの となりは かわいた', world: 0, w: 0.4 },
  { id: R.CAP, name: 'はいりきらない', text: 'ここを かわかすと にわの みずが 入りきらない → みず。みずに すると のこりが 入りきらない → かわいた', world: 1, w: 1.3 },
  { id: R.DEAD, name: '行きどまり', text: 'かわいた マスの まわりが ふさがれて 出口が ひとつなら、そこも かわいた', world: 2, w: 1.4 },
  { id: R.CONN, name: '道を つなぐ', text: 'ここを みずに すると かわいた 道が とぎれる → かわいた', world: 3, w: 2.4 },
  { id: R.LINE, name: 'つらぬけない', text: 'まっすぐな かわいた 道が にわを 3 つ つらぬくのは だめ。のこりが 1 マスなら そこが みず', world: 4, w: 1.6 },
  { id: R.TRY, name: 'ためしてみる', text: 'ここを みずに（かわいたに）すると 進めて 矛盾する → 反対が 正しい', world: 5, w: 1.2 },
  { id: R.POS, name: 'ならべかた しらべ', text: 'にわの みずの ならべかたを ぜんぶ しらべる。まっすぐな 道の きまりに ぶつかる ならべかたを 消すと、のこった ならべかたで かならず みず（かわいた）の マスが きまる', world: 6, w: 8 },
  { id: R.CASE, name: 'ばあいわけ', text: '2 つの うち どちらが みずでも 同じに きまる マスは そう きまる', world: 7, w: 2.5 },
];
export const RULE_BY_ID: Record<number, RuleMeta> = Object.fromEntries(RULES.map((r) => [r.id, r]));
const ORDER: number[] = [R.COUNT, R.ADJ, R.CAP, R.DEAD, R.LINE, R.POS, R.CONN, R.CASE, R.TRY];
export const LINE_WORLD = 4; // この ワールドから ルール 4（つらぬけない）が ある
/** ワールド wi（0 始まり）で 使える 手筋。TRY（ためしてみる）は tryOk の ときだけ。 */
export function allowOf(wi: number, tryOk = false): number {
  let m = 0;
  for (const r of RULES) if (r.world <= wi && (r.id !== R.TRY || tryOk)) m |= 1 << r.id;
  return m;
}
/** 面（ワールド wi・面 li、どちらも 0 始まり）で 使える 手筋。ためしてみるは W6 の ぜんぶと W8 の 2 面目から。 */
export const levelAllow = (wi: number, li: number): number => allowOf(wi, wi === 5 || (wi === 7 && li >= 1));
/** 解くのに 使える ぜんぶ（ためす・ばあいわけ は のぞく） */
export const BASE_RULES = RULES.reduce((m, r) => (r.id === R.TRY || r.id === R.CASE ? m : m | (1 << r.id)), 0);
const on = (allow: number, r: number): boolean => ((allow >> r) & 1) === 1;

export interface WorldText {
  name: string;
  teach: string;
}
export const WORLD_TEXT: WorldText[] = [
  { name: 'みずたまりの ならべかた', teach: 'にわの 数だけ みずたまりを おく。みずたまりの となりは かわいた' },
  { name: 'はいりきらない', teach: 'にわに 数の ぶんだけ ならべられるか 考える。せまい にわは 入る 場所が きまる' },
  { name: 'ひとつながりの 道', teach: 'かわいた 地面は ひとつに つながる。まわりが ふさがれた かわいたの 出口は かわいた' },
  { name: 'とぎれない 道', teach: 'みずに すると かわいた 道が とぎれる マスは かわいた' },
  { name: 'つらぬけない 道', teach: '新ルール。まっすぐな かわいた 道は、にわを 3 つ つらぬけない' },
  { name: 'ためして みる', teach: 'ここを みずと 考えて 進めて 矛盾したら、そこは かわいた' },
  { name: 'ならべかた しらべ', teach: 'にわの みずの ならべかたを ぜんぶ しらべる。まっすぐな 道の きまりで 消える ならべかたも ある' },
  { name: 'ばあいわけ', teach: 'どちらが みずでも 同じに きまる マスを さがす' },
];

// ---------------------------------------------------------------- 盤の 下ごしらえ
export interface Puz {
  w: number;
  h: number;
  N: number;
  nb: Int16Array; // 上 下 左 右（なければ -1）
  rm: Int16Array;
  nR: number;
  rc: number[][]; // にわごとの マス
  k: Int16Array;
  line: boolean;
  win: number[][]; // つらぬく 窓（前のマス + にわの 行・列ぜんぶ + 後ろの マス）。line の ときだけ
}
export const lineOf = (id: string): boolean => Number(id.split('-')[0]) - 1 >= LINE_WORLD;
export function puzOf(def: LevelDef): Puz {
  const { w, h } = def;
  const N = w * h;
  const nb = new Int16Array(N * 4).fill(-1);
  for (let r = 0; r < h; r++)
    for (let c = 0; c < w; c++) {
      const i = r * w + c;
      if (r > 0) nb[i * 4] = i - w;
      if (r < h - 1) nb[i * 4 + 1] = i + w;
      if (c > 0) nb[i * 4 + 2] = i - 1;
      if (c < w - 1) nb[i * 4 + 3] = i + 1;
    }
  const nR = def.k.length;
  const rc: number[][] = Array.from({ length: nR }, () => []);
  def.rm.forEach((r, i) => rc[r]!.push(i));
  const line = lineOf(def.id);
  const win: number[][] = [];
  if (line) {
    for (const cells of rc) {
      let r0 = h;
      let r1 = -1;
      let c0 = w;
      let c1 = -1;
      for (const i of cells) {
        const r = Math.floor(i / w);
        const c = i % w;
        r0 = Math.min(r0, r);
        r1 = Math.max(r1, r);
        c0 = Math.min(c0, c);
        c1 = Math.max(c1, c);
      }
      if (c0 > 0 && c1 < w - 1) for (let r = r0; r <= r1; r++) win.push(Array.from({ length: c1 - c0 + 3 }, (_, q) => r * w + c0 - 1 + q));
      if (r0 > 0 && r1 < h - 1) for (let c = c0; c <= c1; c++) win.push(Array.from({ length: r1 - r0 + 3 }, (_, q) => (r0 - 1 + q) * w + c));
    }
  }
  return { w, h, N, nb, rm: Int16Array.from(def.rm), nR, rc, k: Int16Array.from(def.k), line, win };
}
export const initVal = (p: Puz): Int8Array => new Int8Array(p.N);

// ---------------------------------------------------------------- 小さな 道具
const blackNb = (p: Puz, val: ArrayLike<number>, i: number): boolean => {
  for (let d = 0; d < 4; d++) {
    const y = p.nb[i * 4 + d]!;
    if (y >= 0 && val[y] === 2) return true;
  }
  return false;
};
const adj = (p: Puz, a: number, b: number): boolean => {
  for (let d = 0; d < 4; d++) if (p.nb[a * 4 + d] === b) return true;
  return false;
};
const roomStat = (p: Puz, val: ArrayLike<number>, r: number): { b: number; us: number[] } => {
  let b = 0;
  const us: number[] = [];
  for (const i of p.rc[r]!) {
    if (val[i] === 2) b++;
    else if (val[i] === 0) us.push(i);
  }
  return { b, us };
};
/** 窓の 中の みず の 有無と まだの マス */
const winStat = (val: ArrayLike<number>, wn: number[]): { black: boolean; us: number[] } => {
  const us: number[] = [];
  for (const i of wn) {
    if (val[i] === 2) return { black: true, us };
    if (val[i] === 0) us.push(i);
  }
  return { black: false, us };
};

// 最大の 独立集合 = マスの 数 − 最大マッチング（盤の マスは 市松で 2 色に 分かれる）
const memb = new Int32Array(4096);
const vis = new Int32Array(4096);
const mate = new Int32Array(4096);
let memId = 0;
let visId = 0;
function mis(p: Puz, cells: number[]): number {
  const id = ++memId;
  for (const c of cells) {
    memb[c] = id;
    mate[c] = -1;
  }
  const aug = (a: number, depth = 0): boolean => {
    if (depth > 300) throw new Error('mis depth ' + JSON.stringify({ cells, w: p.w }));
    for (let d = 0; d < 4; d++) {
      const b = p.nb[a * 4 + d]!;
      if (b < 0 || memb[b] !== id || vis[b] === visId) continue;
      vis[b] = visId;
      if (mate[b]! < 0 || aug(mate[b]!, depth + 1)) {
        mate[b] = a;
        return true;
      }
    }
    return false;
  };
  let m = 0;
  for (const a of cells) {
    if ((Math.floor(a / p.w) + (a % p.w)) % 2 !== 0) continue;
    visId++;
    if (aug(a)) m++;
  }
  return cells.length - m;
}

/** かわいた マスの つながり: 「みずでない マス」の なかで、かわいたと きまった マスが ぜんぶ つながるか */
function whitesLinked(p: Puz, val: ArrayLike<number>): boolean {
  let s = -1;
  let total = 0;
  for (let i = 0; i < p.N; i++)
    if (val[i] === 1) {
      total++;
      if (s < 0) s = i;
    }
  if (total <= 1) return true;
  const seen = new Uint8Array(p.N);
  const st = [s];
  seen[s] = 1;
  let got = 0;
  while (st.length) {
    const c = st.pop()!;
    if (val[c] === 1) got++;
    for (let d = 0; d < 4; d++) {
      const y = p.nb[c * 4 + d]!;
      if (y >= 0 && val[y] !== 2 && !seen[y]) {
        seen[y] = 1;
        st.push(y);
      }
    }
  }
  return got === total;
}

/** ルール違反が はっきり している か（手筋ではなく ルールの 検査） */
function contra(p: Puz, val: ArrayLike<number>): boolean {
  for (let i = 0; i < p.N; i++) if (val[i] === 2 && blackNb(p, val, i)) return true;
  for (let r = 0; r < p.nR; r++) {
    const k = p.k[r]!;
    if (k < 0) continue;
    const { b, us } = roomStat(p, val, r);
    if (b > k || b + us.length < k) return true;
  }
  for (const wn of p.win) {
    const s = winStat(val, wn);
    if (!s.black && !s.us.length) return true;
  }
  return !whitesLinked(p, val);
}

// ---------------------------------------------------------------- 手筋
export interface Inf {
  cell: number;
  v: 1 | 2;
  why: number[];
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
const candOf = (p: Puz, val: ArrayLike<number>, us: number[]): number[] => us.filter((i) => !blackNb(p, val, i));

/** つなぎ目（切ると かわいた マスが わかれる マス）: 反復の Tarjan */
function cutCells(p: Puz, val: ArrayLike<number>, out: Out): void {
  let root = -1;
  for (let i = 0; i < p.N; i++)
    if (val[i] === 1) {
      root = i;
      break;
    }
  if (root < 0) return;
  const disc = new Int32Array(p.N).fill(-1);
  const low = new Int32Array(p.N);
  const par = new Int32Array(p.N).fill(-1);
  const wsub = new Int32Array(p.N);
  const wfirst = new Int32Array(p.N).fill(-1);
  const it = new Int8Array(p.N);
  let t = 0;
  const st = [root];
  disc[root] = low[root] = t++;
  if (val[root] === 1) {
    wsub[root] = 1;
    wfirst[root] = root;
  }
  const marked = new Set<number>();
  while (st.length) {
    const x = st[st.length - 1]!;
    if (it[x]! < 4) {
      const y = p.nb[x * 4 + it[x]!]!;
      it[x]!++;
      if (y < 0 || val[y] === 2) continue;
      if (disc[y]! < 0) {
        par[y] = x;
        disc[y] = low[y] = t++;
        if (val[y] === 1) {
          wsub[y] = 1;
          wfirst[y] = y;
        }
        st.push(y);
      } else if (y !== par[x]) low[x] = Math.min(low[x]!, disc[y]!);
    } else {
      st.pop();
      const pa = par[x]!;
      if (pa >= 0) {
        low[pa] = Math.min(low[pa]!, low[x]!);
        wsub[pa] = wsub[pa]! + wsub[x]!;
        if (wfirst[pa]! < 0) wfirst[pa] = wfirst[x]!;
        if (pa !== root && low[x]! >= disc[pa]! && wsub[x]! > 0 && val[pa] === 0 && !marked.has(pa)) {
          marked.add(pa);
          out.push({ cell: pa, v: 1, why: [wfirst[x]!, root], text: 'ここを みずに すると かわいた 道が とぎれる → かわいた' });
        }
      }
    }
  }
}

type Collect = (p: Puz, val: Int8Array, out: Out) => void;
const COLLECT: Record<number, Collect> = {
  [R.COUNT]: (p, val, out) => {
    for (let r = 0; r < p.nR; r++) {
      const k = p.k[r]!;
      if (k < 0) continue;
      const { b, us } = roomStat(p, val, r);
      if (!us.length) continue;
      const wh = [p.rc[r]![0]!];
      if (b === k) for (const u of us) out.push({ cell: u, v: 1, why: wh, text: 'にわの 数が そろった → のこりは かわいた' });
      else if (b + us.length === k) for (const u of us) out.push({ cell: u, v: 2, why: wh, text: 'のこりの マスが ぜんぶ みず' });
    }
  },
  [R.ADJ]: (p, val, out) => {
    for (let i = 0; i < p.N; i++) {
      if (val[i] !== 2) continue;
      for (let d = 0; d < 4; d++) {
        const y = p.nb[i * 4 + d]!;
        if (y >= 0 && val[y] === 0) out.push({ cell: y, v: 1, why: [i], text: 'みずの となりは かわいた' });
      }
    }
  },
  [R.CAP]: (p, val, out) => {
    for (let r = 0; r < p.nR; r++) {
      const k = p.k[r]!;
      if (k < 0) continue;
      const { b, us } = roomStat(p, val, r);
      const need = k - b;
      if (need <= 0 || !us.length) continue;
      const cand = candOf(p, val, us);
      if (mis(p, cand) < need) continue; // 矛盾（contra が 見つける）
      for (const x of cand) {
        const rest = cand.filter((y) => y !== x);
        if (mis(p, rest) < need) {
          out.push({ cell: x, v: 2, why: [p.rc[r]![0]!], text: 'ここを かわかすと にわの みずが 入りきらない → みず' });
          continue;
        }
        const far = cand.filter((y) => y !== x && !adj(p, x, y));
        if (1 + mis(p, far) < need) out.push({ cell: x, v: 1, why: [p.rc[r]![0]!], text: 'ここを みずに すると のこりの みずが 入りきらない → かわいた' });
      }
    }
  },
  [R.DEAD]: (p, val, out) => {
    let whites = 0;
    for (let i = 0; i < p.N; i++) if (val[i] === 1) whites++;
    if (whites < 2) return;
    for (let i = 0; i < p.N; i++) {
      if (val[i] !== 1) continue;
      let open = -1;
      let n = 0;
      for (let d = 0; d < 4; d++) {
        const y = p.nb[i * 4 + d]!;
        if (y >= 0 && val[y] !== 2) {
          n++;
          open = y;
        }
      }
      if (n === 1 && val[open] === 0) out.push({ cell: open, v: 1, why: [i], text: 'まわりが ふさがれて 出口が ここだけ → かわいた' });
    }
  },
  [R.CONN]: (p, val, out) => cutCells(p, val, out),
  [R.POS]: (p, val, out) => {
    if (!p.line) return;
    for (let r = 0; r < p.nR; r++) {
      const k = p.k[r]!;
      if (k < 0) continue;
      const { b, us } = roomStat(p, val, r);
      const need = k - b;
      if (need <= 0 || !us.length) continue;
      const U = candOf(p, val, us);
      if (U.length < need) continue;
      const wins = p.win.filter((wn) => wn.some((i) => p.rm[i] === r) && !winStat(val, wn).black);
      if (!wins.length) continue;
      const cnt = new Int32Array(U.length);
      let total = 0;
      let budget = 20000;
      const pick: number[] = [];
      const inPick = new Set<number>();
      const check = (): boolean => {
        for (const wn of wins) {
          let ok = false;
          for (const i of wn) {
            if (inPick.has(i) || (val[i] === 0 && p.rm[i] !== r)) {
              ok = true;
              break;
            }
          }
          if (!ok) return false;
        }
        return true;
      };
      const rec = (from: number): void => {
        if (budget <= 0) return;
        if (pick.length === need) {
          budget--;
          if (check()) {
            total++;
            for (const q of pick) cnt[q]!++;
          }
          return;
        }
        for (let q = from; q < U.length; q++) {
          if (U.length - q < need - pick.length) break;
          const c = U[q]!;
          if (pick.some((pq) => adj(p, U[pq]!, c))) continue;
          pick.push(q);
          inPick.add(c);
          rec(q + 1);
          inPick.delete(c);
          pick.pop();
        }
      };
      rec(0);
      if (budget <= 0 || total === 0) continue;
      const wh = [p.rc[r]![0]!];
      U.forEach((c, q) => {
        if (cnt[q] === total) out.push({ cell: c, v: 2, why: wh, text: 'にわの みずの ならべかたを しらべると、ここは かならず みず' });
        else if (cnt[q] === 0) out.push({ cell: c, v: 1, why: wh, text: 'にわの みずの ならべかたを しらべると、ここは かならず かわいた' });
      });
    }
  },
  [R.LINE]: (p, val, out) => {
    for (const wn of p.win) {
      const s = winStat(val, wn);
      if (!s.black && s.us.length === 1) out.push({ cell: s.us[0]!, v: 2, why: wn.slice(), text: 'この まっすぐな 道が にわを 3 つ つらぬいてしまう → ここは みず' });
    }
  },
};

/** 手筋 1 つぶん（そのときの 全部）を 見つける。状態が かわる ものだけ。矛盾を 見つけたら CONTRA。 */
export function findStep(p: Puz, val: Int8Array, allow: number): Found {
  for (const rule of ORDER) {
    if (!on(allow, rule)) continue;
    if (rule === R.LINE && !p.line) continue;
    let raw: Out = [];
    if (rule === R.TRY) {
      const f = tryStep(p, val, allow & ~(1 << R.TRY) & ~(1 << R.CASE));
      if (f) return f;
      continue;
    }
    if (rule === R.CASE) {
      const f = caseStep(p, val, allow & ~(1 << R.TRY) & ~(1 << R.CASE));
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
    if (infs.length) return { rule: infs[0]!.rule ?? rule, infs };
  }
  return null;
}
function tryStep(p: Puz, val: Int8Array, allow: number): Found {
  for (const i of unkCells(p, val)) {
    for (const v of [2, 1] as const) {
      const t = val.slice();
      t[i] = v;
      if (propagate(p, t, allow).contra) {
        const o: 1 | 2 = v === 2 ? 1 : 2;
        return { rule: R.TRY, infs: [{ cell: i, v: o, why: [i], text: `ここを ${v === 2 ? 'みずに' : 'かわいたに'} すると 進めて 矛盾する → ${o === 1 ? 'かわいた' : 'みず'}` }] };
      }
    }
  }
  return null;
}
/** ばあいわけ: 「のこりの みずが 1 つで 場所が 2〜3」の ところを、場所ごとに 進めて 同じに きまる マスを 探す */
function caseStep(p: Puz, val: Int8Array, allow: number): Found {
  const clauses: number[][] = [];
  for (let r = 0; r < p.nR; r++) {
    const k = p.k[r]!;
    if (k < 0) continue;
    const { b, us } = roomStat(p, val, r);
    if (k - b !== 1) continue;
    const U = candOf(p, val, us);
    if (U.length >= 2 && U.length <= 3) clauses.push(U);
  }
  if (p.line)
    for (const wn of p.win) {
      const s = winStat(val, wn);
      if (!s.black && s.us.length >= 2 && s.us.length <= 3) clauses.push(s.us);
    }
  for (const U of clauses) {
    const res: Int8Array[] = [];
    for (const a of U) {
      const t = val.slice();
      t[a] = 2;
      if (!propagate(p, t, allow).contra) res.push(t);
    }
    if (res.length < 2) continue;
    const infs: Inf[] = [];
    for (let i = 0; i < p.N; i++) {
      if (val[i] !== 0) continue;
      const v0 = res[0]![i]!;
      if (v0 === 0) continue;
      if (res.every((t) => t[i] === v0)) infs.push({ cell: i, v: v0 as 1 | 2, why: U.slice(), text: `ここが どちらの ばあいでも ${v0 === 1 ? 'かわいた' : 'みず'}` });
    }
    if (infs.length) return { rule: R.CASE, infs };
  }
  return null;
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
/** 全体の 検算（実装 A 側）: val が 2 の マスを みず、それ以外を かわいたと みて、ぜんぶの ルールを みたすか */
export function validate(p: Puz, val: ArrayLike<number>): boolean {
  const v = Int8Array.from({ length: p.N }, (_, i) => (val[i] === 2 ? 2 : 1));
  for (let i = 0; i < p.N; i++) if (v[i] === 2 && blackNb(p, v, i)) return false;
  for (let r = 0; r < p.nR; r++) {
    const k = p.k[r]!;
    if (k < 0) continue;
    let b = 0;
    for (const i of p.rc[r]!) if (v[i] === 2) b++;
    if (b !== k) return false;
  }
  for (const wn of p.win) if (!wn.some((i) => v[i] === 2)) return false;
  let white = 0;
  for (let i = 0; i < p.N; i++) if (v[i] === 1) white++;
  if (white === 0) return false;
  return whitesLinked(p, v) && wholeLinked(p, v, white);
}
/** かわいた マスが ぜんぶ ひとつに つながるか（かわいたと きまって いない マスも かわいたと して 数える） */
function wholeLinked(p: Puz, v: ArrayLike<number>, white: number): boolean {
  const s = Array.prototype.findIndex.call(v, (x: number) => x === 1) as number;
  const seen = new Uint8Array(p.N);
  const st = [s];
  seen[s] = 1;
  let got = 0;
  while (st.length) {
    const c = st.pop()!;
    got++;
    for (let d = 0; d < 4; d++) {
      const y = p.nb[c * 4 + d]!;
      if (y >= 0 && v[y] === 1 && !seen[y]) {
        seen[y] = 1;
        st.push(y);
      }
    }
  }
  return got === white;
}
export const isSolved = (p: Puz, val: ArrayLike<number>): boolean => validate(p, val);

/** 解を すべて（limit まで）。実装 A: 手筋の 伝播（ためしてみる・ばあいわけ 以外）+ 深さ優先。 */
export function solveAll(p: Puz, limit = 2): string[] {
  const sols: string[] = [];
  const rec = (val: Int8Array): void => {
    if (sols.length >= limit) return;
    if (propagate(p, val, BASE_RULES).contra) return;
    let best = -1;
    let bu = 99;
    for (let r = 0; r < p.nR; r++) {
      const { us } = roomStat(p, val, r);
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
  rooms: Set<number>; // 数が 合わなく なった にわ
}
/** ルールに 反することが たしかな マスを 返す。正解に 向かう 途中の 状態では 何も 出さない（偽の 赤は 出さない）。 */
export function errorsOf(p: Puz, val: ArrayLike<number>): Errs {
  const cells = new Set<number>();
  const rooms = new Set<number>();
  for (let i = 0; i < p.N; i++) if (val[i] === 2 && blackNb(p, val, i)) cells.add(i);
  for (let r = 0; r < p.nR; r++) {
    const k = p.k[r]!;
    if (k < 0) continue;
    let b = 0;
    let free = 0;
    for (const i of p.rc[r]!) {
      if (val[i] === 2) b++;
      if (val[i] !== 1) free++; // みずに できる マス（かわいたに していない）
    }
    if (b > k) {
      rooms.add(r);
      for (const i of p.rc[r]!) if (val[i] === 2) cells.add(i);
    } else if (free < k) {
      rooms.add(r);
      for (const i of p.rc[r]!) if (val[i] === 1) cells.add(i);
    }
  }
  for (const wn of p.win) if (wn.every((i) => val[i] === 1)) for (const i of wn) cells.add(i);
  // みずでない マスの かたまりが ふたつ いじょう（かわいたと した マスを ふくむ）
  const comp = new Int16Array(p.N).fill(-1);
  const groups: number[][] = [];
  for (let s = 0; s < p.N; s++) {
    if (val[s] === 2 || comp[s]! >= 0) continue;
    const g: number[] = [];
    const st = [s];
    comp[s] = groups.length;
    while (st.length) {
      const c = st.pop()!;
      g.push(c);
      for (let d = 0; d < 4; d++) {
        const y = p.nb[c * 4 + d]!;
        if (y >= 0 && val[y] !== 2 && comp[y]! < 0) {
          comp[y] = groups.length;
          st.push(y);
        }
      }
    }
    groups.push(g);
  }
  if (groups.length > 1) {
    groups.sort((a, b) => b.length - a.length);
    for (const g of groups.slice(1)) for (const x of g) cells.add(x);
  }
  return { cells, rooms };
}

// ---------------------------------------------------------------- ヒント
export type Hint =
  | { kind: 'done' }
  | { kind: 'mistake'; cells: number[]; text: string }
  | { kind: 'move'; rule: number; name: string; text: string; cells: number[]; black: number[]; white: number[] };

/** val = 今の 盤（0 / 1 / 2）。sol = 正解（'#' / '.'）。 */
export function hintFor(p: Puz, val: Int8Array, sol: string, allow: number): Hint {
  const blackOnly = Int8Array.from(val, (v) => (v === 2 ? 2 : 0));
  if (isSolved(p, blackOnly)) return { kind: 'done' };
  const wrong: number[] = [];
  for (let i = 0; i < p.N; i++) if ((val[i] === 2 && sol[i] !== '#') || (val[i] === 1 && sol[i] === '#')) wrong.push(i);
  if (wrong.length) {
    const wl = wrong.filter((i) => val[i] === 2);
    return { kind: 'mistake', cells: wrong, text: wl.length ? 'ここの みずたまりは ちがうみたい（オレンジの ところ）。けすか、もどして みて' : 'ここの かわいたの しるしは ちがうみたい。ここは みずたまりだよ' };
  }
  const cur = val.slice();
  const f = findStep(p, cur, allow);
  if (f && f !== CONTRA) {
    const m = RULE_BY_ID[f.rule]!;
    const text = f.infs[0]!.text ?? m.text;
    const why = [...new Set(f.infs.flatMap((x) => x.why))];
    return {
      kind: 'move',
      rule: f.rule,
      name: m.name,
      text,
      cells: why,
      black: f.infs.filter((x) => x.v === 2).map((x) => x.cell),
      white: f.infs.filter((x) => x.v === 1).map((x) => x.cell),
    };
  }
  // 手筋で 進めない とき（ふつうは 起きない）: 正解の みずを 1 つ 教える
  for (let i = 0; i < p.N; i++) if (sol[i] === '#' && val[i] !== 2) return { kind: 'move', rule: -1, name: 'ここは みず', text: 'ここは みずたまり', cells: [], black: [i], white: [] };
  return { kind: 'done' };
}

// ---------------------------------------------------------------- でたらめ成功率
const lgC = (n: number, k: number): number => {
  let s = 0;
  for (let i = 0; i < k; i++) s += Math.log10((n - i) / (i + 1));
  return s;
};
/** にわごとに でたらめに みずを えらんで ぴったり あたる 確率の 常用対数の 符号を かえた もの。
 *  数の ある にわ = C(にわの マス, 数)、数の ない にわ = 2^(にわの マス)（みずの 数も 知らない）。 */
export function randomLog10(p: Puz): number {
  let s = 0;
  for (let r = 0; r < p.nR; r++) {
    const n = p.rc[r]!.length;
    const k = p.k[r]!;
    s += k >= 0 ? lgC(n, k) : n * Math.log10(2);
  }
  return s;
}

// ---------------------------------------------------------------- 画面用の 小道具
/** できた にわの 数と 数字の ある にわの 数 */
export function roomProgress(p: Puz, val: ArrayLike<number>): { done: number; all: number } {
  let done = 0;
  let all = 0;
  for (let r = 0; r < p.nR; r++) {
    const k = p.k[r]!;
    if (k <= 0) continue;
    all++;
    let b = 0;
    for (const i of p.rc[r]!) if (val[i] === 2) b++;
    if (b === k) done++;
  }
  return { done, all };
}
/** 数が そろって いる にわ */
export function doneRooms(p: Puz, val: ArrayLike<number>): Set<number> {
  const s = new Set<number>();
  for (let r = 0; r < p.nR; r++) {
    const k = p.k[r]!;
    if (k <= 0) continue;
    let b = 0;
    for (const i of p.rc[r]!) if (val[i] === 2) b++;
    if (b === k) s.add(r);
  }
  return s;
}

/** 面の 説明（1 面目は ワールドの 説明、2〜5 面目は その 面で 使う いちばん あたらしい 手筋）。 */
export function tipFor(wi: number, li: number, use: number[]): string {
  if (li === 0) return WORLD_TEXT[wi]!.teach;
  const cand = use.filter((r) => r !== R.COUNT && r !== R.ADJ);
  if (!cand.length) return '';
  cand.sort((a, b) => RULE_BY_ID[b]!.world - RULE_BY_ID[a]!.world || b - a);
  return `手筋「${RULE_BY_ID[cand[0]!]!.name}」`;
}
export const WORLD_NAMES = WORLD_TEXT.map((w) => w.name);
