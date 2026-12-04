import { COLORS, colorsOf } from '../../colors.ts';
import { getLevel, nextLevelId, worldIndexOf } from '../../levels.ts';
import { R, catCounts, errorsOf, hintFor, isSolved, levelAllow, puzOf, tipFor, type Errs, type Hint } from '../../logic.ts';
import { applyPalette, artImg, artUrl, catCell, clearHtml, faceOf, markSvg, palOf, pawCell, starSvg, swatchSvg, xCell } from '../art.ts';
import { iconBack, iconGear, iconHelp, iconHint, iconReset, iconUndo } from '../icons.ts';
import { openHelpSheet, openSettingsSheet } from '../sheets.ts';
import { sfx } from '../sfx.ts';
import { Stroke, type Env } from '../touch.ts';
import type { Deps } from '../types.ts';

const stars = (n: number): string => [0, 1, 2].map((i) => starSvg(i < n, i < n ? '' : 'off').replace('<svg ', `<svg style="--sd:${0.45 + i * 0.28}s" `)).join('');
const reduced = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const MAX_T = 64; // 1 マスの最大（px）
const MIN_T = 22;
const PAD = 3; // 盤の ふちの 余白（px）
const SVGNS = 'http://www.w3.org/2000/svg';
const f1 = (n: number): string => (Math.round(n * 10) / 10).toString();
const HINT = '#ff9d2e';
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
  const pal = palOf(wi);
  applyPalette(wi);
  const pc = colorsOf(level.rm, w); // エリアごとの 色の 番号
  const regName = (r: number): string => COLORS[pc[r]!]!.name;
  const totalCats = level.k.reduce((a, b) => a + b, 0);

  // ---- 状態 ----（0 まだ / 1 × ねこなし / 2 ねこ）
  let st = new Int8Array(P.N);
  let undoStack: Uint8Array[] = [];
  let stash: { cur: Uint8Array; undo: Uint8Array[] } | null = null;
  let cleared = false;
  let disposed = false;
  let hintsUsed = 0;
  let curHint: Hint | null = null;
  let hintStage = 1; // 1 = どの あたりか だけ、2 = 答えの マスまで
  let hintTimer = 0;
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
  const chips = level.k
    .map(
      (k, r) =>
        `<button class="chip" type="button" data-r="${r}" aria-label="${regName(r)}の エリア ねこ ${k} ひき">${swatchSvg(pc[r]!)}<span class="chip-n"><b>0</b>/${k}</span><svg class="chip-ok" viewBox="0 0 24 24" aria-hidden="true"><path d="M5.5 12.6l4.2 4.2 8.8-9.2" fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>`,
    )
    .join('');
  root.innerHTML = `
    <div class="app game-screen">
      <header class="header">
        <div class="header-row">
          <div class="header-left"><button class="icon-btn back-btn" type="button" aria-label="もどる">${iconBack()}</button></div>
          <h1 class="title">ステージ ${level.id}</h1>
          <div class="header-actions">
            <button class="icon-btn help-btn" type="button" aria-label="遊びかた">${iconHelp()}</button>
            <button class="icon-btn settings-btn" type="button" aria-label="設定">${iconGear()}</button>
          </div>
        </div>
        <div class="status-bar"><span class="stat prog" aria-label="ねこの かず"></span></div>
      </header>
      <div class="board-wrap">
        <div class="legend" role="group" aria-label="色ごとの ねこの かず">${chips}</div>
        <div class="stage"><svg class="board" xmlns="${SVGNS}" role="img" aria-label="盤。マスを タップして × → ねこ の じゅんに きりかえる。なぞると × を まとめて つけられる"></svg></div>
        <p class="msg" aria-live="polite"></p>
      </div>
      <p class="sr-only" aria-live="polite"></p>
      <footer class="footer tools">
        <button class="tool undo-btn" type="button" aria-label="ひとつもどす" disabled>${iconUndo()}</button>
        <button class="tool retry-btn" type="button" aria-label="やりなおし">${iconReset()}</button>
        <button class="tool hint-btn" type="button" aria-label="ヒント">${iconHint()}</button>
      </footer>
      <div class="overlay game-message" hidden>
        <div class="sheet message-card">
          ${clearHtml()}
          <p class="message-title">ぜんぶ みつけた！</p>
          <p class="message-stars"></p>
          <p class="message-trail" aria-hidden="true">${[0, 1, 2, 3, 4].map((i) => artImg(i % 2 ? 'paw2' : 'paw1', '', `--pd:${0.9 + i * 0.12}s`)).join('')}</p>
          <p class="message-sub"></p>
          <div class="message-buttons">
            <button class="sheet-btn next-btn" type="button">つぎへ</button>
            <button class="sheet-btn quiet again-btn" type="button">もういちど</button>
            <button class="sheet-btn quiet select-btn" type="button">ステージへ</button>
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
  const chipEls = Array.from(root.querySelectorAll<HTMLElement>('.chip'));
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
  const gHint = mk('g', { class: 'l-hint', 'pointer-events': 'none' }, board);
  const gWin = mk('g', { class: 'l-win', 'pointer-events': 'none' }, board);
  const ox = (i: number): number => PAD + (i % w) * t;
  const oy = (i: number): number => PAD + Math.floor(i / w) * t;
  const rad = (): number => Math.max(2, t * 0.1);

  // ---- 描く ----
  const drawFloor = (): void => {
    gBg.replaceChildren();
    gLine.replaceChildren();
    const W = w * t + PAD * 2;
    const H = h * t + PAD * 2;
    mk('rect', { x: 0, y: 0, width: W, height: H, rx: 13, fill: 'url(#mz-frame)' }, gBg);
    for (let i = 0; i < P.N; i++) mk('rect', { x: ox(i), y: oy(i), width: t, height: t, fill: COLORS[pc[P.rm[i]!]!]!.hex, 'data-role': 'cell', 'data-cell': i }, gBg);
    // 同じ エリアの 中の 目地（うすい 白）
    let d = '';
    for (let i = 0; i < P.N; i++) {
      const r = Math.floor(i / w);
      const c = i % w;
      if (c < w - 1 && P.rm[i] === P.rm[i + 1]) d += `M${ox(i) + t} ${oy(i)}v${t}`;
      if (r < h - 1 && P.rm[i] === P.rm[i + w]) d += `M${ox(i)} ${oy(i) + t}h${t}`;
    }
    mk('path', { d, stroke: pal.joint, 'stroke-opacity': 0.55, 'stroke-width': 1, fill: 'none' }, gLine);
    // エリアの さかい: 生け垣（葉の つぶ）か 石垣（積んだ 石）
    let e = '';
    for (let i = 0; i < P.N; i++) {
      const r = Math.floor(i / w);
      const c = i % w;
      if (c < w - 1 && P.rm[i] !== P.rm[i + 1]) e += `M${ox(i) + t} ${oy(i)}v${t}`;
      if (r < h - 1 && P.rm[i] !== P.rm[i + w]) e += `M${ox(i)} ${oy(i) + t}h${t}`;
    }
    const sw = Math.max(3, t * 0.12);
    const hedge = (dd: string, wd: number, fill = 'none'): void => {
      mk('path', { d: dd, transform: 'translate(0 1.2)', stroke: '#2b2a1a', 'stroke-opacity': 0.22, 'stroke-width': wd + 0.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', fill }, gLine);
      mk('path', { d: dd, stroke: pal.edge, 'stroke-width': wd, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', fill }, gLine);
      if (pal.stone) mk('path', { d: dd, stroke: pal.hi, 'stroke-opacity': 0.75, 'stroke-width': wd * 0.46, 'stroke-linecap': 'butt', 'stroke-dasharray': `${f1(t * 0.3)} ${f1(t * 0.1)}`, fill }, gLine);
      else mk('path', { d: dd, stroke: pal.hi, 'stroke-opacity': 0.9, 'stroke-width': wd * 0.5, 'stroke-linecap': 'round', 'stroke-dasharray': `0.1 ${f1(wd * 0.85)}`, fill }, gLine);
    };
    hedge(e, sw);
    hedge(`M${PAD} ${PAD}h${w * t}v${h * t}h${-w * t}z`, sw * 1.2);
    mk('rect', { x: PAD, y: PAD, width: w * t, height: h * t, fill: 'url(#mz-vig)' }, gLine);
    // エリアの しるし（左上の マス）。色だけに たよらない
    const seen = new Set<number>();
    for (let i = 0; i < P.N; i++) {
      const r = P.rm[i]!;
      if (seen.has(r)) continue;
      seen.add(r);
      const g = mk('g', { class: 'area-mark', 'data-role': 'mark', 'data-region': r }, gLine);
      g.innerHTML = markSvg(pc[r]!, ox(i) + t * 0.1, oy(i) + t * 0.1, t * 0.27, 0.66);
    }
  };
  const drawMarks = (): void => {
    gX.replaceChildren();
    for (let i = 0; i < P.N; i++) {
      if (st[i] !== 1) continue;
      const bad = errs.cells.has(i);
      const e = mk('g', { transform: `translate(${ox(i)} ${oy(i)})`, 'data-role': 'x', 'data-cell': i }, gX);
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
  const clearHint = (): void => {
    window.clearTimeout(hintTimer);
    curHint = null;
    gHint.replaceChildren();
  };
  const ring = (i: number, role: string, dash: boolean, fill: boolean): void => {
    mk('rect', { x: ox(i) + 1.5, y: oy(i) + 1.5, width: t - 3, height: t - 3, rx: rad(), fill: fill ? HINT : 'none', 'fill-opacity': fill ? 0.3 : 0, stroke: HINT, 'stroke-width': 2.8, 'stroke-dasharray': dash ? '6 4' : '0', class: 'hint-ring', 'data-role': role, 'data-cell': i }, gHint);
  };
  const drawHint = (): void => {
    gHint.replaceChildren();
    const hh = curHint;
    if (!hh || hh.kind === 'done') return;
    if (hh.kind === 'mistake') {
      for (const i of hh.cells) ring(i, 'hint-mistake', false, true);
      return;
    }
    for (const i of hh.cells) ring(i, 'hint-why', true, false);
    if (hintStage < 2) return;
    for (const i of hh.cats) ring(i, 'hint-cat', false, true);
    for (const i of hh.nots) {
      ring(i, 'hint-not', false, false);
      const e = mk('g', { transform: `translate(${ox(i)} ${oy(i)})`, class: 'hint-ring', opacity: 0.95 }, gHint);
      e.innerHTML = xCell(t);
    }
  };
  /** 一覧の 札を おすと そのエリアが ふわっと 光る */
  const flashRegion = (r: number): void => {
    window.clearTimeout(hlTimer);
    gHL.replaceChildren();
    for (const i of P.rc[r]!) mk('rect', { x: ox(i), y: oy(i), width: t, height: t, fill: '#fff', class: 'hl-cell' }, gHL);
    hlTimer = window.setTimeout(() => gHL.replaceChildren(), noMotion ? 700 : 1100);
  };
  /** 一覧（色ごとの ねこの かず）と 2 行目 */
  const drawLegend = (): void => {
    const cnt = catCounts(P, st);
    const done = new Set<number>();
    const over = new Set<number>(errs.regs);
    newlyDone = 0;
    chipEls.forEach((el, r) => {
      const k = P.k[r]!;
      const isOver = over.has(r) || cnt[r]! > k;
      const isDone = !isOver && cnt[r] === k;
      if (isDone) done.add(r);
      const justDone = isDone && prevDone !== null && !prevDone.has(r);
      const justOver = isOver && !prevOver.has(r);
      if (justDone) newlyDone++;
      el.classList.toggle('done', isDone);
      el.classList.toggle('over', isOver);
      const b = el.querySelector('b')!;
      if (b.textContent !== String(cnt[r])) b.textContent = String(cnt[r]);
      if (!noMotion && (justDone || justOver)) {
        el.classList.remove('ping', 'shake');
        void el.offsetWidth;
        el.classList.add(justDone ? 'ping' : 'shake');
      }
    });
    prevDone = done;
    prevOver = new Set(over);
    const placed = st.reduce((a, v) => a + (v === 2 ? 1 : 0), 0);
    progEl.classList.toggle('is-done', placed === totalCats && done.size === P.nR);
    progEl.innerHTML = `<img class="prog-ico${done.size === P.nR ? ' done' : ''}" src="${artUrl(faceOf(1))}" alt="" draggable="false" /><span class="stat-label">ねこ</span><b class="stat-num">${placed}</b><span class="stat-label">/ ${totalCats} ひき</span><span class="wname">${pal.name}</span>`;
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
    drawHint();
    drawLegend();
  };

  // ---- 表示 ----
  const baseMsg = (): string => tipFor(wi, li, level.use);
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
    clearHint();
    window.clearTimeout(noteTimer);
    setMsg('');
    const stn = deps.store.record(level.id, hintsUsed);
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
    srEl.textContent = 'ねこを ぜんぶ みつけたよ';
    overlayTimer = window.setTimeout(() => {
      if (disposed) return;
      q('.message-stars').innerHTML = stars(stn);
      q('.message-sub').textContent = hintsUsed ? `ヒント ${hintsUsed} 回` : 'ヒントなし';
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
        setMsg('ルールに あわない ところが あるよ（赤い ところ）', true);
        if (now > eb) sfx.wrong();
      }
    } else if (msgEl.classList.contains('note')) setMsg(baseMsg());
  };

  // ---- ポインタ ----（判定は ui/touch.ts。測定は scripts/touch-sim.ts）
  //   タップ: なし → × → ねこ → なし。なぞる: × を まとめて つける（はじめの マスが × なら まとめて けす）。ねこの マスは なぞっても かわらない。
  let stroke: Stroke | null = null;
  let downId = -1;
  let snapped = false;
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
        if (curHint) clearHint();
        snap();
        snapped = true;
      }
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
    if (curHint) clearHint();
    snap();
    st[i] = (st[i]! + 1) % 3;
    if (st[i] === 2) freshC.add(i);
    else if (st[i] === 1) freshX.add(i);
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
    if (errs.cells.size || errs.regs.size) setMsg('ルールに あわない ところが あるよ（赤い ところ）', true);
    else setMsg(baseMsg());
  };
  const undo = (): void => {
    if (cleared) return;
    clearHint();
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
    clearHint();
    if (st.every((v) => v === 0)) return;
    stash = { cur: Uint8Array.from(st), undo: undoStack };
    undoStack = [];
    sfx.back();
    restore(new Uint8Array(P.N));
  };
  const armHint = (): void => {
    window.clearTimeout(hintTimer);
    hintTimer = window.setTimeout(() => {
      clearHint();
      setMsg(baseMsg());
    }, 12000);
  };
  const regsText = (regs: number[]): string => (regs.length ? `${regs.slice(0, 3).map(regName).join('と ')}の エリア` : 'だいだいの わの あたり');
  // 1 段目で 教える ことば（手筋ごと）。答えの マスは 言わない
  const lookText = (hh: Extract<Hint, { kind: 'move' }>): string => {
    const rt = regsText(hh.regs);
    switch (hh.rule) {
      case R.COUNT:
        return `${rt}の ねこの 数を 見てみよう`;
      case R.ADJ:
        return 'ねこの まわり 8 マスを 見てみよう';
      case R.CAP:
        return `${rt}に 数ぶんの ねこは 入りきるかな`;
      case R.COMMON:
        return `${rt}の ねこは どこに いても 同じ マスの となりに ならないかな`;
      case R.PAIR:
        return `${rt}を まとめて 数えて 入りきるかな`;
      case R.TRY:
        return 'だいだいの わの マスに ねこが いる（いない）と どうなるかな';
      case R.POS:
        return `${rt}の ねこの ならべかたを ぜんぶ しらべてみよう`;
      default:
        return `${rt}を 見てみよう`;
    }
  };
  const cellName = (i: number): string => `${Math.floor(i / w) + 1} 行 ${(i % w) + 1} 列`;
  const listCells = (a: number[]): string => (a.length <= 3 ? a.map(cellName).join('・') : `${a.length} マス`);
  // 2 段目 = 答え（ねこ・ねこなしの マス）。ヒントの 数には 数えない
  const answerText = (hh: Extract<Hint, { kind: 'move' }>): string => {
    const parts: string[] = [];
    if (hh.cats.length) parts.push(`${listCells(hh.cats)}は ねこ`);
    if (hh.nots.length) parts.push(`${listCells(hh.nots)}は ねこなし（×）`);
    return hh.rule < 0 ? hh.text : `${parts.join('、')} ― ${hh.name}`;
  };
  // ヒントは 2 段。1 回目 = 手筋の 名前と 見る 範囲、もう 1 回 おすと 答えの マスと わけ。2 段目は ヒントの 数に 数えない（★に ひびかない）。
  const doHint = (): void => {
    if (cleared) return;
    if (curHint && curHint.kind === 'move' && hintStage === 1) {
      hintStage = 2;
      sfx.hint();
      setMsg(answerText(curHint), true);
      drawHint();
      armHint();
      return;
    }
    clearHint();
    const hh = hintFor(P, st, level.sol, allow);
    if (hh.kind === 'done') return;
    sfx.hint();
    hintsUsed++;
    curHint = hh;
    hintStage = hh.kind === 'move' && hh.rule >= 0 && hh.cells.length ? 1 : 2;
    if (hh.kind === 'move') setMsg(hintStage === 1 ? `手筋「${hh.name}」― ${lookText(hh)}。もう 一度で 答え（★は そのまま）` : answerText(hh), true);
    else setMsg(hh.text, true);
    drawHint();
    persist();
    armHint();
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
      flashRegion(Number(chip.dataset.r));
    } else if (el.closest('.back-btn')) deps.go({ screen: 'select' });
    else if (el.closest('.help-btn')) openHelpSheet();
    else if (el.closest('.settings-btn')) openSettingsSheet();
    else if (el.closest('.undo-btn')) undo();
    else if (el.closest('.retry-btn')) retry();
    else if (el.closest('.hint-btn')) doHint();
    else if (el.closest('.next-btn') && next) deps.go({ screen: 'play', levelId: next });
    else if (el.closest('.again-btn')) deps.go({ screen: 'play', levelId: level.id });
    else if (el.closest('.select-btn')) deps.go({ screen: 'select' });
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
    window.clearTimeout(hintTimer);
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
