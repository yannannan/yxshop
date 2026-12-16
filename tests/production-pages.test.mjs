import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import { PNG } from 'pngjs';

const execute = promisify(execFile);
const entry = new URL('../dist/server/index.js', import.meta.url);
const buildRoot = new URL('../dist/server/', import.meta.url).href;
const dependencies = Object.keys(JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).dependencies);
const loader = `
import { isBuiltin } from 'node:module';
let options;
export function initialize(data) { options = data; }
export async function resolve(specifier, context, nextResolve) {
  if (context.parentURL?.startsWith(options.buildRoot) && !specifier.startsWith('.') && !specifier.startsWith('/') && !specifier.includes(':') && !isBuiltin(specifier)) {
    const name = specifier.startsWith('@') ? specifier.split('/').slice(0, 2).join('/') : specifier.split('/')[0];
    // 模拟 pnpm 的直接依赖边界，不能借用本机 npm 提升的间接依赖。
    if (!options.dependencies.includes(name) || name === options.denied) {
      const error = new Error('Missing production dependency: ' + name);
      error.code = 'ERR_MODULE_NOT_FOUND';
      throw error;
    }
  }
  return nextResolve(specifier, context);
}
`;

async function renderPages(paths, denied = '', homepageConfig = null) {
  const code = `
import { createHash, createHmac } from 'node:crypto';
import { register, createRequire } from 'node:module';
process.env.NODE_ENV = 'production';
process.env.AUTH_SESSION_SECRET = 'production-page-test-only';
register(${JSON.stringify(`data:text/javascript,${encodeURIComponent(loader)}`)}, {
  data: ${JSON.stringify({ buildRoot, dependencies, denied })},
});
const require = createRequire(import.meta.url);
const mysql = require('mysql2/promise');
const rows = [
  { id: 35, name: '链接视频提取工具', tool_slug: 'video-extractor' },
  { id: 37, name: '印章在线制作', tool_slug: 'stamp-maker' },
  { id: 50, name: '站长分析工具', tool_slug: 'webmaster-tools' },
  { id: 51, name: '站长运营工具', tool_slug: 'yxstar-site-tool' },
  { id: 77, name: '免费C盘清理工具', tool_slug: 'c-drive-cleaner' },
  { id: 80, name: '图片在线处理', tool_slug: 'image-processor' },
  { id: 91, name: '文件在线签名', tool_slug: 'document-signature' },
].map(row => ({ ...row, description: '公开工具介绍', detail: '使用说明', tool_charge_type: 'free', entry_configured: 1, updated_at: '2026-10-24T00:00:00Z' }));
let queries = 0;
const homepageConfig = ${JSON.stringify(homepageConfig)};
// 只允许页面读取模拟的公开工具数据；没有真实连接或写业务数据库。
mysql.createPool = () => ({ async execute(sql, values = []) {
  if (sql === 'SELECT status FROM users WHERE phone=?') return [values[0] === '13800000000' ? [{ status: 'active' }] : []];
  if (sql.startsWith('SELECT tool_slug,sort_order,enabled FROM tool_entry_settings')) return [[]];
  if (sql === 'SELECT config_json FROM homepage_display_settings WHERE id=1') return [homepageConfig ? [{ config_json: JSON.stringify(homepageConfig) }] : []];
  if (sql.startsWith('SELECT id,parent_id,name FROM categories WHERE status=')) return [[]];
  if (sql.startsWith("SELECT * FROM products WHERE status='active' AND COALESCE(product_type,'digital')")) return [[]];
  if (sql === "SELECT * FROM products WHERE status='active' AND id=? LIMIT 1") return [[{ id: 1, name: '生产数据库商品一', description: '商品一功能说明', product_type: 'digital' }, { id: 2, name: '生产数据库商品二', description: '商品二交付说明', product_type: 'digital' }].filter(row => row.id === values[0])];
  if (sql.startsWith('SELECT s.slug,s.title,s.summary,')) {
    queries++;
    return [[{ slug: 'ai-site-deployment', title: '生产网站部署服务', summary: '网站部署服务说明' }, { slug: 'ai-system-customization', title: '生产系统定制服务', summary: '系统定制服务说明' }].map(row => ({ ...row, provider_code: 'provider-zhangwei', provider_name: '测试技术人员', avatar: '/technical-services/provider-zhangwei-v1.png', delivery_modes_json: '["online","onsite"]', price: 500, unit: '次' }))];
  }
  if (sql.startsWith('SELECT ') && (sql.includes('FROM tool_software_pages') || sql.includes('FROM tool_software_releases'))) return [[]];
  if (sql.startsWith('SELECT ') && sql.includes('FROM site_analysis_integrations i')) { queries++; return [[{ site_id: '22222222-2222-4222-8222-222222222222', script_token: 'a'.repeat(64), user_id: 1, verified_at: '2026-10-26', host: 'example.org' }]]; }
  const publicTool = sql.includes("FROM products WHERE product_type='tool' AND status='active'") ||
    sql.includes("WHERE tool_slug=? AND product_type='tool' AND status='active'");
  if (!sql.startsWith('SELECT ') || !publicTool) throw new Error('Unexpected database operation in page test');
  queries++;
  return [values.length ? rows.filter(row => row.tool_slug === values[0]) : rows];
} });
Object.assign(process.env, { MYSQL_HOST: 'test.invalid', MYSQL_USER: 'test', MYSQL_PASSWORD: 'test', MYSQL_DATABASE: 'test' });
delete process.env.SIGNATURE_WORD_ENABLED;
delete process.env.SIGNATURE_WORD_WSL_DISTRO;
const errors = [], ssr = require('react-dom/server.edge'), render = ssr.renderToReadableStream;
ssr.renderToReadableStream = (tree, options = {}) => render(tree, {
  ...options,
  onError(error) { errors.push(String(error)); return options.onError?.(error); },
});
const module = await import(${JSON.stringify(entry.href)});
const handler = typeof module.default === 'function' ? module.default : module.default.fetch.bind(module.default);
const pages = [], metadata = [], homeTools = [];
for (const spec of ${JSON.stringify(paths)}) {
  const path = typeof spec === 'string' ? spec : spec.path;
  // Workspace render checks use a signed test account; guest checks explicitly opt out.
  const authenticated = path.startsWith('/ai-leads/workspace') && (typeof spec === 'string' || spec.authenticated !== false);
  const signature = createHmac('sha256', process.env.AUTH_SESSION_SECRET).update('mall_session:13800000000').digest('hex');
  const cookie = 'yxshop_locale=' + (typeof spec === 'object' ? spec.locale || 'zh-CN' : 'zh-CN') + (authenticated ? '; mall_session=13800000000.' + signature : '');
  const response = await handler(new Request('http://localhost:3000' + path, { method: typeof spec === 'object' ? spec.method || 'GET' : 'GET', headers: { 'user-agent': typeof spec === 'object' ? spec.userAgent || 'Mozilla/5.0 (YXStar QA)' : 'Mozilla/5.0 (YXStar QA)', cookie } }));
  if (path.includes('/assets/build/')) {
    const bytes = Buffer.from(await response.arrayBuffer());
    pages.push({ status: response.status, type: response.headers.get('content-type'), hash: createHash('sha256').update(bytes).digest('hex') });
    continue;
  }
  const html = await response.text();
  const $ = require('cheerio').load(html);
  if (path === '/' || path.startsWith('/?') || path === '/api/tools') homeTools.push({ path, cards: $('a.tool-entry-card').length, loading: $('.tool-directory [role="status"]').length > 0, serverTiming: response.headers.get('server-timing') });
  const serviceDetail = path.startsWith('/service/') ? { text: $('.technical-provider-detail-layout').text(), images: $('img[src^="/technical-services/"]').map((_, image) => $(image).attr('src')).get() } : undefined;
  metadata.push({ path, serviceDetail, title: $('head title').text(), description: $('head meta[name="description"]').attr('content'), keywords: $('head meta[name="keywords"]').attr('content'), robots: $('head meta[name="robots"]').attr('content'), canonical: $('head link[rel="canonical"]').attr('href'), descriptionCount: $('head meta[name="description"]').length, keywordsCount: $('head meta[name="keywords"]').length, ogDescription: $('head meta[property="og:description"]').attr('content'), twitterDescription: $('head meta[name="twitter:description"]').attr('content') });
  const mobileAccessCount = (html.match(/data-mobile-access="true"/g) || []).length;
  const portal = { leadIntroDescription: $('.ag-workspace-heading p').text(), leadHeaderDescription: $('.lm-pool-heading p').length, leadHeaderControls: $('.lm-pool-heading button,.lm-pool-heading .lm-demo-badge').length, leadFieldCount: $('.lm-field-settings input').length, leadFieldTriggers: $('.lm-fields-trigger').length, leadFieldHeader: $('.lm-table thead .lm-actions-column .lm-fields-trigger').length, leadBulkActions: $('.lm-result-bar .lm-batch-actions button').length, leadDisabledBulkActions: $('.lm-result-bar .lm-batch-actions button:disabled').length, leadMetricsPanel: $('.lm-metrics-panel>.lm-metrics-heading').length, leadFilterRows: $('.lm-filter-row').length, leadSelectionHeader: $('.lm-table thead .lm-selection input[type=checkbox]').length, leadSelectedSummary: $('.lm-selected-count').text(), leadFilterControls: $('.lm-filter-row input,.lm-filter-row select').length, leadTagChips: $('.lm-table .lm-tags>span').length, leadMetricTones: $('.lm-metric').map((_, card) => $(card).attr('data-tone')).get(), leadCards: $('.lm-lead-card').length, leadTables: $('.lm-table').length, leadTableRows: $('.lm-table tbody tr').length, leadTableHeadings: $('.lm-table thead th').map((_, th) => $(th).text()).get(), customerCards: $('.ag-customer-grid').length, dataMenuOrder: $('.ag-data-nav>button').map((_, button) => $(button).attr('data-data-menu-key')).get(), menuSortMode: $('.ag-data-nav').attr('data-editing'), menuReorderControl: $('.ag-data-sort-toolbar button').text(), favicons: $('head link[rel="icon"]').map((_, link) => $(link).attr('href')).get(), appleIcon: $('head link[rel="apple-touch-icon"]').attr('href'), workspaceDataMenus: $('.ag-data-nav>button').map((_, button) => $(button).attr('aria-label')).get(), supportWidgetCount: $('.site-support-widget').length, oldSupportCount: $('.service-widget,.hp-support-button,.hp-support-dialog,.site-footer-dialog').length, siteStyle: $('body').attr('data-site-style'), directoryBreadcrumb: $('.tool-directory-breadcrumb').length > 0, toolLogos: $('.tool-entry-logo img').map((_,img) => $(img).attr('src')).get(), siteWorkspace: $('.seo-workspace').length === 1, hasOperationsGate: $('.ai-channel-note').length > 0, isPortal: $('.home-portal').length === 1, entryHrefs: $('a.hp-entry').map((_, link) => $(link).attr('href')).get(), optimizedIcons: $('.hp-entry source[type="image/webp"]').map((_, source) => $(source).attr('srcset')).get(), mainHeading: $('h1').first().text() };
  const stampSidebar = path.startsWith('/tools/stamp-maker.html') ? html.match(/<aside class="ds-sidebar">.*?<\\/aside>/s)?.[0] || '' : '';
  const stampMenu = [...stampSidebar.matchAll(/<button[^>]*aria-pressed="(true|false)"[^>]*>.*?<span>([^<]+)<\\/span><\\/button>/gs)].map(match => match.slice(1));
  if (path === '/tools/document-signature.html' || path === '/tools/handprint-maker.html') {
    const sidebar = html.match(/<aside class="ds-sidebar">.*?<\\/aside>/s)?.[0] || '';
    const menu = [...sidebar.matchAll(/<button[^>]*aria-pressed="(true|false)"[^>]*>.*?<span>([^<]+)<\\/span><\\/button>/gs)];
    pages.push({ path, mobileAccessCount, ...portal, status: response.status, menu: menu.map(match => match.slice(1)), sidebarBeforeMain: !!sidebar && html.indexOf(sidebar) < html.indexOf('<main class="ds-main"'), hasCanvas: html.includes('id="ds-draw-heading"'), stampInactive: html.includes('id="ds-stamp-maker" hidden=""') });
    continue;
  }
  const trackerSource = 'https://www.yxstar.shop/s/RDYfVdtkRd-iXLHGxvrdEA';
  const trackerTags = [...html.matchAll(/<script[^>]*>/g)].filter(match => match[0].includes('src="' + trackerSource + '"'));
  pages.push({ path, mobileAccessCount, ...portal, siteWorkspace: html.includes("seo-workspace"), leadsLanding: html.includes("al-hero-copy"), leadPhotoCount: html.split('src="/media/ai-leads/').length - 1, leadChineseImage: html.includes('src="/media/ai-leads/workspace/prospecting-zh.webp'), leadEnglishImage: html.includes('src="/media/ai-leads/workspace/prospecting-en.webp'), leadsWorkspace: html.includes("al-workspace-shell"), leadStart: html.includes('href="/ai-leads/workspace"'), leadPreview: html.includes("本次为执行演示") || html.includes("Execution demo only"), sharedLeadHeader: (html.match(/<header class="topbar refined-topbar compact-topbar unified-topbar"/g) || []).length === 1 && html.includes("storefront-account-actions"), location: response.headers.get("location"), script: (path.startsWith('/api/site-tracker/') || path.startsWith('/s/')) && response.status === 200 ? html : undefined, siteTrackerCount: trackerTags.length, siteTrackerInHead: trackerTags.every(match => match.index < html.indexOf('</head>')), siteTrackerSkipsAdmin: trackerTags.every(match => match[0].includes('data-exclude-path="/admin"')), status: response.status, failed: html.includes('This page couldn'), hasBrand: html.includes('宇星脉通'), hasVideoForm: html.includes('粘贴视频链接'), hasStampPreview: html.includes('效果预览'), language: /<html[^>]*lang="([^"]+)"/.exec(html)?.[1], hasImageWorkspace: html.includes('ip-workspace'), englishImage: html.includes('Online Image Editor'), englishNav: html.includes('AI Digital Services'), englishPoints: html.includes('One balance. Many possibilities.'), englishStamp: html.includes('Design Your Stamp'), englishVideo: html.includes('Paste a Video Link'), chineseAdmin: html.includes('正在验证管理权限'), wordReady: html.includes('"wordReady":true') });
  if (path.startsWith('/tools/c-drive-cleaner.html')) Object.assign(pages.at(-1), { cleaner: html.includes('class="cleaner-site"'), pending: html.includes('版本即将发布'), englishCleaner: html.includes('Coming soon') && html.includes('Free C: drive cleanup') && html.includes('Yuxing Disk Manager'), genericLaunch: html.includes('class="tool-detail"'), requestedHero: html.includes('class="cleaner-hero-title"') && html.includes('class="cleaner-hero-tagline"') && (html.includes('免费C盘清理100%释放') || html.includes('Free C: drive cleanup · 100% space release')), sharedNav: html.includes('unified-topbar') && html.includes('href="/ai-leads"') && html.includes('href="/?channel=technical#channel-content"') && html.includes('storefront-account-actions') && !html.includes('class="cleaner-header"'), disabledDownload: html.includes('class="cleaner-download" disabled=""'), canonical: html.includes('https://www.yxstar.shop/tools/c-drive-cleaner.html'), screenshots: (html.match(/role="tab"[^>]*aria-selected=/g) || []).length, heroCarousel: html.includes('cleaner-showcase cleaner-showcase-hero'), hasDetails: html.includes('class="cleaner-carousel-detail"'), hasCarousel: html.includes('class="cleaner-carousel-viewport"') && (html.includes('暂停轮播') || html.includes('Pause slideshow')), stackedStories: html.includes('class="cleaner-story"'), loginFree: html.includes('免登录下载') || html.includes('No login to download') });
  Object.assign(metadata.at(-1), { verification360: $('head meta[name="360-site-verification"]').attr('content'), verification360Count: $('head meta[name="360-site-verification"]').length, ogTitle: $('head meta[property="og:title"]').attr('content'), ogImage: $('head meta[property="og:image"]').attr('content'), twitterTitle: $('head meta[name="twitter:title"]').attr('content'), twitterImage: $('head meta[name="twitter:image"]').attr('content') });
  if (stampSidebar) Object.assign(pages.at(-1), { menu: stampMenu, stampActive: /id="ds-stamp-maker" aria-labelledby/.test(html), structuredData: html.includes('application/ld+json'), embeddedStamp: html.includes('stamp-signature-view') });
}
console.log(JSON.stringify({ pages, metadata, homeTools, errors, queries }));
`;
  const { stdout } = await execute(process.execPath, ['--input-type=module', '-e', code], { timeout: 30000, windowsHide: true, maxBuffer: 1000000 });
  return JSON.parse(stdout.trim().split(/\r?\n/).at(-1));
}

const needsBuild = !existsSync(entry) ? '请先执行 pnpm build 生成生产包' : false;

test('生产工作台拒绝游客直达，返回宣传页并保留登录后目标与主题', { skip: needsBuild }, async () => {
  const result = await renderPages([{ path: '/ai-leads/workspace?agent=website&homeVersion=classic', authenticated: false }]);
  const page = result.pages[0];
  assert.equal(page.status, 307); assert.equal(page.leadsWorkspace, false);
  const target = new URL(page.location, 'https://example.test');
  assert.equal(target.pathname, '/ai-leads'); assert.equal(target.searchParams.get('login'), '1');
  assert.equal(target.searchParams.get('returnTo'), '/ai-leads/workspace?agent=website&homeVersion=classic');
  assert.equal(target.searchParams.get('homeVersion'), 'classic');
});

test('生产双首页保留八个实际入口、独立预览和智能体深链，素材随发布包完整交付', { skip: needsBuild }, async () => {
  const result = await renderPages([{ path: '/', userAgent: 'Googlebot' }, { path: '/home/classic', userAgent: 'Googlebot' }, { path: '/home/tech', userAgent: 'Googlebot' }, { path: '/home/tech', locale: 'en', userAgent: 'Googlebot' }, '/ai-leads/workspace?agent=website', '/ai-leads/workspace?agent=social']);
  assert.deepEqual(result.errors, []); assert.ok(result.pages.every(page => page.status === 200));
  assert.equal(result.pages[0].isPortal, true); assert.equal(result.pages[1].isPortal, false); assert.equal(result.pages[2].isPortal, true);
  assert.deepEqual(result.pages[0].entryHrefs, ['/ai-leads', '/ai-operations', '/ai-leads', '/ai-leads', '/tools', '/?channel=mall#channel-content', '/?channel=technical#channel-content', '/account']);
  assert.equal(result.pages[4].mainHeading, 'AI智能建站'); assert.equal(result.pages[5].mainHeading, 'AI新媒体运营');
  for (const meta of result.metadata.slice(1, 4)) { assert.match(meta.robots, /noindex/); assert.equal(new URL(meta.canonical).href, 'https://www.yxstar.shop/'); }
  assert.doesNotMatch(result.metadata[0].robots, /noindex/);
  for (const meta of result.metadata.slice(0, 4)) { assert.equal(meta.verification360, 'b6dd3d317ec534cc6cb550f99f5158dc'); assert.equal(meta.verification360Count, 1); }
  for (const name of ['background.jpg', ...['leads-spider-ai','webmaster','website','social','tools','digital','technical','account'].map(name => name + '.png')]) {
    assert.deepEqual(readFileSync(new URL('../dist/client/media/home-portal/' + name, import.meta.url)), readFileSync(new URL('../public/media/home-portal/' + name, import.meta.url)));
  }
  const icons = ['leads-spider-ai','webmaster','website','social','tools','digital','technical','account'];
  assert.deepEqual(result.pages[0].optimizedIcons, icons.map(name => '/media/home-portal/' + name + '.webp'));
  let originalBytes = 0, optimizedBytes = 0;
  for (const name of icons) {
    const webp = readFileSync(new URL('../public/media/home-portal/' + name + '.webp', import.meta.url));
    assert.equal(webp.toString('ascii', 0, 4), 'RIFF'); assert.equal(webp.toString('ascii', 8, 12), 'WEBP');
    assert.deepEqual(readFileSync(new URL('../dist/client/media/home-portal/' + name + '.webp', import.meta.url)), webp);
    originalBytes += readFileSync(new URL('../public/media/home-portal/' + name + '.png', import.meta.url)).length;
    optimizedBytes += webp.length;
  }
  assert.ok(optimizedBytes < originalBytes / 4, 'Homepage icon transfer should remain below one quarter of the original PNGs.');
});

test('生产首页及经典预览输出新标题、描述和真实随包发布的分享图', { skip: needsBuild }, async () => {
  const result = await renderPages([{ path: '/', userAgent: 'Googlebot' }, { path: '/home/classic', userAgent: 'Googlebot' }]);
  assert.deepEqual(result.errors, []);
  assert.ok(result.pages.every(page => page.status === 200));
  for (const meta of result.metadata) {
    assert.equal(meta.title, 'AI数字服务、AI国际贸易获客、AI贸易获客｜宇星脉通');
    assert.ok(meta.description.startsWith('宇星脉通汇集AI技术领域、提供AI国际贸易获客、AI贸易获客、AI智能运营、提供AI数字在线服务工具与在线技术支持'));
    assert.equal(meta.ogTitle, meta.title); assert.equal(meta.twitterTitle, meta.title);
    assert.equal(meta.ogImage, 'https://www.yxstar.shop/media/brand/yxstar-share-v3.png');
    assert.equal(meta.twitterImage, meta.ogImage);
  }
  for (const path of ['media/brand/yxstar-share-v3.png', 'media/brand/yxstar-share-v2.png', 'media/brand/yxstar-share-v1.png', 'og.png']) {
    assert.deepEqual(readFileSync(new URL('../dist/client/' + path, import.meta.url)), readFileSync(new URL('../public/' + path, import.meta.url)));
  }
});

test('生产首页随后台风格切换并应用自定义SEO，强制科技预览不改后台默认值', { skip: needsBuild }, async () => {
  const config = { mode: 'grouped', sectionOrder: ['tools'], itemOrder: [], style: 'classic', seo: { zh: { title: '后台配置的首页标题', description: '后台配置的首页介绍', keywords: ['自定义首页词'] }, en: { title: '', description: '', keywords: [] }, image: '/og.png' } };
  const result = await renderPages([{ path: '/', userAgent: 'Googlebot' }, { path: '/home/tech', userAgent: 'Googlebot' }], '', config);
  assert.deepEqual(result.errors, []); assert.equal(result.pages[0].isPortal, false); assert.equal(result.pages[1].isPortal, true);
  for (const meta of result.metadata) { assert.equal(meta.title, config.seo.zh.title); assert.ok(meta.description.startsWith(config.seo.zh.description)); assert.ok(meta.keywords.includes('自定义首页词')); assert.ok(meta.description.includes('AI外贸获客')); assert.equal(meta.ogImage, 'https://www.yxstar.shop/og.png'); assert.equal(meta.twitterImage, meta.ogImage); }
});

test('首页生产HTML直接含工具卡片，没有客户端读取占位，上门频道不读取工具且API含耗时', { skip: needsBuild }, async () => {
  const result = await renderPages(['/?channel=mall', '/?channel=technical', '/api/tools']);
  assert.deepEqual(result.errors, []); assert.deepEqual(result.pages.map(page => page.status), [200, 200, 200]);
  assert.equal(result.homeTools[0].cards, 8); assert.equal(result.homeTools[0].loading, false); assert.equal(result.homeTools[1].cards, 0);
  assert.equal(result.queries, 2); assert.match(result.homeTools[2].serverTiming, /^tools;dur=\d+$/);
});

test('上门服务详情首屏含后台正文和轻量图片，SEO与页面共享一次读取，素材随包发布', { skip: needsBuild }, async () => {
  const result = await renderPages([{ path: '/service/ai-site-deployment' }, { path: '/service/ai-system-customization', locale: 'en' }]);
  assert.deepEqual(result.errors, []); assert.deepEqual(result.pages.map(page => page.status), [200, 200]); assert.equal(result.queries, 1);
  for (const [index, title] of ['生产网站部署服务', '生产系统定制服务'].entries()) {
    const detail = result.metadata[index].serviceDetail;
    assert.ok(detail.text.includes(title)); assert.ok(detail.images.length >= 2);
    assert.ok(detail.images.every(image => image.endsWith('-v2.webp'))); assert.ok(detail.images.some(image => image.includes('portrait-v2.webp')));
  }
  for (const name of ['ai-technical-service-hero', ...['zhangwei', 'lina', 'wangqiang'].flatMap(name => [`provider-${name}-card`, `provider-${name}-portrait`])]) {
    const path = `technical-services/${name}-v2.webp`;
    assert.deepEqual(readFileSync(new URL('../dist/client/' + path, import.meta.url)), readFileSync(new URL('../public/' + path, import.meta.url)));
  }
});

test('所有页面在服务器HTML头部提供独立SEO，含四个固定词且私有页面维持noindex', { skip: needsBuild }, async () => {
  const paths = ['/', '/tools', '/products', '/ai-operations', '/ai-leads', '/ai-leads/workspace', '/product/1', '/product/2', '/service/ai-site-deployment', '/service/ai-system-customization', '/account', '/account/orders', '/account/activity', '/account/profile', '/points', '/addresses', '/orders', '/checkout/demo-order', '/service-orders', '/service-orders/demo-order', '/technician', '/admin', '/tools/stamp-maker.html', '/tools/handprint-maker.html', '/tools/document-signature.html', '/tools/c-drive-cleaner.html', '/tools/image-processor.html', '/tools/video-extractor.html', '/tools/yxstar-site-tool.html'];
  const result = await renderPages(paths.map(path => ({ path })));
  assert.deepEqual(result.errors, [], JSON.stringify(result.pages.filter(page => page.status !== 200 || page.failed).map(page => ({ path: page.path, status: page.status })))); assert.ok(result.pages.every(page => page.status === 200));
  const titles = new Set();
  for (const meta of result.metadata) {
    assert.equal(meta.descriptionCount, 1, meta.path); assert.equal(meta.keywordsCount, 1, meta.path);
    for (const term of ['宇星脉通', 'AI智能获客', 'AI贸易获客', 'AI外贸获客']) { assert.ok(meta.keywords.includes(term), meta.path); assert.ok(meta.description.includes(term), meta.path); }
    assert.equal(meta.ogDescription, meta.description, meta.path); assert.equal(meta.twitterDescription, meta.description, meta.path);
    assert.ok(!titles.has(meta.title), meta.path); titles.add(meta.title);
    const privatePage = /^\/(?:account|points|addresses|orders|checkout|service-orders|technician|admin)(?:\/|$)/.test(meta.path) || meta.path === '/ai-leads/workspace';
    assert.equal(meta.robots.includes('noindex'), privatePage, meta.path);
    if (privatePage) assert.equal(meta.canonical, undefined, meta.path);
    else assert.equal(new URL(meta.canonical).href, new URL(meta.path, 'https://www.yxstar.shop').href, meta.path);
  }
  assert.ok(result.metadata.find(meta => meta.path === '/product/1').title.includes('生产数据库商品一'));
  assert.ok(result.metadata.find(meta => meta.path === '/service/ai-site-deployment').title.includes('生产网站部署服务'));
  const english = await renderPages([{ path: '/ai-leads', locale: 'en', userAgent: 'Googlebot' }, { path: '/tools/stamp-maker.html', locale: 'en', userAgent: 'Baiduspider' }, { path: '/account', locale: 'en' }]);
  assert.deepEqual(english.errors, []);
  for (const meta of english.metadata) { assert.match(meta.title, /Yuxing Maitong/); for (const term of ['宇星脉通', 'AI智能获客', 'AI贸易获客', 'AI外贸获客']) { assert.ok(meta.keywords.includes(term)); assert.ok(meta.description.includes(term)); } }
});

test('站长旧链接实际生产渲染工作区，获客宣传及工作台中英文保留统一导航且只有预览', { skip: needsBuild }, async () => {
  const result = await renderPages(['/tools/yxstar-site-tool.html', '/ai-leads', { path: '/ai-leads', locale: 'en' }, '/ai-leads/workspace', { path: '/ai-leads/workspace', locale: 'en' }]);
  assert.deepEqual(result.errors, [], JSON.stringify(result.pages.map(page => ({ path: page.path, status: page.status, landing: page.leadsLanding, workspace: page.leadsWorkspace, location: page.location }))));
  assert.deepEqual(result.pages.map(page => page.status), [200,200,200,200,200]);
  assert.equal(result.pages[0].siteWorkspace, true);
  for (const page of result.pages.slice(1, 5)) { assert.equal(page.sharedLeadHeader, true); assert.equal(page.mobileAccessCount, 1); }
  for (const page of result.pages.slice(1, 3)) { assert.equal(page.leadsLanding, true); assert.equal(page.leadStart, true); assert.equal(page.leadPhotoCount, 6); }
  for (const page of result.pages.slice(3, 5)) { assert.equal(page.leadsWorkspace, true); assert.equal(page.leadPreview, true); }
  assert.equal(result.pages[1].leadChineseImage, true); assert.equal(result.pages[1].leadEnglishImage, false);
  assert.equal(result.pages[2].leadChineseImage, false); assert.equal(result.pages[2].leadEnglishImage, true);
  assert.equal(result.pages[2].englishNav, true); assert.equal(result.pages[4].language, 'en');
  // permanentRedirect is intentional RSC control flow; verify the actual HTTP response separately.
  const redirect = await renderPages(['/tools/ai-leads.html']);
  assert.equal(redirect.pages[0].status, 308); assert.equal(redirect.pages[0].location, '/ai-leads');
});

test('全局手机与客服入口在两版各公共页面只显示一次，后台不展示', { skip: needsBuild }, async () => {
  const paths = ['/', '/?channel=mall', '/tools', '/products', '/ai-leads', '/ai-leads/workspace', '/account', '/checkout/test-order', '/tools/image-processor.html', '/tools/document-signature.html', '/tools/handprint-maker.html', '/tools/c-drive-cleaner.html', '/admin'];
  const result = await renderPages(paths.flatMap(path => ['classic', 'tech'].map(style => ({ path: path + (path.includes('?') ? '&' : '?') + 'style=' + style, authenticated: true }))));
  assert.deepEqual(result.errors, []);
  for (const page of result.pages) {
    assert.equal(page.status, 200, page.path);
    const expected = page.path.startsWith('/admin') ? 0 : 1;
    assert.equal(page.mobileAccessCount, expected, page.path);
    assert.equal(page.supportWidgetCount, expected, page.path);
    assert.equal(page.oldSupportCount, 0, page.path);
  }
});

test('我的AI任务与四个新增数据菜单在生产中英文入口可直接访问且保持七个菜单', { skip: needsBuild }, async () => {
  const views = [['tasks', '我的AI任务', 'My AI tasks'], ['campaigns', '我的营销', 'My campaigns'], ['sites', '我的建站', 'My websites'], ['operations', '运营记录', 'Content records'], ['statistics', '数据统计', 'Data statistics']];
  for (const locale of ['zh-CN', 'en']) {
    const result = await renderPages(views.map(([view]) => ({ path: '/ai-leads/workspace?view=' + view, locale, authenticated: true })));
    assert.deepEqual(result.errors, []);
    result.pages.forEach((page, index) => {
      assert.equal(page.status, 200, page.path);
      assert.equal(page.mainHeading, views[index][locale === 'en' ? 2 : 1], page.path);
      assert.equal(page.workspaceDataMenus.length, 7);
      assert.deepEqual(page.dataMenuOrder, ['leads', 'customers', 'history', 'campaigns', 'sites', 'operations', 'statistics']);
      assert.equal(page.menuSortMode, 'false');
      assert.equal(page.menuReorderControl, locale === 'en' ? 'Reorder' : '调整顺序');
      for (const [, zh, en] of views) assert.ok(page.workspaceDataMenus.includes(locale === 'en' ? en : zh));
      assert.equal(page.supportWidgetCount, 1);
    });
  }
});

test('全站页面包含品牌favicon引用，多尺寸ICO和手机图标完整随发布包交付', { skip: needsBuild }, async () => {
  function verifyTransparentMark(bytes) {
    const { width, height, data } = PNG.sync.read(bytes);
    for (const [x, y] of [[0, 0], [width - 1, 0], [0, height - 1], [width - 1, height - 1]]) assert.equal(data[(y * width + x) * 4 + 3], 0, 'Favicon corners must be transparent');
    let visible = 0, transparent = 0;
    for (let offset = 3; offset < data.length; offset += 4) { if (data[offset] > 200) visible++; if (data[offset] === 0) transparent++; }
    assert.ok(visible > 0, 'Brand artwork must remain visible'); assert.ok(transparent > width * height / 3, 'Favicon background must remain transparent');
  }
  for (const name of ['favicon.ico', 'favicon-32x32.png', 'apple-touch-icon.png', 'favicon.svg']) {
    assert.deepEqual(readFileSync(new URL('../dist/client/' + name, import.meta.url)), readFileSync(new URL('../public/' + name, import.meta.url)));
  }
  const ico = readFileSync(new URL('../public/favicon.ico', import.meta.url));
  assert.equal(ico.readUInt16LE(0), 0); assert.equal(ico.readUInt16LE(2), 1); assert.equal(ico.readUInt16LE(4), 4);
  for (const [index, size] of [16, 32, 48, 256].entries()) {
    const entry = 6 + index * 16, offset = ico.readUInt32LE(entry + 12), length = ico.readUInt32LE(entry + 8);
    assert.equal(ico[entry] || 256, size); assert.equal(ico[entry + 1] || 256, size); assert.ok(offset + length <= ico.length);
    assert.equal(ico.toString('ascii', offset + 1, offset + 4), 'PNG');
    assert.equal(ico.readUInt32BE(offset + 16), size); assert.equal(ico.readUInt32BE(offset + 20), size);
    verifyTransparentMark(ico.subarray(offset, offset + length));
  }
  for (const [name, size] of [['favicon-32x32.png', 32], ['apple-touch-icon.png', 180]]) {
    const png = readFileSync(new URL('../public/' + name, import.meta.url));
    assert.equal(png.readUInt32BE(16), size); assert.equal(png.readUInt32BE(20), size);
    if (name === 'favicon-32x32.png') verifyTransparentMark(png);
  }
  const svgImage = /base64,([^"\s]+)/.exec(readFileSync(new URL('../public/favicon.svg', import.meta.url), 'utf8'));
  assert.ok(svgImage); verifyTransparentMark(Buffer.from(svgImage[1], 'base64'));
  const result = await renderPages(['/?homeVersion=classic', '/?homeVersion=tech', '/tools', '/tools/image-processor.html', '/ai-leads', { path: '/ai-leads/workspace', authenticated: true }, '/account', '/admin', { path: '/tools', locale: 'en' }]);
  assert.deepEqual(result.errors, []);
  for (const page of result.pages) {
    assert.equal(page.status, 200, page.path);
    assert.deepEqual(page.favicons, ['/favicon.ico?v=yxstar-2', '/favicon-32x32.png?v=yxstar-2'], page.path);
    assert.equal(page.appleIcon, '/apple-touch-icon.png?v=yxstar-2', page.path);
  }
});

test('线索管理生产双版本与中英文展示表格和完整挖掘字段，客户管理保持独立界面', { skip: needsBuild }, async () => {
  for (const locale of ['zh-CN', 'en']) {
    const result = await renderPages(['classic', 'tech'].flatMap(version => ['leads', 'customers'].map(view => ({ path: '/ai-leads/workspace?view=' + view + '&homeVersion=' + version, authenticated: true, locale }))));
    assert.deepEqual(result.errors, []);
    for (const page of result.pages) {
      assert.equal(page.status, 200, page.path);
      assert.deepEqual(page.leadMetricTones, ['blue', 'green', 'amber', 'violet']);
      assert.equal(page.leadCards, 0); assert.equal(page.leadTables, 1); assert.equal(page.leadTableRows, 4);
      for (const label of locale === 'en' ? ['Account information', 'Source and discovery task', 'Profile bio', 'Contact information', 'AI note / Follow-up note', 'Customer tags', 'Country / region', 'Mined / created at', 'Lead status', 'Actions'] : ['账号信息', '来源与挖掘任务', '主页介绍', '联系方式', 'AI备注 / 跟进备注', '客户标签', '国家/地区', '挖掘 / 创建时间', '线索状态', '操作']) assert.ok(page.leadTableHeadings.some(heading => heading.startsWith(label)), label);
      assert.equal(page.customerCards, 1);
      assert.equal(page.leadHeaderDescription, 0); assert.equal(page.leadHeaderControls, 0); assert.equal(page.leadFieldCount, 0); assert.equal(page.leadFieldTriggers, 1); assert.equal(page.leadFieldHeader, 1); assert.equal(page.leadBulkActions, 4); assert.equal(page.leadDisabledBulkActions, 4); assert.equal(page.leadMetricsPanel, 1); assert.equal(page.leadFilterRows, 2); assert.equal(page.leadSelectionHeader, 1); assert.equal(page.leadSelectedSummary, locale === 'en' ? '0 leads selected' : '已勾选 0 条线索'); assert.equal(page.leadFilterControls, 6); assert.ok(page.leadTagChips > 0);
      if (page.path.includes('view=leads')) assert.equal(page.leadIntroDescription, '');
      assert.equal(page.mainHeading, page.path.includes('view=leads') ? locale === 'en' ? 'Lead management' : '线索管理' : locale === 'en' ? 'Customer management' : '客户管理');
      assert.equal(page.supportWidgetCount, 1);
    }
  }
});

test('生产聊天附件与发送接口可加载，匿名客户/技术人员/管理员均不能读取或发送', { skip: needsBuild }, async () => {
  const result=await renderPages(['/api/technical-chat/attachment?audience=customer&message=1&file=test','/api/technical-chat/attachment?audience=admin&message=1&file=test','/api/technical-chat/attachment?audience=technician&message=1&file=test',{path:'/api/technical-chat/messages?audience=customer',method:'POST'},{path:'/api/technical-chat/messages?audience=admin',method:'POST'}]);
  assert.deepEqual(result.errors,[]);assert.deepEqual(result.pages.map(page=>page.status),[401,403,403,401,403]);assert.equal(result.queries,0);
});

test('C盘清理独立软件页生产中英文渲染，待发布不可下载，发布接口仅管理员访问', { skip: needsBuild }, async () => {
  const result = await renderPages(['/tools/c-drive-cleaner.html', { path: '/tools/c-drive-cleaner.html', locale: 'en' }, '/api/admin/software?tool=77', { path: '/api/admin/software/upload?tool=77', method: 'POST' }, '/api/tools/software/download?release=bad', '/api/tools/software/download?release=11111111-1111-4111-8111-111111111111', { path: '/api/tools/software/download', method: 'HEAD' }]);
  assert.deepEqual(result.errors, []); assert.deepEqual(result.pages.map(page => page.status), [200,200,403,403,404,404,405]);
  for (const page of result.pages.slice(0, 2)) { assert.equal(page.cleaner, true); assert.equal(page.genericLaunch, false); assert.equal(page.requestedHero, true); assert.equal(page.sharedNav, true); assert.equal(page.disabledDownload, true); assert.equal(page.canonical, true); assert.equal(page.screenshots, 11); assert.equal(page.heroCarousel, true); assert.equal(page.hasDetails, true); assert.equal(page.hasCarousel, true); assert.equal(page.stackedStories, false); assert.equal(page.loginFree, true); }
  assert.equal(result.pages[0].pending, true); assert.equal(result.pages[1].englishCleaner, true); assert.equal(result.pages[1].language, 'en'); assert.equal(result.pages[1].englishNav, true);
});

test('获客宣传功能位图随生产包发布，素材与生成来源不依赖远程热链', { skip: needsBuild }, () => {
  const manifest = JSON.parse(readFileSync(new URL('../public/media/ai-leads/assets.json', import.meta.url), 'utf8'));
  for (const asset of manifest.assets) assert.deepEqual(readFileSync(new URL('../dist/client/media/ai-leads/' + asset.file, import.meta.url)), readFileSync(new URL('../public/media/ai-leads/' + asset.file, import.meta.url)));
  for (const file of ['assets.json', 'ASSETS.md']) assert.deepEqual(readFileSync(new URL('../dist/client/media/ai-leads/' + file, import.meta.url)), readFileSync(new URL('../public/media/ai-leads/' + file, import.meta.url)));
});

test('生产站长入口直达看板，获客入口先展示宣传页且已登录账户可进入工作台', { skip: needsBuild }, async () => {
  const result = await renderPages(['/', '/ai-operations', '/ai-leads/workspace', { path: '/ai-operations', locale: 'en' }]);
  assert.deepEqual(result.errors, []); assert.ok(result.pages.every(page => page.status === 200));
  assert.equal(result.pages[0].entryHrefs[0], '/ai-leads');
  assert.equal(result.pages[1].siteWorkspace, true); assert.equal(result.pages[1].hasOperationsGate, false);
  assert.equal(result.pages[3].siteWorkspace, true); assert.equal(result.pages[3].hasOperationsGate, false);
  assert.equal(result.pages[2].mainHeading, 'AI智能线索挖掘');
});

test('8张软件原图随生产包静态资源发布，部署无需临时文件夹或手动上传截图', { skip: needsBuild }, () => {
  const directory = '../public/software/c-drive-cleaner/', names = ['overview', 'disks', 'analysis', 'file-report', 'cleanup', 'residuals', 'ai-mall', 'ai-tools'];
  for (const name of names) assert.deepEqual(readFileSync(new URL('../dist/client/software/c-drive-cleaner/' + name + '.png', import.meta.url)), readFileSync(new URL(directory + name + '.png', import.meta.url)));
});

test('生产长短接入脚本可独立运行并去重，不依赖构建闭包、商城登录或内部HTTP地址', { skip: needsBuild }, async () => {
  const paths=['/s/IiIiIiIiQiKCIiIiIiIiIg','/api/site-tracker/'+'a'.repeat(64)],result=await renderPages(paths);
  assert.deepEqual(result.pages.map(page=>page.status),[200,200]);assert.deepEqual(result.errors,[]);
  const sent=[],storage=new Map(),origin='https://www.yxstar.shop',document={currentScript:{src:origin+paths[0]},referrer:'https://www.google.com/'};
  const context={window:{addEventListener(){},dispatchEvent(){}},document,navigator:{doNotTrack:'0'},history:{pushState(){},replaceState(){}},location:new URL('https://example.org/?secret=hidden#private'),URL,URLSearchParams,Math,Date,Number,Event,crypto:{randomUUID:()=> '11111111-1111-4111-8111-111111111111'},sessionStorage:{getItem:key=>storage.get(key),setItem:(key,value)=>storage.set(key,value)},fetch:async(endpoint,options)=>{sent.push({endpoint,body:JSON.parse(options.body),options});}};
  for(let index=0;index<paths.length;index++){document.currentScript.src=origin+paths[index];vm.runInNewContext(result.pages[index].script,context);}
  assert.equal(sent.length,1);assert.equal(sent[0].endpoint,origin+paths[0]);assert.equal(sent[0].body.page,'https://example.org/');assert.equal(sent[0].options.credentials,'omit');
});

test('生产包在严格依赖边界下渲染首页、目录和匿名工具页，无端口、无登录和真实数据库', { skip: needsBuild }, async () => {
  const result = await renderPages(['/', '/orders', '/points', '/addresses', '/product/1', '/checkout/test-order', '/account', '/account/profile', '/account/orders', '/account/activity', '/ai-leads', '/ai-operations', '/tools', '/tools/video-extractor.html', '/tools/stamp-maker.html']);
  assert.deepEqual(result.errors, []);
  for (const page of result.pages) {
    assert.equal(page.status, 200, JSON.stringify({ page, errors: result.errors }));
    assert.equal(page.failed, false); assert.equal(page.hasBrand, true);
    assert.equal(page.siteTrackerCount,1,page.path);assert.equal(page.siteTrackerInHead,true,page.path);assert.equal(page.siteTrackerSkipsAdmin,true,page.path);
  }
  assert.equal(result.pages.find(page => page.path.includes('video-extractor')).hasVideoForm, true);
  assert.equal(result.pages.find(page => page.path.includes('stamp-maker')).hasStampPreview, true);
  assert.ok(result.queries > 0);
});

test('严格解析拦截缺失 ipaddr.js，真实生产渲染重现页面 500，不被本机提升依赖掩盖', { skip: needsBuild }, async () => {
  const result = await renderPages(['/'], 'ipaddr.js');
  assert.equal(result.pages[0].status, 500); assert.equal(result.pages[0].failed, true);
  assert.ok(result.errors.some(error => error.includes('ipaddr.js')), JSON.stringify(result));
});

test('生产云视频下载路由可在严格依赖下加载官方 OSS SDK，匿名请求返回 401', { skip: needsBuild }, async () => {
  const result = await renderPages(['/api/tools/video-extractor/download?id=11111111-1111-4111-8111-111111111111']);
  assert.equal(result.pages[0].status, 401); assert.equal(result.pages[0].failed, false); assert.deepEqual(result.errors, []);
});

test('生产个人中心 API 匿名不读取业务数据，记录与头像必须登录', { skip: needsBuild }, async () => {
  const result = await renderPages(['/api/account', '/api/account/records?kind=orders&userId=2', '/api/account/avatar?userId=2']);
  assert.deepEqual(result.pages.map(page => page.status), [200, 401, 401]);
  assert.deepEqual(result.errors, []); assert.equal(result.queries, 0);
});

test('同一生产处理器按语言 Cookie 渲染英文前台，非法偏好回退中文，管理端保持中文', { skip: needsBuild }, async () => {
  const result = await renderPages([
    { path: '/', locale: 'en' }, { path: '/points', locale: 'en' }, { path: '/tools/stamp-maker.html', locale: 'en' }, { path: '/tools/video-extractor.html', locale: 'en' },
    { path: '/admin', locale: 'en' }, { path: '/', locale: 'zh-CN' }, { path: '/', locale: 'invalid' },
  ]);
  assert.deepEqual(result.errors, []);
  for (const page of result.pages) { assert.equal(page.status, 200, JSON.stringify(page));assert.equal(page.siteTrackerCount,1);assert.equal(page.siteTrackerSkipsAdmin,true); }
  assert.equal(result.pages[0].language, 'en'); assert.equal(result.pages[0].englishNav, true);
  assert.equal(result.pages[1].englishPoints, true); assert.equal(result.pages[2].englishStamp, true); assert.equal(result.pages[3].englishVideo, true);
  assert.equal(result.pages[4].chineseAdmin, true); assert.equal(result.pages[4].englishNav, false);
  for (const page of result.pages.slice(5)) { assert.equal(page.language, 'zh-CN'); assert.equal(page.englishNav, false); }
});

test('综合看板生产页面可中英文匿名渲染，个人分析接口不接受匿名写入，无端口和真实数据库', { skip: needsBuild }, async () => {
  const result = await renderPages([{ path: '/tools/webmaster-tools.html', locale: 'zh-CN' }, { path: '/tools/webmaster-tools.html', locale: 'en' }, '/api/tools/site-analysis?tool=50', { path: '/api/tools/site-analysis', method: 'POST' }]);
  assert.deepEqual(result.errors, []); assert.deepEqual(result.pages.map(p => p.status), [200,200,200,401]);
  assert.equal(result.pages[1].englishNav, true); assert.equal(result.pages[0].failed, false); assert.equal(result.pages[1].failed, false);
});

test('商城生产构建移除VPN套餐与收款接口，旧积分渠道不再受理', { skip:needsBuild }, async () => {
  const paths = ['/api/admin/vpn-plans','/api/admin/vpn-payments'].flatMap(path => [path,{ path,method:'POST' }]);
  paths.push('/api/admin/points?channel=vpn',{ path:'/api/admin/points?channel=vpn',method:'POST' });
  const result = await renderPages(paths);
  assert.deepEqual(result.pages.map(page => page.status), [404,404,404,404,400,400]);
  assert.deepEqual(result.errors, []);
});


test('图片工作区生产页面可中英文加载，匿名处理与成品下载返回401而不连接业务库', async () => {
  const result = await renderPages(['/tools/image-processor.html', {path:'/tools/image-processor.html',locale:'en'}, {path:'/api/tools/image-processor',method:'POST'}, '/api/tools/image-processor/11111111-1111-4111-8111-111111111111']);
  assert.deepEqual(result.pages.map(page=>page.status), [200,200,401,401]);
  assert.ok(result.pages[0].hasImageWorkspace);
  assert.ok(result.pages[1].englishImage);
  assert.deepEqual(result.errors, []);
});

test('文件签名生产页面及本地 PDF 资源可访问，匿名提交与成品下载被拒绝', { skip: needsBuild }, async () => {
  const require = createRequire(import.meta.url);
  const { version } = require('pdfjs-dist/package.json');
  const worker = readFileSync(require.resolve('pdfjs-dist/build/pdf.worker.min.mjs'));
  const result = await renderPages([
    '/tools/document-signature.html', { path: '/tools/document-signature.html', locale: 'en' },
    '/api/tools/document-signature',
    { path: '/api/tools/document-signature', method: 'POST' },
    '/api/tools/document-signature/11111111-1111-4111-8111-111111111111',
    '/api/tools/document-signature/assets/cmaps/Adobe-GB1-UCS2.bcmap',
    '/api/tools/document-signature/assets/wasm/quickjs-eval.js',
    '/api/tools/document-signature/assets/build/pdf.worker.min.mjs?v=' + version,
    '/api/tools/document-signature/assets/build/pdf.mjs',
    '/api/tools/document-signature/11111111-1111-4111-8111-111111111111?kind=stamp',
    '/api/tools/document-signature/11111111-1111-4111-8111-111111111111?kind=handprint',
  ]);
  assert.deepEqual(result.pages.map(page => page.status), [200, 200, 200, 401, 401, 200, 404, 200, 404, 401, 401]);
  assert.deepEqual(result.pages[0].menu, [['true', '制作签名'], ['false', '签署文件'], ['false', '印章制作'], ['false', '手印制作']]);
  assert.deepEqual(result.pages[1].menu, [['true', 'Create signature'], ['false', 'Sign document'], ['false', 'Stamp maker'], ['false', 'Create handprint']]);
  for (const page of result.pages.slice(0, 2)) {
    assert.ok(page.sidebarBeforeMain);
    assert.ok(page.hasCanvas);
    assert.ok(page.stampInactive);
  }
  assert.ok(result.pages[2].wordReady);
  assert.equal(result.pages[7].type, 'text/javascript');
  assert.equal(result.pages[7].hash, createHash('sha256').update(worker).digest('hex'));
  assert.deepEqual(result.errors, []);
});

test('手印独立页面中英文可直接打开，默认进入制作模块并复用共享工作区', { skip: needsBuild }, async () => {
  const result = await renderPages(['/tools/handprint-maker.html', { path: '/tools/handprint-maker.html', locale: 'en' }]);
  assert.deepEqual(result.pages.map(page => page.status), [200, 200]);
  assert.deepEqual(result.pages[0].menu, [['false', '制作签名'], ['false', '签署文件'], ['false', '印章制作'], ['true', '手印制作']]);
  assert.deepEqual(result.pages[1].menu, [['false', 'Create signature'], ['false', 'Sign document'], ['false', 'Stamp maker'], ['true', 'Create handprint']]);
  assert.deepEqual(result.errors, []);
});

test('印章中英文独立入口复用侧边菜单，默认选中印章工作区且保留SEO结构化数据', { skip: needsBuild }, async () => {
  const result = await renderPages(['/tools/stamp-maker.html', { path: '/tools/stamp-maker.html', locale: 'en' }]);
  assert.deepEqual(result.pages.map(page => page.status), [200, 200]);
  assert.deepEqual(result.pages[0].menu, [['false', '制作签名'], ['false', '签署文件'], ['true', '印章制作'], ['false', '手印制作']]);
  assert.deepEqual(result.pages[1].menu, [['false', 'Create signature'], ['false', 'Sign document'], ['true', 'Stamp maker'], ['false', 'Create handprint']]);
  for (const page of result.pages) { assert.equal(page.stampActive, true); assert.equal(page.structuredData, true); assert.equal(page.embeddedStamp, true); }
  assert.deepEqual(result.errors, []);
});

test('生产工具管理与统计拒绝匿名访问，点击接口拒绝损坏请求，不连接业务库', { skip: needsBuild }, async () => {
  const result = await renderPages(['/api/admin/tool-entries', '/api/admin/tool-statistics', { path: '/api/tools/activity', method: 'POST' }]);
  assert.deepEqual(result.pages.map(page => page.status), [403, 403, 400]);
  assert.equal(result.queries, 0); assert.deepEqual(result.errors, []);
});

test('制作记录删除生产接口拒绝匿名，工具使用和积分流水没有删除方法', { skip: needsBuild }, async () => {
  const id = 'abcdef12-1111-4111-8111-111111111111';
  const result = await renderPages([
    ...['signed-document', 'stamp', 'image', 'video'].map(kind => ({ path: `/api/tools/results/${kind}/${id}`, method: 'DELETE' })),
    ...['/api/account/records?kind=activity', '/api/points', '/api/tools/usage', '/api/tools/activity'].map(path => ({ path, method: 'DELETE' })),
  ]);
  assert.deepEqual(result.pages.map(page => page.status), [401, 401, 401, 401, 405, 405, 405, 405]);
  assert.deepEqual(result.errors, []); assert.equal(result.queries, 0);
});


test('发布包全站跟随版本选择，预览深页与两版工具目录互相隔离', { skip: needsBuild }, async () => {
  const paths = ['/tools', '/account', '/points', '/ai-leads/workspace', '/tools/document-signature.html', '/tools/image-processor.html', '/admin'];
  for (const style of ['classic','tech']) {
    const config = { mode:'grouped',sectionOrder:['tools'],itemOrder:[],style };
    const result = await renderPages(paths, '', config);
    assert.deepEqual(result.errors, []); assert.ok(result.pages.every(page => page.status === 200));
    for (const page of result.pages) assert.equal(page.siteStyle, style, page.path);
    assert.equal(result.pages[0].directoryBreadcrumb, style === 'tech');
    assert.ok(result.pages[0].toolLogos.some(src => style === 'tech' ? src.includes('/media/tool-logos/tech/') : src.includes('/tool-icons/')));
  }
  const preview = await renderPages(['/tools?homeVersion=tech', '/tools/document-signature.html?homeVersion=tech', '/home/tech', '/admin?homeVersion=tech'], '', { mode:'grouped',sectionOrder:['tools'],itemOrder:[],style:'classic' });
  assert.deepEqual(preview.errors, []);
  for (const page of preview.pages.slice(0,3)) assert.equal(page.siteStyle,'tech',page.path);
  assert.equal(preview.pages[3].siteStyle,'classic');
});
