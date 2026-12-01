import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { initWasm, Resvg } from '@resvg/resvg-wasm';

// Deterministic brand graphic: official site logo and bundled OFL font.
// Run from any directory with: node scripts/generate-social-share.mjs
const require = createRequire(import.meta.url);
const root = new URL('../', import.meta.url);
const artwork = await readFile(new URL('public/yxstar_logo.png', root));
const font = await readFile(new URL('assets/fonts/NotoSansCJKsc-Regular.otf', root));
await initWasm(await readFile(require.resolve('@resvg/resvg-wasm/index_bg.wasm')));

const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <linearGradient id="background" x2="1" y2="1"><stop stop-color="#f6faff"/><stop offset=".55" stop-color="#eaf3ff"/><stop offset="1" stop-color="#d9f1f6"/></linearGradient>
    <radialGradient id="glow"><stop stop-color="#b9d9ff" stop-opacity=".7"/><stop offset="1" stop-color="#c9e9ff" stop-opacity="0"/></radialGradient>
    <linearGradient id="panel" x2="1" y2="1"><stop stop-color="#fff" stop-opacity=".95"/><stop offset="1" stop-color="#eff8ff" stop-opacity=".6"/></linearGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#background)"/>
  <ellipse cx="1010" cy="300" rx="420" ry="360" fill="url(#glow)"/>
  <rect x="24" y="24" width="1152" height="582" rx="28" fill="none" stroke="#fff" stroke-opacity=".85"/>
  <g font-family="Noto Sans CJK SC">
    <rect x="64" y="57" width="5" height="35" rx="2.5" fill="#ff6b2c"/>
    <text x="84" y="88" font-size="35" fill="#163658" stroke="#163658" stroke-width=".6">宇星脉通</text>
    <text x="66" y="122" font-size="13" letter-spacing="3" fill="#6284aa">YUXING MAITONG</text>
    <text x="64" y="238" font-size="62" fill="#15375b" stroke="#15375b" stroke-width="1">AI数字服务</text>
    <text x="64" y="320" font-size="58" fill="#2566dc" stroke="#2566dc" stroke-width=".8">AI国际贸易获客</text>
    <text x="67" y="382" font-size="27" fill="#244e7c">AI贸易获客 · AI智能运营</text>
    <text x="67" y="426" font-size="23" fill="#5d7796">在线服务工具 · 在线技术支持</text>
    <rect x="817" y="151" width="313" height="319" rx="34" fill="#93bcea" opacity=".15"/>
    <rect x="809" y="140" width="313" height="319" rx="34" fill="url(#panel)" stroke="#fff" stroke-width="2"/>
    <image x="831" y="155" width="270" height="270" xlink:href="data:image/png;base64,${artwork.toString('base64')}"/>
    <text x="966" y="440" text-anchor="middle" font-size="16" fill="#356a9e" letter-spacing="2">AI智能获客</text>
    <path d="M64 513H1134" stroke="#b7cce5" stroke-opacity=".7"/>
    <text x="66" y="561" font-size="23" fill="#245b9e">www.yxstar.shop</text>
    <text x="1134" y="560" text-anchor="end" font-size="18" fill="#6683a3">AI技术与数字服务</text>
  </g>
</svg>`;
const renderer = new Resvg(svg, { font: { fontBuffers: [font], defaultFontFamily: 'Noto Sans CJK SC' } });
const rendered = renderer.render();
const png = rendered.asPng();
await mkdir(new URL('public/media/brand/', root), { recursive: true });
await writeFile(new URL('public/media/brand/yxstar-share-v3.png', root), png);
// Keep previously configured sharing image links working as well.
await writeFile(new URL('public/media/brand/yxstar-share-v2.png', root), png);
await writeFile(new URL('public/media/brand/yxstar-share-v1.png', root), png);
await writeFile(new URL('public/og.png', root), png);
rendered.free();
renderer.free();
console.log(`Saved 1200 × 630 social sharing image (${png.length} bytes), including /og.png compatibility copy.`);
