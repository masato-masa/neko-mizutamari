import { defineConfig } from 'vite';

// GitHub Pages のプロジェクトページは /neko-mizutamari/ 配下。本番ビルドだけベースパスを付ける。
// `vite build --mode app` は iPhone / Android アプリ（Capacitor）用。WebView はファイルとして配信するので
// base を相対にし、出力も別フォルダ（dist-app）にする。Web 版は従来どおり。
export default defineConfig(({ command, mode }) => {
  const app = mode === 'app';
  return {
    base: app ? './' : command === 'build' ? '/neko-mizutamari/' : '/',
    build: { outDir: app ? 'dist-app' : 'dist' },
  };
});
