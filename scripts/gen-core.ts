// 面の 材料づくり（attempt が 使う）。ねこの 位置 → エリアの 区切り。
// 手順: 先に ねこを ならべ（周りの 8 マスで ふれない）、あらい エリアで はじめ、手筋で 解けるまで エリアを 2 つに 割って いく（割ると 数が ふえるので かならず 解ける 方向に 進む）。
type Rnd = () => number;
const D4: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export const shuffle = <T>(a: T[], rnd: Rnd): T[] => {
  for (let k = a.length - 1; k > 0; k--) {
    const q = Math.floor(rnd() * (k + 1));
    [a[k], a[q]] = [a[q]!, a[k]!];
  }
  return a;
};

/** ねこを K ひき ならべる（周りの 8 マスで ふれない）。ならべられなければ null */
export function makeCats(n: number, rnd: Rnd, K: number): boolean[] | null {
  for (let t = 0; t < 40; t++) {
    const sol = new Array<boolean>(n * n).fill(false);
    const cells = shuffle(Array.from({ length: n * n }, (_, i) => i), rnd);
    const put: number[] = [];
    for (const c of cells) {
      const r = Math.floor(c / n);
      const cc = c % n;
      let ok = true;
      for (let dr = -1; dr <= 1 && ok; dr++)
        for (let dc = -1; dc <= 1; dc++) {
          const r2 = r + dr;
          const c2 = cc + dc;
          if (r2 >= 0 && c2 >= 0 && r2 < n && c2 < n && sol[r2 * n + c2]) {
            ok = false;
            break;
          }
        }
      if (ok) {
        sol[c] = true;
        put.push(c);
      }
    }
    if (put.length < K) continue;
    for (const c of shuffle(put, rnd).slice(K)) sol[c] = false;
    return sol;
  }
  return null;
}

/** ランダムな 成長で エリアに 分ける（どの エリアも つながっている） */
export function growRegions(n: number, rnd: Rnd, nSeeds: number, fixed: number[] = []): number[] {
  const N = n * n;
  const rm = new Array<number>(N).fill(-1);
  const rest = shuffle(Array.from({ length: N }, (_, i) => i).filter((i) => !fixed.includes(i)), rnd);
  const seeds = [...fixed, ...rest].slice(0, Math.max(nSeeds, fixed.length));
  nSeeds = seeds.length;
  seeds.forEach((s, i) => (rm[s] = i));
  let left = N - nSeeds;
  while (left > 0) {
    const fr: number[] = [];
    for (let i = 0; i < N; i++) {
      if (rm[i]! >= 0) continue;
      const r = Math.floor(i / n);
      const c = i % n;
      for (const [dr, dc] of D4) {
        const r2 = r + dr;
        const c2 = c + dc;
        if (r2 >= 0 && c2 >= 0 && r2 < n && c2 < n && rm[r2 * n + c2]! >= 0) {
          fr.push(i);
          break;
        }
      }
    }
    // 一度に 1 / 3 ほど 広げる
    const take = Math.max(1, Math.ceil(fr.length / 3));
    for (const i of shuffle(fr, rnd).slice(0, take)) {
      const r = Math.floor(i / n);
      const c = i % n;
      const labs: number[] = [];
      for (const [dr, dc] of D4) {
        const r2 = r + dr;
        const c2 = c + dc;
        if (r2 >= 0 && c2 >= 0 && r2 < n && c2 < n && rm[r2 * n + c2]! >= 0) labs.push(rm[r2 * n + c2]!);
      }
      rm[i] = labs[Math.floor(rnd() * labs.length)]!;
      left--;
    }
  }
  return rm;
}

export function countsOf(rm: number[], sol: boolean[]): number[] {
  const nR = Math.max(...rm) + 1;
  const k = new Array<number>(nR).fill(0);
  rm.forEach((r, i) => {
    if (sol[i]) k[r]!++;
  });
  return k;
}

/** エリア r を 2 つに 割る（新しい 番号 = 今の エリア数）。割れなければ null */
export function splitRegion(n: number, rm: number[], r: number, rnd: Rnd): number[] | null {
  const cells = rm.map((x, i) => (x === r ? i : -1)).filter((i) => i >= 0);
  if (cells.length < 2) return null;
  const dist = (s: number): Map<number, number> => {
    const d = new Map<number, number>([[s, 0]]);
    const q = [s];
    for (let h = 0; h < q.length; h++) {
      const c = q[h]!;
      const rr = Math.floor(c / n);
      const cc = c % n;
      for (const [dr, dc] of D4) {
        const r2 = rr + dr;
        const c2 = cc + dc;
        if (r2 < 0 || c2 < 0 || r2 >= n || c2 >= n) continue;
        const y = r2 * n + c2;
        if (rm[y] === r && !d.has(y)) {
          d.set(y, d.get(c)! + 1);
          q.push(y);
        }
      }
    }
    return d;
  };
  const a = cells[Math.floor(rnd() * cells.length)]!;
  const da = dist(a);
  let far = a;
  let fd = -1;
  for (const c of shuffle(cells.slice(), rnd)) if (da.get(c)! > fd) ((fd = da.get(c)!), (far = c));
  // 2 つ目の 種は いちばん 遠い マスの すこし 手前も まぜる
  const db = dist(far);
  const nr = Math.max(...rm) + 1;
  const out = rm.slice();
  let moved = 0;
  for (const c of cells) {
    const x = da.get(c)!;
    const y = db.get(c)!;
    if (y < x || (y === x && rnd() < 0.5)) {
      out[c] = nr;
      moved++;
    }
  }
  if (!moved || moved === cells.length) return null;
  // どちらも つながって いるか
  for (const id of [r, nr]) {
    const cs = out.map((x, i) => (x === id ? i : -1)).filter((i) => i >= 0);
    const seen = new Set<number>([cs[0]!]);
    const st = [cs[0]!];
    while (st.length) {
      const c = st.pop()!;
      const rr = Math.floor(c / n);
      const cc = c % n;
      for (const [dr, dc] of D4) {
        const r2 = rr + dr;
        const c2 = cc + dc;
        if (r2 < 0 || c2 < 0 || r2 >= n || c2 >= n) continue;
        const y = r2 * n + c2;
        if (out[y] === id && !seen.has(y)) {
          seen.add(y);
          st.push(y);
        }
      }
    }
    if (seen.size !== cs.length) return null;
  }
  return out;
}

/** a と b を くっつける（番号は つめる） */
export function mergeRegions(rm: number[], a: number, b: number): number[] {
  const lo = Math.min(a, b);
  const hi = Math.max(a, b);
  return rm.map((x) => (x === hi ? lo : x > hi ? x - 1 : x));
}

/** たて・よこで ふれている エリアの 組 */
export function mergeable(n: number, rm: number[]): [number, number][] {
  const s = new Set<number>();
  const nR = Math.max(...rm) + 1;
  for (let i = 0; i < n * n; i++) {
    const r = Math.floor(i / n);
    const c = i % n;
    if (c < n - 1 && rm[i] !== rm[i + 1]) s.add(Math.min(rm[i]!, rm[i + 1]!) * nR + Math.max(rm[i]!, rm[i + 1]!));
    if (r < n - 1 && rm[i] !== rm[i + n]) s.add(Math.min(rm[i]!, rm[i + n]!) * nR + Math.max(rm[i]!, rm[i + n]!));
  }
  return [...s].map((x) => [Math.floor(x / nR), x % nR] as [number, number]);
}

/** マス c を となりの エリアへ 移す 候補（c の エリアが つながったまま・ねこが 1 ひき 以上 のこる）。 [c, 移し先] の 一覧 */
export function moves(n: number, rm: number[], sol: boolean[]): [number, number][] {
  const out: [number, number][] = [];
  const nR = Math.max(...rm) + 1;
  const size = new Array<number>(nR).fill(0);
  const cats = new Array<number>(nR).fill(0);
  rm.forEach((r, i) => {
    size[r]!++;
    if (sol[i]) cats[r]!++;
  });
  for (let c = 0; c < n * n; c++) {
    const r = Math.floor(c / n);
    const cc = c % n;
    const s = rm[c]!;
    if (size[s]! < 2 || (sol[c] && cats[s]! < 2)) continue;
    const to = new Set<number>();
    for (const [dr, dc] of D4) {
      const r2 = r + dr;
      const c2 = cc + dc;
      if (r2 >= 0 && c2 >= 0 && r2 < n && c2 < n && rm[r2 * n + c2] !== s) to.add(rm[r2 * n + c2]!);
    }
    if (!to.size) continue;
    // c を のぞいても s が つながって いるか
    const rest: number[] = [];
    for (let i = 0; i < n * n; i++) if (rm[i] === s && i !== c) rest.push(i);
    const seen = new Set<number>([rest[0]!]);
    const st = [rest[0]!];
    while (st.length) {
      const x = st.pop()!;
      const xr = Math.floor(x / n);
      const xc = x % n;
      for (const [dr, dc] of D4) {
        const r2 = xr + dr;
        const c2 = xc + dc;
        if (r2 < 0 || c2 < 0 || r2 >= n || c2 >= n) continue;
        const y = r2 * n + c2;
        if (y !== c && rm[y] === s && !seen.has(y)) {
          seen.add(y);
          st.push(y);
        }
      }
    }
    if (seen.size !== rest.length) continue;
    for (const t of to) out.push([c, t]);
  }
  return out;
}
