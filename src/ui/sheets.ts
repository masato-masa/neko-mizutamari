// 遊びかた・設定・開発者メニュー。素の DOM で、開くときに作って body に足し、閉じるときに外す。
import { demoSvg, pieceSvg } from './art.ts';
import { openPrivacyOptions, privacyOptionsStore } from '../native/ads.ts';
import { isBgmOn, isOn, setBgmOn, setOn, sfx } from './sfx.ts';
import type { Progress } from './storage.ts';

function openSheet(body: string, wire?: (root: HTMLElement, close: () => void) => void): void {
  const overlay = document.createElement('div');
  overlay.className = 'overlay';
  overlay.innerHTML = `<div class="sheet">${body}</div>`;
  document.body.appendChild(overlay);
  sfx.tap(); // 開く音
  let closing = false;
  const close = (): void => {
    if (closing) return;
    closing = true;
    sfx.back(); // 閉じる音
    document.removeEventListener('keydown', onKey);
    // 閉じる 間は クリックを 吸わせない（pointer-events: none）
    overlay.classList.add('closing');
    window.setTimeout(() => overlay.remove(), 170);
  };
  const onKey = (ev: KeyboardEvent): void => {
    if (ev.key === 'Escape') close();
  };
  document.addEventListener('keydown', onKey);
  overlay.addEventListener('click', (ev) => {
    const t = ev.target as HTMLElement;
    if (t === overlay || t.closest('.sheet-close')) close();
  });
  wire?.(overlay, close);
}

export function openHelpSheet(): void {
  const cell = (svg: string, name: string, how: string): string => `<div class="lg-cell"><span class="lg-pic">${svg}</span><span class="lg-name">${name}</span><span class="lg-how">${how}</span></div>`;
  const items = [cell(pieceSvg('area'), '色のエリア', '数は盤の上の一覧'), cell(pieceSvg('x'), '×', '猫はいない'), cell(pieceSvg('cat'), '猫', 'ここにいる')];
  openSheet(
    `<h2 class="sheet-title">遊びかた</h2>
     <ul class="help-list" style="list-style:none;padding-left:0"><li>エリアごとに猫の数が決まっています。猫は周り8マス（斜めも）で隣り合わず、すべての色で数が合えばクリアです。</li></ul>
     <button class="sheet-btn sheet-close" type="button">閉じる</button>`,
  );
}

export function openSettingsSheet(): void {
  openSheet(
    `<h2 class="sheet-title">設定</h2>
     <div class="sheet-row static">
       <span>効果音</span>
       <button class="switch mute-toggle" type="button" role="switch" aria-checked="${isOn()}" aria-label="効果音の入切"></button>
     </div>
     <div class="sheet-row static">
       <span>BGM</span>
       <button class="switch bgm-toggle" type="button" role="switch" aria-checked="${isBgmOn()}" aria-label="BGM の入切"></button>
     </div>
     <button class="sheet-link privacy-btn" type="button" hidden>広告とプライバシーの設定</button>
     <button class="sheet-btn sheet-close" type="button">閉じる</button>`,
    (root) => {
      // アプリ版で、UMP が必要と言った地域（EEA・英国など）にだけ出す。Web 版・日本では出ない。
      const pb = root.querySelector<HTMLButtonElement>('.privacy-btn')!;
      const showPb = (): void => {
        if (!root.isConnected) unsub(); // シートが閉じたら購読をやめる
        else pb.hidden = !privacyOptionsStore.getSnapshot();
      };
      const unsub = privacyOptionsStore.subscribe(showPb);
      showPb();
      pb.addEventListener('click', () => {
        sfx.tap();
        void openPrivacyOptions();
      });
      const b = root.querySelector<HTMLButtonElement>('.bgm-toggle')!;
      b.addEventListener('click', () => {
        const next = !isBgmOn();
        setBgmOn(next);
        sfx.tap();
        b.setAttribute('aria-checked', String(next));
      });
      const t = root.querySelector<HTMLButtonElement>('.mute-toggle')!;
      t.addEventListener('click', () => {
        const next = !isOn();
        setOn(next);
        if (next) sfx.tap();
        t.setAttribute('aria-checked', String(next));
      });
    },
  );
}

export function openDevSheet(store: Progress, refresh: () => void): void {
  openSheet(
    `<h2 class="sheet-title">テストツール</h2>
     <p class="dev-note">本番では使わない、動作確認用のボタンです。</p>
     <button class="sheet-row unlock-all" type="button">全ステージ開放</button>
     <button class="sheet-row danger clear-all" type="button">記録を全部消す</button>
     <p class="dev-status"></p>
     <button class="sheet-link sheet-close" type="button">閉じる</button>`,
    (root) => {
      const status = root.querySelector<HTMLElement>('.dev-status')!;
      root.querySelector('.unlock-all')!.addEventListener('click', () => {
        sfx.tap();
        store.unlockAll();
        status.textContent = '全ステージを開放しました。';
        refresh();
      });
      root.querySelector('.clear-all')!.addEventListener('click', () => {
        sfx.tap();
        if (!window.confirm('記録を全部消しますか？')) return;
        store.clear();
        status.textContent = '記録を消しました。';
        refresh();
      });
    },
  );
}
