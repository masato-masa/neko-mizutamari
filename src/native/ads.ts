// 広告（AdMob）。アプリ版（Capacitor）でだけ動く。ブラウザ版（GitHub Pages）は全部 no-op。
//
// 方針:
//  - 画面の下にバナーを 1 枚だけ出す。インタースティシャルは出さない。
//  - 余白は起動した瞬間（広告の読み込み前）から確保する（html.has-ad と --ad-h。styles/ad.css）。
//    読み込み失敗でも余白はそのまま（盤やボタンが跳ねない）。
//  - 同意（UMP）→ ATT → SDK 初期化 → バナー表示の順。失敗してもゲームは止まらない。
//  - 本番の広告 ID は環境変数（.env.app.local / Codemagic）。無いときは Google のテスト用 ID。

import { isNativeApp, nativePlatform } from './platform.ts';

/** Google 公式のテスト用 ID（誰でも使ってよい。本番 ID と混ぜない）。 */
const TEST_BANNER = {
  ios: 'ca-app-pub-3940256099942544/2934735716',
  android: 'ca-app-pub-3940256099942544/6300978111',
};

const env = import.meta.env as Record<string, string | undefined>;
const BANNER_ID: string =
  (nativePlatform === 'ios' ? env.VITE_ADMOB_BANNER_IOS : env.VITE_ADMOB_BANNER_ANDROID) ||
  (nativePlatform === 'ios' ? TEST_BANNER.ios : TEST_BANNER.android);
const IS_TEST_ID = BANNER_ID.startsWith('ca-app-pub-3940256099942544/');

/** 標準バナー（320×50）の高さ。ad.css の --ad-h と同じ値。 */
export const BANNER_HEIGHT = 50;

type AdMobModule = typeof import('@capacitor-community/admob');
let starting: Promise<void> | null = null;
let admob: AdMobModule | null = null;

// UMP が「プライバシー設定（同意の取り消し）への入口を出せ」と言っているか。
// 取れない・日本など不要の地域では false のまま（= 設定にボタンを出さない）。
let privacyRequired = false;
const privacyListeners = new Set<() => void>();
function setPrivacyRequired(v: boolean): void {
  if (privacyRequired === v) return;
  privacyRequired = v;
  privacyListeners.forEach((f) => f());
}
export const privacyOptionsStore = {
  subscribe(f: () => void): () => void {
    privacyListeners.add(f);
    return () => void privacyListeners.delete(f);
  },
  getSnapshot: (): boolean => privacyRequired,
};

/** バナーの高さぶんの余白を、広告の読み込みより前に確保する。 */
function reserveSpace(): void {
  const root = document.documentElement;
  root.style.setProperty('--ad-h', `${BANNER_HEIGHT}px`);
  root.classList.add('has-ad');
}

/** 起動時に 1 度呼ぶ。余白の確保 → 同意 → ATT → 初期化 → バナー表示。何が失敗しても例外は外に出さない。 */
export function initAds(): Promise<void> {
  if (!isNativeApp) return Promise.resolve();
  reserveSpace();
  starting ??= (async () => {
    try {
      admob = await import('@capacitor-community/admob');
      const { AdMob, AdmobConsentStatus, BannerAdSize, BannerAdPosition } = admob;

      // 1. UMP（同意）。EEA・英国などでだけフォームが出る。
      let info = await AdMob.requestConsentInfo();
      if (info.isConsentFormAvailable && info.status === AdmobConsentStatus.REQUIRED) {
        info = await AdMob.showConsentForm();
      }

      setPrivacyRequired(String(info.privacyOptionsRequirementStatus) === 'REQUIRED');

      // 2. ATT（iOS）。まだ聞いていないときだけ。拒否されても広告は出せる（非パーソナライズ）。
      if (nativePlatform === 'ios') {
        const { status } = await AdMob.trackingAuthorizationStatus();
        if (status === 'notDetermined') await AdMob.requestTrackingAuthorization();
      }

      if (!info.canRequestAds) return;
      await AdMob.initialize();
      await AdMob.showBanner({
        adId: BANNER_ID,
        adSize: BannerAdSize.BANNER,
        position: BannerAdPosition.BOTTOM_CENTER,
        margin: 0,
        isTesting: IS_TEST_ID,
      });
    } catch {
      /* 広告まわりの失敗でゲームを止めない */
    }
  })();
  return starting;
}

/** 設定の「プライバシー設定」から呼ぶ（UMP で必要な場合のみ有効）。 */
export async function openPrivacyOptions(): Promise<void> {
  if (!isNativeApp || !admob) return;
  try {
    await admob.AdMob.showPrivacyOptionsForm();
    const info = await admob.AdMob.requestConsentInfo();
    setPrivacyRequired(String(info.privacyOptionsRequirementStatus) === 'REQUIRED');
  } catch {
    /* 無視 */
  }
}
