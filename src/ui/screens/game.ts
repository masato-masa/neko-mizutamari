import { COLORS, colorOfCount } from '../../colors.ts';
import { createHintGate, hintBadgeValue } from '../shared/hint-quota.ts';
import { maybeShowInterstitial } from '../../native/ads.ts';
import { getLevel, nextLevelId, worldIndexOf, ALL_LEVELS } from '../../levels.ts';
import { autoCross, catCounts, errorsOf, hintFor, isSolved, levelAllow, puzOf, type Errs } from '../../logic.ts';
import { applyPalette, artImg, artUrl, catCell, clearHtml, faceOf, pawCell, pawSvg, swatchSvg, xCell } from '../art.ts';
import { iconBack, iconGear, iconHelp, iconHint, iconReset, iconUndo } from '../icons.ts';
import { openHelpSheet, openSettingsSheet } from '../sheets.ts';
import { sfx } from '../sfx.ts';
import { Stroke, type Env } from '../touch.ts';
import type { Deps } from '../types.ts';


/** 画面の見出し用: 全ステージを通した番号（1 始まり） */
const stageNo = (id: string): number => ALL_LEVELS.findIndex((l) => l.id === id) + 1;
const reduced = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const MAX_T = 64; // 1 マスの最大（px）
const MIN_T = 22;
const PAD = 14; // 盤の ふちの 余白（px。にゃんどくと同じ白いカードの内側）
const SVGNS = 'http://www.w3.org/2000/svg';
const f1 = (n: number): string => (Math.round(n * 10) / 10).toString();
/** ヒントは 1 ステージ 3 回まで無料。以降は広告（アプリ版のみ。Web 版は無制限）。 */
const hintGate = createHintGate('mizutamari');

export function renderGame(root: HTMLElement, levelId: string, deps: Deps): () => void {
  const def = getLevel(levelId);
  if (!def) {
    deps.go({ screen: 'home' });
    return () => {};
  }
  const level = def;
  const { w, h } = level;
  const wi = worldIndexOf(level.id);
  const li = Number(level.id.split('-')[1]) - 1;
  const next = nextLevelId(level.id);
  const noMotion = reduced();
  const P = puzOf(level);
  const allow = levelAllow(wi, li);
  const band = Math.min(5, Math.ceil(((ALL_LEVELS.findIndex((l) => l.id === level.id) + 1) * 5) / ALL_LEVELS.length));
  applyPalette(wi);
  const pc = level.k.map(colorOfCount); // エリアごとの 色の 番号（ねこの かずで きまる）
  const regName = (r: number): string => COLORS[pc[r]!]!.name;
  const totalCats = level.k.reduce((a, b) => a + b, 0);

  // ---- 状態 ----（0 まだ / 1 × ねこなし / 2 ねこ）
  let st = new Int8Array(P.N);
  let undoStack: Uint8Array[] = [];
  let stash: { cur: Uint8Array; undo: Uint8Array[] } | null = null;
  let cleared = false;
  let disposed = false;
  let hintsUsed = 0;
  let noteTimer = 0;
  let overlayTimer = 0;
  let hlTimer = 0;
  let t = 36;
  const freshC = new Set<number>(); // いま おいた ねこ（はねる）
  const freshX = new Set<number>(); // いま つけた ×
  let prevDone: Set<number> | null = null;
  let prevOver: Set<number> = new Set();
  let newlyDone = 0;
  let errs: Errs = { cells: new Set(), regs: new Set() };
  const saved = deps.store.progress(level.id);
  if (saved && saved.s.length === P.N) {
    for (let i = 0; i < P.N; i++) st[i] = Number(saved.s[i]);
    hintsUsed = saved.h;
  }
  const timers = new Set<number>();
  const later = (fn: () => void, ms: number): void => {
    const id = window.setTimeout(() => {
      timers.delete(id);
      if (!disposed) fn();
    }, ms);
    timers.add(id);
  };

  // ---- DOM ----
  // 色の一覧は「ねこ k ひき の色」だけ（エリアごとの入り具合は出さない）
  const ks = [...new Set(level.k)].sort((x, y) => x - y);
  const chips = ks
    .map(
      (k) =>
        `<button class="chip" type="button" data-k="${k}" aria-label="この色のエリアは猫 ${k} 匹">${swatchSvg(colorOfCount(k))}<span class="chip-n"><b>${k}</b>匹</span></button>`,
    )
    .join('');
  root.innerHTML = `
    <div class="app game-screen">
      <header class="header">
        <div class="header-row">
          <div class="header-left"><button class="icon-btn back-btn" type="button" aria-label="戻る">${iconBack()}</button></div>
          <h1 class="title">ステージ ${stageNo(level.id)}</h1>
          <div class="header-actions">
            <button class="icon-btn help-btn" type="button" aria-label="遊びかた">${iconHelp()}</button>
            <button class="icon-btn settings-btn" type="button" aria-label="設定">${iconGear()}</button>
          </div>
        </div>
        <div class="status-bar"><span class="stat prog" aria-label="猫の数"></span><span class="stat" aria-label="難易度 ${band} / 5"><span class="stat-label">難易度</span><span class="difficulty-paws">${[1, 2, 3, 4, 5].map((i) => pawSvg(i <= band)).join('')}</span></span></div>
      </header>
      <div class="board-wrap">
        <div class="legend" role="group" aria-label="色ごとの猫の数">${chips}</div>
        <div class="stage"><svg class="board" xmlns="${SVGNS}" role="img" aria-label="盤。マスをタップで × の付け外し、素早く 2 回タップで猫を置く。なぞると × をまとめてつけられる"></svg></div>
        <p class="msg" aria-live="polite"></p>
      </div>
      <p class="sr-only" aria-live="polite"></p>
      <footer class="footer tools">
        <button class="tool undo-btn" type="button" aria-label="ひとつ戻す" disabled>${iconUndo()}</button>
        <button class="tool retry-btn" type="button" aria-label="やり直す">${iconReset()}</button>
        <button class="tool hint-btn" type="button" aria-label="ヒント">${iconHint()}</button>
      </footer>
      <div class="overlay game-message" hidden>
        <div class="sheet message-card">
          ${clearHtml()}
          <p class="message-title">クリア！</p>
          <p class="message-trail" aria-hidden="true">${[0, 1, 2, 3, 4].map((i) => artImg(i % 2 ? 'paw2' : 'paw1', '', `--pd:${0.9 + i * 0.12}s`)).join('')}</p>
          <p class="message-sub"></p>
          <div class="message-buttons">
            <button class="sheet-btn next-btn" type="button">つぎへ</button>
            <button class="sheet-btn quiet go-home" type="button">ホームへ</button>
          </div>
        </div>
      </div>
    </div>`;
  const q = <T extends HTMLElement>(sel2: string): T => root.querySelector<T>(sel2)!;
  const wrap = q('.board-wrap');
  const stage = q('.stage');
  const board = root.querySelector<SVGSVGElement>('.board')!;
  const legend = q('.legend');
  const msgEl = q('.msg');
  const srEl = q('.sr-only');
  const undoBtn = q<HTMLButtonElement>('.undo-btn');
  const progEl = q('.prog');
  if (!next) q('.next-btn').setAttribute('hidden', '');

  const mk = (tag: string, attrs: Record<string, string | number>, parent?: Element): SVGElement => {
    const e = document.createElementNS(SVGNS, tag);
    for (const [a, v] of Object.entries(attrs)) e.setAttribute(a, String(v));
    parent?.appendChild(e);
    return e;
  };
  // レイヤー: 地面（エリアの 色）→ 境目 → ×→ ねこ → 一覧からの 目印 → 指の 下 → ヒント → クリア
  const gBg = mk('g', { class: 'l-bg' }, board);
  const gLine = mk('g', { class: 'l-line', 'pointer-events': 'none' }, board);
  const gX = mk('g', { class: 'l-x', 'pointer-events': 'none' }, board);
  const gCat = mk('g', { class: 'l-cat', 'pointer-events': 'none' }, board);
  const gHL = mk('g', { class: 'l-hl', 'pointer-events': 'none' }, board);
  const gPress = mk('g', { class: 'l-press', 'pointer-events': 'none' }, board);
  const gWin = mk('g', { class: 'l-win', 'pointer-events': 'none' }, board);
  const ox = (i: number): number => PAD + (i % w) * t;
  const oy = (i: number): number => PAD + Math.floor(i / w) * t;
  const rad = (): number => Math.max(2, t * 0.1);

  // ---- 描く ----
  // にゃんどくと同じ: 白いカードの上に、すき間のある角丸のマス。エリアは色だけで分ける（境目の線は引かない）。
  const drawFloor = (): void => {
    gBg.replaceChildren();
    gLine.replaceChildren();
    const gap = Math.max(3, Math.round(t * 0.1));
    for (let i = 0; i < P.N; i++)
      mk('rect', { x: ox(i) + gap / 2, y: oy(i) + gap / 2, width: t - gap, height: t - gap, rx: Math.max(4, t * 0.17), fill: COLORS[pc[P.rm[i]!]!]!.hex, 'data-role': 'cell', 'data-cell': i }, gBg);
  };
  let auto: Uint8Array = new Uint8Array(P.N);
  const drawMarks = (): void => {
    gX.replaceChildren();
    auto = autoCross(P, st);
    for (let i = 0; i < P.N; i++) {
      const isAuto = st[i] === 0 && auto[i] === 1; // 自動 ×（派生表示。うすく 見せる）
      if (st[i] !== 1 && !isAuto) continue;
      const bad = errs.cells.has(i);
      const e = mk('g', isAuto ? { transform: `translate(${ox(i)} ${oy(i)})`, opacity: 0.45, 'data-role': 'x-auto', 'data-cell': i } : { transform: `translate(${ox(i)} ${oy(i)})`, 'data-role': 'x', 'data-cell': i }, gX);
      const inner = mk('g', { class: `x-in${freshX.has(i) ? ' pop' : ''}` }, e);
      inner.innerHTML = xCell(t, bad);
    }
    freshX.clear();
  };
  const drawCatsOnBoard = (): void => {
    gCat.replaceChildren();
    for (let i = 0; i < P.N; i++) {
      if (st[i] !== 2) continue;
      const grp = mk('g', { transform: `translate(${ox(i)} ${oy(i)})`, 'data-role': 'cat', 'data-cell': i }, gCat);
      const bad = errs.cells.has(i);
      const fresh = freshC.has(i);
      grp.innerHTML = `<g class="ct-in${fresh ? ' pop' : ''}${bad ? ' bad' : ''}">${catCell(t, P.rm[i]!, bad)}</g>` + (fresh && !noMotion ? `<circle class="splash" cx="${t / 2}" cy="${t * 0.5}" r="${t * 0.4}" /><circle class="splash s2" cx="${t / 2}" cy="${t * 0.5}" r="${t * 0.4}" />` : '');
    }
    freshC.clear();
  };
  /** 一覧の 札を おすと その色の エリアが ふわっと 光る */
  const flashColor = (k: number): void => {
    window.clearTimeout(hlTimer);
    gHL.replaceChildren();
    for (const i of P.rc.flatMap((c, r) => (P.k[r] === k ? c : []))) mk('rect', { x: ox(i), y: oy(i), width: t, height: t, fill: '#fff', class: 'hl-cell' }, gHL);
    hlTimer = window.setTimeout(() => gHL.replaceChildren(), noMotion ? 700 : 1100);
  };
  /** 一覧（色ごとの ねこの かず）と 2 行目 */
  const drawLegend = (): void => {
    const cnt = catCounts(P, st);
    const done = new Set<number>();
    const over = new Set<number>(errs.regs);
    newlyDone = 0;
    P.k.forEach((k, r) => {
      const isOver = over.has(r) || cnt[r]! > k;
      const isDone = !isOver && cnt[r] === k;
      if (isDone) done.add(r);
      if (isDone && prevDone !== null && !prevDone.has(r)) newlyDone++;
      if (isOver) over.add(r);
    });
    prevDone = done;
    prevOver = new Set(over);
    const placed = st.reduce((a, v) => a + (v === 2 ? 1 : 0), 0);
    progEl.classList.toggle('is-done', placed === totalCats && done.size === P.nR);
    progEl.innerHTML = `<img class="prog-ico${done.size === P.nR ? ' done' : ''}" src="${artUrl(faceOf(1))}" alt="" draggable="false" /><span class="stat-num stat-now">${placed}</span><span class="stat-slash">/</span><span class="stat-num stat-total">${totalCats}</span>`;
  };
  const layout = (): void => {
    const aw = wrap.clientWidth - 2 - PAD * 2;
    const ah = wrap.clientHeight - legend.offsetHeight - msgEl.offsetHeight - 16 - PAD * 2;
    t = Math.max(MIN_T, Math.min(MAX_T, Math.floor(Math.min(aw / w, ah / h))));
    const W = w * t + PAD * 2;
    const H = h * t + PAD * 2;
    stage.style.width = `${W}px`;
    stage.style.height = `${H}px`;
    board.setAttribute('width', String(W));
    board.setAttribute('height', String(H));
    board.setAttribute('viewBox', `0 0 ${W} ${H}`);
    board.dataset.t = String(t);
    board.dataset.w = String(w);
    board.dataset.h = String(h);
    board.dataset.gx = String(PAD);
    board.dataset.gy = String(PAD);
    drawFloor();
    redraw();
  };
  const redraw = (): void => {
    drawMarks();
    drawCatsOnBoard();
    drawLegend();
  };

  // ---- 表示 ----
  // 盤面の下の一言（面の説明・手筋の案内）は出さない（2026-12-08 ユーザー指定）。ヒント・ルール違反の知らせだけ出す
  const baseMsg = (): string => '';
  const setMsg = (text: string, note = false, ms = 0): void => {
    window.clearTimeout(noteTimer);
    msgEl.textContent = text;
    msgEl.classList.toggle('note', note);
    if (ms) noteTimer = window.setTimeout(() => setMsg(baseMsg()), ms);
  };
  const catsOnly = (): Int8Array => Int8Array.from(st, (v) => (v === 2 ? 2 : 0));
  const refresh = (): void => {
    errs = errorsOf(P, st);
    undoBtn.disabled = (undoStack.length === 0 && !stash) || cleared;
    redraw();
  };
  const persist = (): void => {
    if (cleared) return;
    if (st.every((v) => v === 0) && hintsUsed === 0) deps.store.dropSave(level.id);
    else deps.store.setProgress(level.id, { s: Array.from(st).join(''), h: hintsUsed });
  };

  // ---- クリア ----
  /** 猫が 通った 足あと（左下 → 右上へ、左右に ふらつきながら） */
  const drawTrail = (): void => {
    const n = Math.max(8, Math.round((w + h) * 0.9));
    const x0 = PAD + t * 0.5;
    const y0 = PAD + (h - 0.5) * t;
    const x1 = PAD + (w - 0.5) * t;
    const y1 = PAD + t * 0.5;
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len = Math.hypot(dx, dy);
    const ang = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
    for (let k = 0; k < n; k++) {
      const u = (k + 0.5) / n;
      const side = k % 2 ? 1 : -1;
      const cx = x0 + dx * u + (-dy / len) * side * t * 0.2;
      const cy = y0 + dy * u + (dx / len) * side * t * 0.2;
      const g = mk('g', { transform: `translate(${f1(cx - t * 0.5 * 0.6)} ${f1(cy - t * 0.5 * 0.6)}) scale(0.6)`, class: 'trail' }, gWin);
      g.innerHTML = `<g class="trail-paw" style="--pd:${(0.5 + k * 0.1).toFixed(2)}s"><g transform="rotate(${f1(ang)} ${t / 2} ${t / 2})">${pawCell(t, k, 1)}</g></g>`;
    }
  };
  const win = (): void => {
    cleared = true;
    window.clearTimeout(noteTimer);
    setMsg('');
    deps.store.record(level.id);
    hintGate.forget(level.id);
    refresh();
    board.classList.add('solved');
    root.classList.add('is-cleared');
    let k = 0;
    for (const grp of Array.from(gCat.querySelectorAll<SVGGElement>('.ct-in'))) {
      grp.classList.add('win');
      grp.style.setProperty('--wd', `${(k++ % 8) * 70 + 300}ms`);
    }
    if (!noMotion) {
      k = 0;
      for (const grp of Array.from(gCat.querySelectorAll<SVGGElement>('[data-role=cat]'))) {
        const i = Number((grp as unknown as HTMLElement).dataset.cell);
        for (let j = 0; j < 2; j++) {
          const e = mk('circle', { class: 'win-ring', cx: ox(i) + t / 2, cy: oy(i) + t * 0.5, r: t * 0.4 }, gWin);
          (e as unknown as HTMLElement).style.setProperty('--wd', `${300 + (k % 8) * 70 + j * 260}ms`);
        }
        k++;
      }
      drawTrail();
      const W = w * t + PAD * 2;
      const H = h * t + PAD * 2;
      mk('polygon', { class: 'sheen', points: `${PAD},${H} ${PAD + W * 0.12},0 ${PAD + W * 0.3},0 ${PAD + W * 0.18},${H}`, fill: '#fff', 'fill-opacity': 0.5 }, gWin);
    }
    later(() => sfx.clear(), noMotion ? 0 : 400);
    if (!noMotion) {
      for (let i = 0; i < 14; i++) {
        const sp = document.createElement('i');
        sp.className = 'spark';
        sp.style.left = `${6 + Math.random() * 88}%`;
        sp.style.top = `${6 + Math.random() * 88}%`;
        sp.style.animationDelay = `${0.4 + Math.random() * 0.6}s`;
        sp.textContent = i % 3 === 0 ? '♥' : '✦';
        stage.appendChild(sp);
      }
    }
    srEl.textContent = '猫を全部見つけたよ';
    overlayTimer = window.setTimeout(() => {
      if (disposed) return;
      const no = stageNo(level.id);
      q('.message-sub').textContent = `ステージ ${ALL_LEVELS.findIndex((l) => l.id === level.id) + 1} 突破${hintsUsed ? ` · ヒント ${hintsUsed} 回` : ''}`;
      q('.game-message').hidden = false;
    }, noMotion ? 300 : 1500);
  };

  // ---- 書きこみ ----
  const snap = (): void => {
    undoStack.push(Uint8Array.from(st));
    if (undoStack.length > 300) undoStack.shift();
    stash = null;
  };
  const afterEdit = (v: number): void => {
    const eb = errs.cells.size + errs.regs.size;
    refresh();
    persist();
    if (isSolved(P, catsOnly())) {
      win();
      return;
    }
    if (newlyDone) later(() => sfx.room(), 90);
    if (v === 2) sfx.cat(st.reduce((a, x) => a + (x === 2 ? 1 : 0), 0));
    else if (v === 1) sfx.mark();
    else sfx.erase();
    const now = errs.cells.size + errs.regs.size;
    if (now) {
      if (now > eb || !msgEl.classList.contains('note')) {
        setMsg('ルールに合わないところがあるよ（赤いところ）', true);
        if (now > eb) sfx.wrong();
      }
    } else if (msgEl.classList.contains('note')) setMsg(baseMsg());
  };

  // ---- ポインタ ----（判定は ui/touch.ts。測定は scripts/touch-sim.ts）
  //   タップ: なし ⇄ ×（つける・けす）。すばやく 2 回タップ: ねこ。なぞる: × を まとめて つける（はじめの マスが × なら まとめて けす）。ねこの マスは なぞっても かわらない。
  let stroke: Stroke | null = null;
  let downId = -1;
  let snapped = false;
  let lastTap: { i: number; at: number; changed: boolean } | null = null;
  const env: Env = {
    t: 36,
    w,
    h,
    brush: 1,
    editable: () => !cleared,
    get: (i) => st[i]!,
    set: (i, v) => {
      if (cleared) return;
      if (!snapped) {
        snap();
        snapped = true;
      }
      if (v === 1 && st[i] === 0 && auto[i]) return; // 自動 × の 上は なぞっても 手動 × に しない
      if (v === 1 && st[i] !== 1) freshX.add(i);
      st[i] = v;
      afterEdit(v);
    },
  };
  const local = (ev: PointerEvent): [number, number] => {
    const r = board.getBoundingClientRect();
    return [ev.clientX - r.left - PAD, ev.clientY - r.top - PAD];
  };
  // 指の 下の マスを 白く うかせる（なぞると ついてくる。レイアウトは 動かさない）
  let pressEl: SVGElement | null = null;
  const showPress = (x: number, y: number): void => {
    const c = Math.floor(x / t);
    const r = Math.floor(y / t);
    if (c < 0 || r < 0 || c >= w || r >= h) {
      hidePress();
      return;
    }
    const i = r * w + c;
    if (!pressEl) pressEl = mk('rect', { class: 'press' }, gPress);
    pressEl.setAttribute('x', String(ox(i) + 2));
    pressEl.setAttribute('y', String(oy(i) + 2));
    pressEl.setAttribute('width', String(t - 4));
    pressEl.setAttribute('height', String(t - 4));
    pressEl.setAttribute('rx', String(rad()));
  };
  const hidePress = (): void => {
    pressEl?.remove();
    pressEl = null;
  };
  const onDown = (ev: PointerEvent): void => {
    if (cleared || stroke || (ev.pointerType === 'mouse' && ev.button !== 0)) return;
    ev.preventDefault();
    env.t = t;
    const [x, y] = local(ev);
    snapped = false;
    stroke = new Stroke(env, x, y);
    showPress(x, y);
    downId = ev.pointerId;
    try {
      board.setPointerCapture(ev.pointerId);
    } catch {
      /* 無視 */
    }
  };
  const onMove = (ev: PointerEvent): void => {
    const d = stroke;
    if (!d || ev.pointerId !== downId || cleared) return;
    const evs = typeof ev.getCoalescedEvents === 'function' ? ev.getCoalescedEvents() : [];
    for (const e2 of evs.length ? evs : [ev]) {
      const [x, y] = local(e2);
      d.move(x, y);
    }
    {
      const [px, py] = local(ev);
      showPress(px, py);
    }
  };
  const onUp = (ev: PointerEvent): void => {
    const d = stroke;
    if (!d || ev.pointerId !== downId) return;
    stroke = null;
    hidePress();
    const [x, y] = local(ev);
    const i = cleared ? -1 : d.up(x, y);
    if (i < 0) return;
    // 1 回タップは × の付け外し、素早い 2 回タップ（ダブルタップ）で猫を置く（2026-12-11）。
    // 1 回目はその場で反映し、2 回目が同じマスなら 1 回目を取り消して猫にする（すでに猫なら消す）。
    const now = performance.now();
    const prev = lastTap;
    if (prev && prev.i === i && now - prev.at < 320) {
      lastTap = null;
      if (prev.changed && undoStack.length) st = Int8Array.from(undoStack.pop()!);
      snap();
      st[i] = st[i] === 2 ? 0 : 2;
      if (st[i] === 2) freshC.add(i);
      afterEdit(st[i]!);
      return;
    }
    const cur = st[i]!;
    if (cur === 0 && auto[i]) {
      lastTap = { i, at: now, changed: false }; // 自動 ×（ルールで決まる印）は手動の印ではないので、1 回タップでは何も起きない
      return;
    }
    snap();
    st[i] = cur === 0 ? 1 : 0;
    if (st[i] === 1) freshX.add(i);
    lastTap = { i, at: now, changed: true };
    afterEdit(st[i]!);
  };
  const onCancel = (ev: PointerEvent): void => {
    if (stroke && ev.pointerId === downId) {
      stroke = null;
      hidePress();
    }
  };

  const restore = (s2: Uint8Array): void => {
    st = Int8Array.from(s2);
    refresh();
    persist();
    if (errs.cells.size || errs.regs.size) setMsg('ルールに合わないところがあるよ（赤いところ）', true);
    else setMsg(baseMsg());
  };
  const undo = (): void => {
    if (cleared) return;
    if (undoStack.length) restore(undoStack.pop()!);
    else if (stash) {
      const sh = stash;
      undoStack = sh.undo;
      stash = null;
      restore(sh.cur);
    } else return;
    sfx.back();
  };
  const retry = (): void => {
    if (cleared) return;
    if (st.every((v) => v === 0)) return;
    stash = { cur: Uint8Array.from(st), undo: undoStack };
    undoStack = [];
    sfx.back();
    restore(new Uint8Array(P.N));
  };
  const updateHintBadge = (): void => {
    const v = hintBadgeValue(hintGate.left(level.id));
    const btn = q<HTMLButtonElement>('.hint-btn');
    if (v === undefined) delete btn.dataset.hintLeft;
    else btn.dataset.hintLeft = v;
  };
  updateHintBadge();
  /**
   * ヒント = 正しい 1 手（手筋 1 つぶんの ねこ・×）を 自動で 進める（ことば・ハイライトは 出さない）。
   * 1 面 3 回まで 無料、その後は 広告（アプリ版）。解から 外れた ねこ・× が 盤に あるときは、それを 消してから 進める。
   */
  const doHint = async (): Promise<void> => {
    if (cleared) return;
    const okHint = await hintGate.request(level.id);
    updateHintBadge();
    if (!okHint || cleared) return;
    let hh = hintFor(P, st, level.sol, allow);
    if (hh.kind === 'done') {
      sfx.tap();
      return;
    }
    snap();
    if (hh.kind === 'mistake') {
      for (const c of hh.cells) st[c] = 0;
      hh = hintFor(P, st, level.sol, allow);
    }
    let lv = 0;
    if (hh.kind === 'move') {
      for (const c of hh.nots) { st[c] = 1; lv = 1; }
      for (const c of hh.cats) { st[c] = 2; lv = 2; }
    }
    hintsUsed++;
    afterEdit(lv);
    if (!cleared) sfx.hint();
  };

  // もどすを おしつづけると 連続で もどる
  let holdTimer = 0;
  let holdRepeat = false;
  const stopHold = (): void => {
    window.clearTimeout(holdTimer);
    window.clearInterval(holdTimer);
  };
  const onHoldDown = (ev: PointerEvent): void => {
    if (!(ev.target as HTMLElement).closest('.undo-btn') || undoBtn.disabled) return;
    holdRepeat = false;
    stopHold();
    holdTimer = window.setTimeout(() => {
      holdRepeat = true;
      undo();
      holdTimer = window.setInterval(() => {
        if (undoBtn.disabled) stopHold();
        else undo();
      }, 110);
    }, 420);
  };

  const onClick = (ev: Event): void => {
    const el = ev.target as HTMLElement;
    if (el.closest('.undo-btn') && holdRepeat) {
      holdRepeat = false;
      return;
    }
    const chip = el.closest<HTMLElement>('.chip');
    if (chip) {
      sfx.tap();
      flashColor(Number(chip.dataset.k));
    } else if (el.closest('.back-btn')) {
      sfx.back();
      deps.go({ screen: 'home' }); // 戻る = タイトル（ステージ選択は経由しない）
    }
    else if (el.closest('.help-btn')) openHelpSheet();
    else if (el.closest('.settings-btn')) openSettingsSheet();
    else if (el.closest('.undo-btn')) undo();
    else if (el.closest('.retry-btn')) retry();
    else if (el.closest('.hint-btn')) void doHint();
    else if (el.closest('.next-btn') && next) {
      sfx.tap();
      maybeShowInterstitial(stageNo(level.id));
      deps.go({ screen: 'play', levelId: next });
    }
    else if (el.closest('.go-home')) {
      sfx.back();
      deps.go({ screen: 'home' });
    }
  };
  const onKey = (ev: KeyboardEvent): void => {
    if (document.querySelector('.overlay:not([hidden]):not(.game-message)') || ev.ctrlKey || ev.metaKey) return;
    if (ev.key === 'z') undo();
  };

  board.addEventListener('pointerdown', onDown);
  board.addEventListener('pointermove', onMove);
  board.addEventListener('pointerup', onUp);
  board.addEventListener('pointercancel', onCancel);
  root.addEventListener('click', onClick);
  root.addEventListener('pointerdown', onHoldDown);
  root.addEventListener('pointerup', stopHold);
  root.addEventListener('pointercancel', stopHold);
  document.addEventListener('keydown', onKey);
  const ro = new ResizeObserver(() => layout());
  ro.observe(wrap);
  layout();
  errs = errorsOf(P, st);
  refresh();
  setMsg(baseMsg());

  return () => {
    disposed = true;
    stopHold();
    window.clearTimeout(noteTimer);
    window.clearTimeout(overlayTimer);
    window.clearTimeout(hlTimer);
    for (const id of timers) window.clearTimeout(id);
    ro.disconnect();
    document.removeEventListener('keydown', onKey);
    root.removeEventListener('click', onClick);
    root.removeEventListener('pointerdown', onHoldDown);
    root.removeEventListener('pointerup', stopHold);
    root.removeEventListener('pointercancel', stopHold);
  };
}
