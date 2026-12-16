import * as logoHelpers from '../lib/tool-logos.ts';
import { i18nMock } from './helpers/i18n.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import * as nodePath from 'node:path';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import ts from 'typescript';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import * as helpers from '../lib/homepage-display.ts';
import * as accountHelpers from '../lib/account.ts';
import * as toolHelpers from '../lib/tool-services.ts';
import * as categoryHelpers from '../lib/categories.ts';
import * as catalogHelpers from '../lib/catalog.ts';
import * as technicalHelpers from '../lib/technical-services.ts';
import * as technicalImages from '../lib/technical-images.ts';
import * as pageSeo from '../lib/page-seo.ts';
import * as contentHelpers from '../lib/homepage-content.ts';
import * as homepageSeo from '../lib/homepage-seo.ts';
import * as footerHelpers from '../lib/site-footer.ts';

const require = createRequire(import.meta.url);
function load(file, mocks = {}, globals = {}) {
  const code = ts.transpileModule(readFileSync(new URL(file, import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText;
  const exports = {};
  vm.runInNewContext(code, {
    exports, Response, URL, URLSearchParams, AbortController, Event, structuredClone, setTimeout, clearTimeout, console: { error() {} }, ...globals,
    require(name) {
      if (name in mocks) return mocks[name]; if (name === '../lib/tool-logos') return logoHelpers; if (name === './site-style-context') return { useSiteStyle: () => ({ style: 'classic' }) };
      if (name === '../lib/homepage-content' || name === '@/lib/homepage-content') return contentHelpers;
      if (name === '../lib/homepage-seo') return homepageSeo;
      if (name === '../lib/site-footer') return footerHelpers;
      if (name === '../lib/site-support') return load('../lib/site-support.ts', {}, globals);
      if (name === './admin-homepage-content') return contentEditor; if (i18nMock(name)) return i18nMock(name); if (name === '../lib/account') return accountHelpers; if (name === '../lib/account-client') return { notifyAccountChanged() {} }; if (name === './account-menu') return { AccountMenu: () => null }; if (name === '../../../components/storefront-header') return { StorefrontHeader: () => null };
      if (['react', 'react/jsx-runtime'].includes(name)) return require(name);
      throw new Error(`Unexpected module: ${name}`);
    },
  });
  return exports;
}

const contentEditor = load('../components/admin-homepage-content.tsx');
const Link = ({ href, children, ...props }) => React.createElement('a', { href, ...props }, children);
const Image = ({ src, alt }) => React.createElement('img', { src, alt });
const storefrontHeader = load('../components/storefront-header.tsx', { 'next/link': Link, 'next/image': Image });
const pagination = load('../components/catalog-pagination.tsx', { 'next/link': Link });
const directoryMocks = { '../lib/tool-services': toolHelpers, '../lib/homepage-display': helpers, './catalog-pagination': pagination, 'next/link': Link, 'next/image': Image };
const directory = load('../components/tool-directory.tsx', directoryMocks);
const productCard = load('../components/store-product-card.tsx', { 'next/link': Link, 'next/image': Image, '../lib/catalog': catalogHelpers });
const markup = element => renderToStaticMarkup(element);
const footerMarkup = (branding, locale = 'zh-CN', pathname = '/', contact) => {
  const footer = load('../components/site-footer.tsx', { 'next/navigation': { usePathname: () => pathname }, './language-provider': { useI18n: () => ({ locale }) } });
  return markup(React.createElement(footer.SiteFooter, { branding, contact }));
};
const tools = Array.from({ length: 25 }, (_, index) => ({ id: index + 101, name: `工具${index + 1}`, slug: `tool-${index + 1}`, description: '工具介绍', logo: '', chargeType: 'free', entryConfigured: false, price: 0 }));
const products = Array.from({ length: 30 }, (_, index) => ({ id: index + 1, name: `商品${index + 1}`, category: index < 15 ? '会员' : '短信', subcategory: '', desc: '介绍', price: 10, oldPrice: 20, tone: 'blue', initial: 'AI', attributesJson: '[]', billingCycle: 'once' }));
const renderProduct = product => React.createElement('article', { key: product.id, 'data-product': product.id }, product.name);

test('全站公共页尾统一中英文导航、可点击介绍、联系方式与真实ICP备案，管理端不渲染', () => {
  for (const locale of ['zh-CN', 'en']) {
    const first = footerMarkup(undefined, locale);
    for (const pathname of ['/', '/tools', '/ai-leads', '/ai-leads/workspace', '/account', '/tools/stamp-maker.html', '/consultations']) assert.equal(footerMarkup(undefined, locale, pathname), first);
    assert.match(first, /class="site-footer-tagline" href="\/ai-leads"/);
    assert.ok(first.includes(locale === 'en' ? 'AI-automated trade' : 'AI自动化无人贸易'));
    assert.ok(first.includes('href="tel:15921780027"')); assert.ok(first.includes('href="mailto:sendkey@163.com"'));
    assert.match(first, /href="https:\/\/beian\.miit\.gov\.cn\/" target="_blank" rel="noopener noreferrer"/);
    assert.ok(first.includes('沪ICP备16000333号-3')); assert.ok(first.includes('/media/ai-workspace/icons/document.png'));
    const nav = /<nav[^>]*>([\s\S]*?)<\/nav>/.exec(first)[1];
    assert.ok(nav.indexOf('href="/"') < nav.indexOf('href="/ai-leads"'));
    assert.ok(first.indexOf('class="site-footer-brand"') < first.indexOf('<address'));
    assert.ok(first.indexOf('<address') < first.indexOf('<nav'));
    assert.ok(!first.includes('site-footer-bottom'));
  }
  for (const pathname of ['/admin', '/admin/login', '/admin/homepage-display']) assert.equal(footerMarkup(undefined, 'zh-CN', pathname), '');
  const withoutFiling = footerMarkup(undefined, 'en', '/', { ...footerHelpers.defaultSiteFooterSettings(), icpNumber: '' });
  assert.ok(!withoutFiling.includes('beian.miit.gov.cn')); assert.ok(withoutFiling.includes('sendkey@163.com'));
});

test('公共布局仅挂载一个页尾，原有页面移除旧页尾且嵌入工具卡片操作不受影响', () => {
  const root = readFileSync(new URL('../app/layout.tsx', import.meta.url), 'utf8');
  assert.equal((root.match(/<SiteFooter\b/g) || []).length, 1);
  for (const [file, oldClass] of [['components/home-portal.tsx', 'hp-footer'], ['components/storefront-page.tsx', 'store-footer'], ['components/ai-leads-landing.tsx', 'al-launch-footer'], ['components/disk-cleaner-landing.tsx', 'cleaner-footer'], ['app/tools/page.tsx', 'tools-portal-footer']]) {
    assert.ok(!readFileSync(new URL('../' + file, import.meta.url), 'utf8').includes('<footer className="' + oldClass));
  }
});

test('联系方式与备案配置可持久保存，旧配置使用默认值，拒绝非法邮件及注入字符', async () => {
  const footer = { phone: '+86 15921780027', email: 'office@example.com', icpNumber: '沪ICP备16000333号-3' };
  const config = { ...helpers.defaultHomepageDisplay(), footer }, setup = admin();
  assert.equal((await setup.save(config)).status, 200); assert.deepEqual(JSON.parse(setup.writes[0].values[0]).footer, footer);
  assert.deepEqual(footerHelpers.siteFooterSettings(), footerHelpers.defaultSiteFooterSettings());
  for (const patch of [{ phone: 'javascript:alert(1)' }, { email: 'x@example.com?body=other' }, { email: 'x\n@example.com' }, { icpNumber: '<script>' }]) {
    assert.equal(helpers.validateHomepageDisplay({ ...config, footer: { ...footer, ...patch } }), false);
  }
});

test('后台页尾字段可编辑与保存，输入暂时为空不重置其他字段', async () => {
  let saved = helpers.defaultHomepageDisplay();
  const host = hookHost('../components/admin-homepage-display.tsx', 'HomepageDisplayManagement', { '../lib/homepage-display': helpers, '../lib/page-seo': pageSeo, './catalog-pagination': pagination }, {
    window: { setTimeout(fn) { queueMicrotask(fn); return 1; }, clearTimeout() {} },
    async fetch(_, options) { if (options?.method === 'POST') { saved = JSON.parse(options.body); return Response.json({ ok: true }); } return Response.json({ config: saved, items: [] }); },
  });
  host.render(); host.mountEffects(); await new Promise(resolve => setImmediate(resolve)); let tree = host.render();
  elements(tree).find(e => e.type === 'input' && e.props.maxLength === 30).props.onChange({ target: { value: '' } });
  tree = host.render(); assert.equal(elements(tree).find(e => e.type === 'input' && e.props.maxLength === 30).props.value, '');
  elements(tree).find(e => e.type === 'input' && e.props.type === 'email').props.onChange({ target: { value: 'contact@example.com' } });
  tree = host.render(); elements(tree).find(e => e.type === 'input' && e.props.maxLength === 30).props.onChange({ target: { value: '15921780027' } });
  tree = host.render(); elements(tree).find(e => e.type === 'button' && textOf(e) === '保存首页设置').props.onClick();
  await new Promise(resolve => setImmediate(resolve)); assert.equal(saved.footer.email, 'contact@example.com'); assert.equal(saved.footer.icpNumber, '沪ICP备16000333号-3');
});

test('首页配置拒绝错误模式、重复条目、非法 ID 和异常模块键，旧配置安全回退', () => {
  const valid = { mode: 'flat', sectionOrder: ['products', 'tools', 'category:会员'], itemOrder: [12, 1] };
  assert.equal(helpers.validateHomepageDisplay(valid), true);
  assert.deepEqual(helpers.readHomepageDisplay(JSON.stringify(valid)), valid);
  for (const value of [null, {}, { ...valid, mode: 'bad' }, { ...valid, sectionOrder: ['tools', 'tools'] }, { ...valid, sectionOrder: ['category:'] }, { ...valid, sectionOrder: ['admin'] }, { ...valid, itemOrder: [1, 1] }, { ...valid, itemOrder: [0] }, { ...valid, itemOrder: ['1'] }, { ...valid, itemOrder: [1.5] }, { ...valid, itemOrder: [Number.MAX_SAFE_INTEGER + 1] }, { ...valid, itemOrder: Array.from({ length: 10001 }, (_, i) => i + 1) }]) {
    assert.equal(helpers.validateHomepageDisplay(value), false);
    assert.deepEqual(helpers.readHomepageDisplay(value), helpers.defaultHomepageDisplay());
  }
  assert.deepEqual(helpers.readHomepageDisplay('broken JSON'), helpers.defaultHomepageDisplay());
});

test('首页双版本兼容旧配置，登录、购买和频道入口保留原有页面', () => {
  const config = helpers.defaultHomepageDisplay();
  assert.equal(helpers.homepageStyleFor(config), 'tech');
  assert.equal(helpers.homepageStyleFor({ ...config, style: 'classic' }), 'classic');
  assert.equal(helpers.homepageStyleFor(config, { homeVersion: 'classic' }), 'classic');
  assert.equal(helpers.homepageStyleFor({ ...config, style: 'classic' }, { homeVersion: 'tech' }), 'tech');
  for (const params of [{ returnTo: '/account' }, { product: '12' }, { channel: 'mall' }, { channel: 'technical' }]) {
    assert.equal(helpers.homepageStyleFor(config, { ...params, homeVersion: 'tech' }), 'classic');
  }
  assert.equal(helpers.validateHomepageDisplay({ mode: 'grouped', sectionOrder: ['tools'], itemOrder: [] }), true);
});

test('后台持久保存版本及双语SEO，拒绝非法分享地址和过量内容', async () => {
  const config = { ...helpers.defaultHomepageDisplay(), style: 'classic', seo: {
    zh: { title: '企业智能服务｜宇星脉通', description: '连接客户与数字服务', keywords: ['数字服务', '智能建站'] },
    en: { title: 'Enterprise AI | Yuxing Maitong', description: 'Intelligent services', keywords: ['business AI'] }, image: '/share/home.png',
  } };
  assert.equal(helpers.validateHomepageDisplay(config), true);
  for (const bad of ['javascript:alert(1)', '//other.example/x.png', 'http://example.org/x.png', 'https://user:password@example.org/x.png', '/bad\\image.png']) assert.equal(helpers.validHomepageShareImage(bad), false);
  assert.equal(helpers.validHomepageShareImage('https://example.org/share.png'), true);
  for (const bad of [{ ...config, style: 'unknown' }, { ...config, seo: { ...config.seo, image: 'data:image/png;base64,AA' } }, { ...config, seo: { ...config.seo, zh: { ...config.seo.zh, title: 'x'.repeat(181) } } }, { ...config, seo: { ...config.seo, en: { ...config.seo.en, keywords: Array(41).fill('AI') } } }]) assert.equal(helpers.validateHomepageDisplay(bad), false);
  const setup = admin({ config });
  assert.equal((await setup.save(config)).status, 200);
  const saved = JSON.parse(setup.writes[0].values[0]);
  assert.deepEqual(saved, config);
  assert.deepEqual((await (await admin({ config: saved }).route.GET(new Request('http://localhost'))).json()).config, config);
});

test('商品和模块排序保存相对顺序，新建条目稳定追加，不更改输入数据', () => {
  const source = [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }];
  assert.deepEqual(helpers.orderItems(source, [3, 99, 1]).map(item => item.id), [3, 1, 2, 4]);
  assert.deepEqual(source.map(item => item.id), [1, 2, 3, 4]);
  const sections = helpers.homepageSections(['会员', '短信', '会员'], 'grouped');
  assert.deepEqual(helpers.orderSections(sections, ['category:短信', 'tools']).map(item => item.key), ['category:短信', 'tools', 'category:会员']);
  assert.deepEqual(helpers.homepageSections(['会员', '短信'], 'flat').map(item => item.key), ['tools', 'products']);
});

for (const size of [8, 12]) test(`每页 ${size} 个：全量翻页无遗漏或重复，越界、非数字及空列表安全处理`, () => {
  const source = Array.from({ length: 31 }, (_, i) => i + 1);
  const pages = Math.ceil(source.length / size);
  assert.deepEqual(Array.from({ length: pages }, (_, i) => helpers.paginate(source, i + 1, size).items).flat(), source);
  for (const invalid of [-1, 0, NaN, Infinity]) assert.equal(helpers.paginate(source, invalid, size).page, 1);
  assert.equal(helpers.paginate(source, 999, size).page, pages);
  assert.equal(helpers.paginate(source, 2.9, size).page, 2);
  assert.deepEqual(helpers.paginate([], 999, size), { page: 1, totalPages: 1, items: [] });
  assert.equal(helpers.paginate(source.slice(0, 2), 4, size).page, 1);
});

function admin({ denied = false, forbidden = false, config = helpers.defaultHomepageDisplay(), missing = false } = {}) {
  const writes = [], reads = [];
  const records = [...products, ...tools].map(item => ({ ...item, product_type: item.slug ? 'tool' : 'digital', status: 'active' }));
  const route = load('../app/api/admin/homepage-display/route.ts', {
    '@/db/mysql-runtime': { env: { DB: { prepare(sql) { reads.push(sql); let values = []; return {
      bind(...args) { values = args; return this; },
      async first() { if (missing) throw { code: 'ER_NO_SUCH_TABLE' }; return { config_json: JSON.stringify(config) }; },
      async all() { return { results: records }; },
      async run() { assert.equal((sql.match(/\?/g) || []).length, values.length); writes.push({ sql, values }); },
    }; } } } },
    '@/lib/admin-auth': { getAdminContext: async () => denied ? null : {}, hasAdminPermission: (_, code) => code === 'homepage-display' && !forbidden, adminDenied: () => Response.json({}, { status: 403 }) },
    '@/lib/homepage-display': helpers,
  });
  return { route, writes, reads, save: config => route.POST(new Request('http://localhost/api/admin/homepage-display', { method: 'POST', body: JSON.stringify(config) })) };
}

test('管理端 GET/POST 均限制首页展示权限，未授权不读写配置表', async () => {
  for (const options of [{ denied: true }, { forbidden: true }]) {
    const setup = admin(options);
    assert.equal((await setup.route.GET(new Request('http://localhost'))).status, 403);
    assert.equal((await setup.save(helpers.defaultHomepageDisplay())).status, 403);
    assert.equal(setup.reads.length, 0);
    assert.equal(setup.writes.length, 0);
  }
});

test('管理端保存模块和条目顺序，GET 过滤已删除 ID，单独保存不改动商品业务表', async () => {
  const config = { mode: 'flat', sectionOrder: ['products', 'tools'], itemOrder: [104, 1, 3] };
  const setup = admin({ config: { ...config, itemOrder: [999, ...config.itemOrder] } });
  const response = await setup.route.GET(new Request('http://localhost'));
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.deepEqual((await response.json()).config, config);
  assert.equal((await setup.save(config)).status, 200);
  assert.equal(setup.writes.length, 1);
  assert.match(setup.writes[0].sql, /^INSERT INTO homepage_display_settings/);
  assert.deepEqual(JSON.parse(setup.writes[0].values[0]), config);
});

test('错误配置、已删除条目和损坏 JSON 拒绝写入；未迁移时返回明确说明', async () => {
  const setup = admin();
  for (const config of [{ ...helpers.defaultHomepageDisplay(), itemOrder: [999] }, { mode: 'bad' }]) assert.equal((await setup.save(config)).status, 400);
  assert.equal((await setup.route.POST(new Request('http://localhost', { method: 'POST', body: '{' }))).status, 400);
  assert.equal(setup.writes.length, 0);
  const missing = await admin({ missing: true }).route.GET(new Request('http://localhost'));
  assert.equal(missing.status, 503);
  assert.match((await missing.json()).message, /05_homepage_display/);
});

test('配置尚未迁移或损坏时，前台保持默认工具在前的分区展示', async () => {
  for (const row of [null, { config_json: 'broken' }, 'missing']) {
    const data = load('../lib/homepage-display-data.ts', {
      '@/db/mysql-runtime': { env: { DB: { prepare: () => ({ async first() { if (row === 'missing') throw { code: 'ER_NO_SUCH_TABLE' }; return row; } }) } } },
      './homepage-display': helpers,
    });
    assert.deepEqual(await data.getHomepageDisplay(), helpers.defaultHomepageDisplay());
  }
});

test('公开配置接口禁用缓存并返回已保存的排序', async () => {
  const config = { mode: 'flat', sectionOrder: ['products', 'tools'], itemOrder: [2, 1] };
  const route = load('../app/api/homepage-display/route.ts', { '@/lib/homepage-display-data': { getHomepageDisplay: async () => config } });
  const response = await route.GET();
  assert.deepEqual(await response.json(), config);
  assert.equal(response.headers.get('cache-control'), 'no-store');
});

test('首页工具最多 8 个，独立页每页 12 个，末页及空列表显示正确', () => {
  const home = markup(React.createElement(directory.ToolDirectory, { tools }));
  assert.equal((home.match(/class="tool-entry-card"/g) || []).length, 8);
  assert.ok(home.includes('href="/tools"'));
  for (const [page, count] of [[1, 12], [2, 12], [3, 1], [999, 1]]) {
    const html = markup(React.createElement(directory.ToolDirectory, { tools, pageSize: 12, page, moreHref: null }));
    assert.equal((html.match(/class="tool-entry-card"/g) || []).length, count);
    assert.ok(!html.includes('更多工具'));
    if (page === 2) { assert.ok(html.includes('/tools/tool-13.html')); assert.ok(html.includes('href="/tools?page=3"')); assert.ok(!html.includes('/tools/tool-1.html')); }
  }
  const empty = markup(React.createElement(directory.ToolDirectory, { tools: [] }));
  assert.ok(empty.includes('暂无已启用')); assert.ok(!empty.includes('catalog-pagination'));
});

test('按类型展示每区 12 件商品，工具 8 个，自定义模块顺序且更多链接可进入分类', () => {
  const component = load('../components/homepage-catalog.tsx', { 'next/link': Link, '../lib/homepage-display': helpers, './tool-directory': directory, './catalog-pagination': pagination });
  const html = markup(React.createElement(component.HomepageCatalog, { products, tools, settings: { mode: 'grouped', sectionOrder: ['category:短信', 'tools', 'category:会员'], itemOrder: [30, 105, 1] }, query: '商品', loading: false, error: '', renderProduct }));
  assert.equal((html.match(/data-product=/g) || []).length, 24);
  assert.equal((html.match(/class="tool-entry-card"/g) || []).length, 8);
  assert.ok(html.indexOf('data-product="30"') < html.indexOf('tool-entry-grid'));
  assert.ok(html.indexOf('tool-entry-grid') < html.indexOf('data-product="1"'));
  assert.ok(html.includes(`/products?category=${encodeURIComponent('短信')}&amp;q=${encodeURIComponent('商品')}`));
  assert.ok(html.includes('会员分页')); assert.ok(html.includes('短信分页'));
});

test('直接展示共用 12 件商品一页，工具仍独立分页；没有商品时不显示空商品模块', () => {
  const component = load('../components/homepage-catalog.tsx', { 'next/link': Link, '../lib/homepage-display': helpers, './tool-directory': directory, './catalog-pagination': pagination });
  const props = { products, tools, settings: { mode: 'flat', sectionOrder: ['products', 'tools'], itemOrder: [30, 1] }, query: '', loading: false, error: '', renderProduct };
  const html = markup(React.createElement(component.HomepageCatalog, props));
  assert.equal((html.match(/data-product=/g) || []).length, 12);
  assert.ok(html.indexOf('data-product="30"') < html.indexOf('tool-entry-grid'));
  assert.equal((html.match(/class="product-category-section"/g) || []).length, 1);
  const empty = markup(React.createElement(component.HomepageCatalog, { ...props, products: [] }));
  assert.ok(!empty.includes('product-category-section'));
  assert.equal((empty.match(/class="tool-entry-card"/g) || []).length, 8);
});

test('链接分页保留筛选条件，边界按钮不可点击，单页不显示无效翻页', () => {
  const html = markup(React.createElement(pagination.CatalogPagination, { page: 2, totalPages: 3, href: '/products?category=VIP&q=AI' }));
  assert.ok(html.includes('/products?category=VIP&amp;q=AI&amp;page=1'));
  assert.ok(html.includes('/products?category=VIP&amp;q=AI&amp;page=3'));
  const first = markup(React.createElement(pagination.CatalogPagination, { page: 1, totalPages: 2, href: '/tools' }));
  assert.ok(first.includes('aria-disabled="true"')); assert.ok(!first.includes('page=0'));
  assert.equal(markup(React.createElement(pagination.CatalogPagination, { page: 1, totalPages: 1 })), '');
});

test('商品独立目录按后台顺序分页，二三级分类与搜索条件跨页保留', async () => {
  const categories = [{ name: '账号服务', children: [{ name: '会员', children: [{ name: '充值', children: [] }] }] }];
  const fixtures = Array.from({ length: 26 }, (_, i) => ({ ...products[0], id: i + 1, name: `AI商品${i + 1}`, subcategory: '充值' }));
  const page = load('../app/products/page.tsx', {
    '@/components/storefront-header': storefrontHeader,
    'next/link': Link, '@/lib/product-data': { getPublishedProducts: async () => [...fixtures, { ...products[15], id: 99 }], getPublishedCategories: async () => categories },
    '@/lib/homepage-display-data': { getHomepageDisplay: async () => ({ ...helpers.defaultHomepageDisplay(), itemOrder: [26, 1] }) },
    '@/lib/homepage-display': helpers, '@/lib/categories': categoryHelpers,
    '@/components/store-product-card': productCard, '@/components/catalog-pagination': pagination,
  });
  const params = { category: '账号服务', secondary: '会员', third: '充值', q: 'AI', page: '2' };
  const html = markup(await page.default({ searchParams: Promise.resolve(params) }));
  assert.equal((html.match(/class="product-card refined-card"/g) || []).length, 12);
  assert.ok(html.includes('AI商品12')); assert.ok(!html.includes('AI商品26')); assert.ok(!html.includes('href="/product/99"'));
  for (const name of ['category', 'secondary', 'third']) assert.ok(html.includes(`name="${name}"`));
  assert.ok(html.includes(`third=${encodeURIComponent('充值')}&amp;q=AI&amp;page=3`));
  const last = markup(await page.default({ searchParams: Promise.resolve({ ...params, page: '999' }) }));
  assert.equal((last.match(/class="product-card refined-card"/g) || []).length, 2);
});

test('独立工具目录分页使用保存的工具顺序并生成下一页链接', async () => {
  const page = load('../app/tools/page.tsx', {
    '@/components/storefront-header': storefrontHeader,
    'next/link': Link, '@/components/tool-directory': directory, '@/lib/tool-services': toolHelpers, '@/lib/tool-service-data': { getPublishedTools: async () => tools },
    '@/lib/homepage-display': helpers, '@/lib/homepage-display-data': { getHomepageDisplay: async () => ({ ...helpers.defaultHomepageDisplay(), itemOrder: [125, 101] }) },
  });
  const html = markup(await page.default({ searchParams: Promise.resolve({ page: '1' }) }));
  assert.ok(html.indexOf('/tools/tool-25.html') < html.indexOf('/tools/tool-1.html'));
  assert.equal((html.match(/class="tool-entry-card"/g) || []).length, 12);
  assert.ok(html.includes('/tools?page=2'));
});

test('商品目录只读取上架普通商品；分类树包含仅一级或二级分类的节点', async () => {
  const reads = [];
  const data = load('../lib/product-data.ts', {
    '@/db/mysql-runtime': { env: { DB: { prepare(sql) { reads.push(sql); return { async all() { return { results: sql.includes('FROM products') ? products : [{ id: 1, parent_id: null, name: '一级' }, { id: 2, parent_id: 1, name: '二级' }, { id: 3, parent_id: null, name: '仅一级' }] }; } }; } } } },
  });
  assert.equal((await data.getPublishedProducts()).length, 30);
  assert.match(reads[0], /status='active' AND COALESCE\(product_type,'digital'\) NOT IN \('tool','points'\)/);
  assert.match(reads[0], /ORDER BY sort_order,id/);
  assert.deepEqual(JSON.parse(JSON.stringify(await data.getPublishedCategories())), [{ name: '一级', children: [{ name: '二级', children: [] }] }, { name: '仅一级', children: [] }]);
});

test('商品接口不依赖验证码建表权限，旧展示字段缺失仍返回商品且不泄露内部字段',async()=>{
  const reads=[];
  const rows=[{id:1,name:'旧商品',category:'账号服务',price:'20.50',product_type:null,status:'active',cost_price:'1.00',tool_url:'https://private.example',tool_plans_json:'secret'}];
  const runtime={env:{DB:{prepare(sql){reads.push(sql);return{async all(){return{results:rows};}};}}}};
  const data=load('../lib/product-data.ts',{'@/db/mysql-runtime':runtime});
  const route=load('../app/api/products/route.ts',{'@/db/mysql-runtime':runtime,'@/lib/product-data':data,'@/lib/tool-services':toolHelpers});
  const response=await route.GET(new Request('http://localhost/api/products'));const result=await response.json();
  assert.equal(response.status,200);assert.equal(result.length,1);assert.equal(result[0].price,20.5);assert.equal(result[0].productType,'digital');assert.equal(result[0].attributesJson,'[]');assert.equal(result[0].detailImage,'');
  for(const key of ['cost_price','tool_url','tool_plans_json'])assert.equal(key in result[0],false);
  assert.ok(reads.every(sql=>sql.startsWith('SELECT')));assert.ok(reads.every(sql=>!sql.includes('attributes_json')&&!sql.includes('verification')));assert.match(reads[0],/COALESCE\(product_type,'digital'\)/);
});
test('商品数据库失败返回明确非成功状态与 JSON，不能被当成空商品列表',async()=>{
  const runtime={env:{}};
  const route=load('../app/api/products/route.ts',{'@/db/mysql-runtime':runtime,'@/lib/product-data':{getPublishedProducts:async()=>{throw Object.assign(Error('private SQL'),{code:'ER_BAD_FIELD_ERROR'});}},'@/lib/tool-services':toolHelpers});
  const response=await route.GET(new Request('http://localhost/api/products'));const body=await response.json();assert.equal(response.status,503);assert.equal(body.code,'ER_BAD_FIELD_ERROR');assert.match(body.message,/商品列表暂不可用/);assert.ok(!JSON.stringify(body).includes('private SQL'));
});
test('只保存工具模块顺序时仍追加所有普通商品分类，维持各区分页和更多入口',()=>{
  const component=load('../components/homepage-catalog.tsx',{'next/link':Link,'../lib/homepage-display':helpers,'./tool-directory':directory,'./catalog-pagination':pagination});
  const html=markup(React.createElement(component.HomepageCatalog,{products,tools,settings:{mode:'grouped',sectionOrder:['tools'],itemOrder:[]},query:'',renderProduct}));
  assert.equal((html.match(/data-product=/g)||[]).length,24);assert.equal((html.match(/class="tool-entry-card"/g)||[]).length, 8);assert.ok(html.includes('会员'));assert.ok(html.includes('短信'));assert.equal((html.match(/更多商品 →/g)||[]).length,2);assert.ok(html.indexOf('工具服务')<html.indexOf('共 15 件商品'));
});
test('导航身份接口只使用签名会话，支持数字和字符串管理员权限，停用账号不显示管理入口',async()=>{
  for(const setup of [{phone:null},{permission:'10001'},{permission:10002},{permission:'10002'},{permission:'10003'},{permission:'10002',status:'disabled'}]){
    let reads=0;
    const route=load('../app/api/auth/session/route.ts',{'@/db/setup':{getVerifiedSessionPhone:()=>setup.phone===null?null:'13800000000'},'@/db/mysql-runtime':{env:{DB:{prepare(sql){reads++;assert.match(sql,/^SELECT/);return{bind(){return this;},async first(){return{phone:'13800000000',status:setup.status||'active',permission_type:setup.permission};}};}}}}});
    const response=await route.GET(new Request('http://localhost/api/auth/session'));const body=await response.json();assert.equal(body.isAdmin,setup.status!=='disabled'&&String(setup.permission)==='10002');assert.equal(body.isTechnician,String(setup.permission)==='10003');if(setup.phone===null)assert.equal(reads,0);assert.equal(response.headers.get('cache-control'),'private, no-store');
  }
});

// 模拟组件状态更新，直接执行事件回调；不启动浏览器或应用服务。
function hookHost(file, name, mocks, globals = {}) {
  const states = [], effects = [], dependencies = [], cleanups = [];
  let cursor = 0, effectCursor = 0;
  const react = { ...React,
    useState(initial) { const i = cursor++; if (!(i in states)) states[i] = typeof initial === 'function' ? initial() : initial; return [states[i], value => { states[i] = typeof value === 'function' ? value(states[i]) : value; }]; },
    useRef(initial) { const i = cursor++; if (!(i in states)) states[i] = { current: initial }; return states[i]; },
    useId() { return 'hook-' + cursor++; },
    useMemo: fn => fn(), useCallback: fn => fn, useEffect(fn, deps) { const i = effectCursor++; if (!deps || !dependencies[i] || deps.some((value, index) => !Object.is(value, dependencies[i][index]))) effects.push(() => { cleanups[i]?.(); cleanups[i] = fn(); dependencies[i] = deps; }); },
  };
  const component = load(file, { ...mocks, react }, globals)[name];
  return { render(props) { cursor = 0; effectCursor = 0; effects.length = 0; return component(props); }, mountEffects() { effects.forEach(fn => fn()); } };
}
function elements(node) {
  if (Array.isArray(node)) return node.flatMap(elements);
  if (!React.isValidElement(node)) return [];
  return [node, ...elements(node.props.children)];
}
function textOf(node) {
  if (Array.isArray(node)) return node.map(textOf).join('');
  return React.isValidElement(node) ? textOf(node.props.children) : typeof node === 'string' || typeof node === 'number' ? String(node) : '';
}
test('独立页面与首页统一委托账户菜单，导航不再单独读取或假定角色', () => {
  const menu = () => null;
  const host = hookHost('../components/storefront-header.tsx', 'StorefrontHeader', { 'next/image': Image, './account-menu': { AccountMenu: menu } }, { fetch() { throw Error('导航不得重复读取身份'); } });
  for (const props of [{}, { isAdmin: true, isTechnician: false }]) {
    const tree = host.render(props); assert.equal(elements(tree).filter(node => node.type === menu).length, 1); host.mountEffects();
  }
});

test('首页登录和退出回调交由统一账户菜单，原生频道导航继续保留', () => {
  const menu = () => null, onSignIn = () => {}, onSignedOut = () => {};
  const host = hookHost('../components/storefront-header.tsx', 'StorefrontHeader', { 'next/image': Image, './account-menu': { AccountMenu: menu } });
  const element = elements(host.render({ onSignIn, onSignedOut })).find(node => node.type === menu);
  assert.equal(element.props.onSignIn, onSignIn); assert.equal(element.props.onSignedOut, onSignedOut);
});

test('软路由不可用时商城Logo和跨页主导航仍为原生链接，独立页面不拦截点击', () => {
  const unavailableLink = () => { throw Error('软路由不可用'); };
  const host = hookHost('../components/storefront-header.tsx', 'StorefrontHeader', { 'next/link': unavailableLink, 'next/image': Image });
  const tree = host.render({ isAdmin: false, isTechnician: false, children: React.createElement('span', null, '账户') });
  const logo = elements(tree).find(node => node.props.className === 'brand');
  assert.equal(logo.type, 'a'); assert.equal(logo.props.href, '/'); assert.equal(logo.props.onClick, undefined);
  const html = markup(tree); assert.ok(html.includes('宇星脉通首页'));
  for (const label of ['AI数字服务', '上门技术服务', 'AI智能获客']) {
    const link = elements(tree).find(node => node.type === 'a' && textOf(node) === label);
    assert.ok(link); let prevented = false;
    link.props.onClick?.({ button: 0, preventDefault() { prevented = true; } });
    assert.equal(prevented, false);
  }
  assert.equal(elements(tree).some(node => node.type === 'a' && node.props.href === '/ai-operations'), false);
});

test('首页频道导航继续原地切换，Ctrl点击仍保留浏览器打开新页行为', () => {
  const calls = [], host = hookHost('../components/storefront-header.tsx', 'StorefrontHeader', { 'next/link': Link, 'next/image': Image });
  const tree = host.render({ isAdmin: false, isTechnician: false, onNavigate: (...args) => calls.push(args) });
  const link = elements(tree).find(node => node.type === 'a' && textOf(node) === '上门技术服务');
  let prevented = false;
  link.props.onClick({ button: 0, preventDefault() { prevented = true; } });
  assert.equal(prevented, true); assert.deepEqual(calls, [['technical', 'content']]);
  prevented = false; link.props.onClick({ button: 0, ctrlKey: true, preventDefault() { prevented = true; } });
  assert.equal(prevented, false); assert.equal(calls.length, 1);
});

test('订单、地址、后台、技术人员和工具介绍等页面的商城Logo都使用原生首页链接', () => {
  for (const name of ['page.tsx', 'orders/page.tsx', 'addresses/page.tsx', 'admin/page.tsx', 'technician/page.tsx', 'service-orders/page.tsx', 'service-orders/[id]/page.tsx', 'tools/[slug]/page.tsx', 'product/[id]/page.tsx', 'checkout/[id]/page.tsx', 'service/[slug]/page.tsx']) {
    const path = name === 'page.tsx' ? '../components/storefront-page.tsx' : name === 'service/[slug]/page.tsx' ? '../components/technical-service-detail.tsx' : `../app/${name}`;
    const source = ts.createSourceFile(name, readFileSync(new URL(path, import.meta.url), 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    let count = 0;
    function visit(node) {
      if (ts.isJsxSelfClosingElement(node) && node.tagName.getText(source) === 'StorefrontHeader') count++;
      if (ts.isJsxOpeningElement(node)) {
        const attrs = node.attributes.properties.filter(ts.isJsxAttribute);
        const className = attrs.find(attr => attr.name.getText(source) === 'className')?.initializer;
        if (className && ts.isStringLiteral(className) && className.text.split(' ').some(value => ['brand', 'tools-brand'].includes(value))) {
          count++; assert.equal(node.tagName.getText(source), 'a', name);
          const href = attrs.find(attr => attr.name.getText(source) === 'href')?.initializer;
          assert.ok(href && ts.isStringLiteral(href) && href.text === '/', name);
        }
      }
      ts.forEachChild(node, visit);
    }
    visit(source); assert.ok(count >= 1, name);
  }
});

test('首页工具翻页按钮确实切换到后 8 个工具，数据缩减不会停留在空页', () => {
  const host = hookHost('../components/tool-directory.tsx', 'ToolDirectory', directoryMocks);
  let tree = host.render({ tools });
  elements(tree).find(element => element.type === pagination.CatalogPagination).props.onChange(2);
  let html = markup(host.render({ tools }));
  assert.ok(html.includes('/tools/tool-9.html')); assert.ok(!html.includes('/tools/tool-1.html'));
  assert.equal((html.match(/class="tool-entry-card"/g) || []).length, 8);
  html = markup(host.render({ tools: tools.slice(0, 2) }));
  assert.equal((html.match(/class="tool-entry-card"/g) || []).length, 2);
  assert.ok(html.includes('/tools/tool-1.html'));
});

test('四列首页的7或8个工具一次显示且无分页，9个才翻页，旧第二页状态可正确回退', () => {
  const host = hookHost('../components/tool-directory.tsx', 'ToolDirectory', directoryMocks);
  for (const count of [7, 8]) {
    const html = markup(host.render({ tools: tools.slice(0, count) }));
    assert.equal((html.match(/class="tool-entry-card"/g) || []).length, count);
    assert.ok(!html.includes('class="catalog-pagination"'));
    for (let i = 1; i <= count; i++) assert.ok(html.includes(`/tools/tool-${i}.html`));
  }
  const tree = host.render({ tools: tools.slice(0, 9) });
  const pager = elements(tree).find(element => element.type === pagination.CatalogPagination);
  assert.equal(pager.props.totalPages, 2); pager.props.onChange(2);
  const second = markup(host.render({ tools: tools.slice(0, 9) }));
  assert.equal((second.match(/class="tool-entry-card"/g) || []).length, 1);
  assert.ok(second.includes('/tools/tool-9.html')); assert.ok(!second.includes('/tools/tool-1.html'));
  const reduced = markup(host.render({ tools: tools.slice(0, 7) }));
  assert.equal((reduced.match(/class="tool-entry-card"/g) || []).length, 7);
  assert.ok(!reduced.includes('class="catalog-pagination"')); assert.ok(reduced.includes('/tools/tool-1.html'));
});

function storefrontHost(globals = {}, mocks = {}) {
  const fixtures = Array.from({ length: 26 }, (_, i) => ({ ...products[0], id: i + 1 }));
  const services = Array.from({ length: 26 }, (_, i) => ({ ...technicalHelpers.technicalServices[0], slug: `service-${i + 1}`, title: `技术服务${i + 1}`, homepageFeatured: i < 14 }));
  return hookHost('../components/storefront-page.tsx', 'default', {
    '../components/storefront-header': storefrontHeader,
    'next/link': Link, 'next/image': Image, 'next/dynamic': () => () => null,
    '../lib/technical-images': technicalImages,
    '../components/technical-support-chat': { TechnicalSupportChat: () => null },
    '../components/technical-provider-application': { TechnicalProviderApplication: () => null },
    '../components/storefront-banners': { StorefrontBanners: () => null },
    '../components/store-product-card': productCard, '../components/tool-directory': directory,
    '../components/homepage-catalog': load('../components/homepage-catalog.tsx', { 'next/link': Link, '../lib/homepage-display': helpers, './tool-directory': directory, './catalog-pagination': pagination }),
    '../components/catalog-pagination': pagination, '../lib/homepage-display': helpers,
    '../lib/catalog': { ...catalogHelpers, catalog: fixtures },
    '../lib/categories': { ...categoryHelpers, categoryTree: [{ name: '账号服务', children: [{ name: '会员', children: [] }] }, { name: '工具服务', children: [] }] },
    '../lib/technical-services': { ...technicalHelpers, technicalServices: services },
    ...mocks,
  }, globals);
}

test('首页获取验证码后仅首次注册显示邮箱，已注册手机号验证码登录不再提交邮箱', async () => {
  for (const registered of [false,true]) {
    const requests = [], destinations = [];
    const host = storefrontHost({ window:{ location:{ search:'?returnTo=%2Faccount',assign:href => destinations.push(href) },localStorage:{ setItem() {} } },async fetch(url, options) {
      requests.push({ url,body:JSON.parse(options.body) });
      return Response.json(url.endsWith('send-code') ? { ok:true,registered,demoCode:'123456' } : { ok:true });
    } });
    let tree = host.render(); elements(tree).find(node => node.type === storefrontHeader.StorefrontHeader).props.onSignIn();
    const field = type => elements(host.render()).find(node => node.type === 'input' && node.props.autoComplete === type);
    assert.equal(field('email'),undefined); field('tel').props.onChange({ target:{ value:'13800000000' } });
    await elements(host.render()).find(node => node.type === 'button' && textOf(node) === '获取验证码').props.onClick();
    assert.equal(Boolean(field('email')),!registered);
    if (!registered) {
      const fields = elements(host.render()).filter(node => node.type === 'input').map(node => node.props.autoComplete); assert.ok(fields.indexOf('email') > fields.indexOf('one-time-code'));
      await elements(host.render()).find(node => node.props.className === 'primary-wide').props.onClick(); assert.equal(requests.length,1);
      field('email').props.onChange({ target:{ value:'  new@example.com  ' } });
    }
    tree = host.render(); await elements(tree).find(node => node.props.className === 'primary-wide').props.onClick();
    assert.equal('email' in requests.at(-1).body,!registered);
    if (!registered) assert.equal(requests.at(-1).body.email,'new@example.com');
    assert.deepEqual(destinations,['/account']);
  }
});

test('服务端已有工具时首屏直接显示且不重复请求；禁用localStorage仍会初始化其他目录', async () => {
  const requests = [], props = { initialTools: tools.slice(0, 8), initialConfig: helpers.defaultHomepageDisplay() };
  const host = storefrontHost({ window: { localStorage: { getItem() { throw Error('storage blocked'); } }, location: { search: '', hash: '' } }, fetch: async url => { requests.push(url); return Response.json(url === '/api/auth/session' ? { authenticated: false } : []); } });
  let tree = host.render(props); assert.equal((markup(tree).match(/class="tool-entry-card"/g) || []).length, 8); assert.ok(!markup(tree).includes('正在读取工具'));
  host.mountEffects(); await new Promise(resolve => setImmediate(resolve)); host.render(props); host.mountEffects(); await new Promise(resolve => setImmediate(resolve));
  assert.ok(!requests.includes('/api/tools')); assert.ok(!requests.includes('/api/homepage-display')); assert.ok(requests.includes('/api/products'));
});

test('客户端补取工具超时结束加载并可点击重试，成功后保留首屏数据', async () => {
  const timers = new Map(); let next = 0, attempts = 0;
  const host = storefrontHost({ window: { localStorage: { getItem: () => null }, location: { search: '', hash: '' } },
    setTimeout(fn) { timers.set(++next, fn); return next; }, clearTimeout(id) { timers.delete(id); },
    fetch: async (url, options) => {
      if (url === '/api/tools') { attempts++; if (attempts === 1) return new Promise((_, reject) => options.signal.addEventListener('abort', () => reject(Error('aborted')))); return Response.json(tools.slice(0, 8)); }
      return Response.json(url === '/api/auth/session' ? { authenticated: false } : []);
    },
  });
  host.render(); host.mountEffects(); await new Promise(resolve => setImmediate(resolve)); host.render(); host.mountEffects();
  for (const timer of [...timers.values()]) timer(); await new Promise(resolve => setImmediate(resolve));
  let tree = host.render(); host.mountEffects(); assert.ok(markup(tree).includes('工具列表读取超时')); assert.ok(!markup(tree).includes('正在读取工具'));
  elements(tree).find(node => typeof node.props.onToolsRetry === 'function').props.onToolsRetry();
  host.render(); host.mountEffects(); await new Promise(resolve => setImmediate(resolve)); tree = host.render();
  assert.equal(attempts, 2); assert.equal((markup(tree).match(/class="tool-entry-card"/g) || []).length, 8); assert.equal(timers.size, 0);
});

test('直接打开上门频道只请求当前频道，切回商城再加载商品/工具，头像用轻量资源', async () => {
  const requests = [];
  const host = storefrontHost({ window: { localStorage: { getItem: () => null }, location: { search: '?channel=technical', hash: '' } }, fetch: async url => {
    requests.push(url); return Response.json(url === '/api/auth/session' ? { authenticated: false } : url === '/api/technical-services' ? technicalHelpers.technicalServices : []);
  } });
  host.render(); host.mountEffects(); await new Promise(resolve => setImmediate(resolve)); host.render(); host.mountEffects(); await new Promise(resolve => setImmediate(resolve));
  const tree = host.render();
  assert.equal(requests.filter(url => url === '/api/technical-services').length, 1);
  assert.ok(!requests.includes('/api/products')); assert.ok(!requests.includes('/api/tools')); assert.ok(!requests.includes('/api/categories'));
  assert.ok(markup(tree).includes('provider-zhangwei-card-v2.webp'));
  const channelButton = elements(tree).find(node => node.type === 'button' && node.props.className === 'channel-switch-card' && textOf(node).includes('AI数字服务'));
  const buttons = elements(tree).filter(node => node.type === 'button' && node.props['aria-pressed'] === false);
  (channelButton || buttons.find(node => textOf(node).includes('AI数字服务'))).props.onClick();
  host.render(); host.mountEffects(); await new Promise(resolve => setImmediate(resolve));
  assert.ok(requests.includes('/api/products')); assert.ok(requests.includes('/api/tools')); assert.ok(requests.includes('/api/categories'));
});

test('首页页脚的工具入口不依赖客户端路由，工具分类仍可原地切换', () => {
  const host = storefrontHost({}, { 'next/link': props => {
    if (props.href === '/tools') throw Error('工具入口仍依赖客户端路由');
    return React.createElement(Link, props);
  } });
  let tree = host.render();
  assert.match(footerMarkup(), /<a href="\/tools">工具服务<\/a>/);
  elements(tree).find(node => node.type === 'button' && textOf(node) === '工具服务').props.onClick();
  tree = host.render();
  assert.ok(elements(tree).some(node => node.type === 'button' && textOf(node) === '工具服务' && node.props['aria-pressed'] === true));
  assert.ok(elements(tree).some(node => node.type === directory.ToolDirectory));
});

test('首页有有效管理员Cookie保留账户菜单中的管理角色；全部同时保留工具和普通商品',async()=>{
  const host=storefrontHost({window:{localStorage:{getItem:()=>null},location:{search:'',hash:''}},fetch:async url=>Response.json(url==='/api/auth/session'?{authenticated:true,phone:'13800000000',isAdmin:true,isTechnician:false}:url==='/api/products'?products:url==='/api/tools'?tools:url==='/api/homepage-display'?{mode:'grouped',sectionOrder:['tools'],itemOrder:[]}:[])});
  host.render();host.mountEffects();await new Promise(resolve=>setImmediate(resolve));host.render();host.mountEffects();await new Promise(resolve=>setImmediate(resolve));const html=markup(host.render());
  assert.equal(elements(host.render()).find(node => node.type === storefrontHeader.StorefrontHeader).props.isAdmin,true);assert.equal((html.match(/class="product-card refined-card"/g)||[]).length,24);assert.equal((html.match(/class="tool-entry-card"/g)||[]).length, 8);
});

test('全站共用右下角客服，页尾与商城入口打开同一非模态面板，支持关闭、Escape与点外部关闭', () => {
  for (const locale of ['zh-CN', 'en']) {
    const windowEvents = new Map(), documentEvents = new Map(); let restored = 0;
    class Element { isConnected = true; focus() { restored++; } }
    const globals = {
      window: { addEventListener: (type, fn) => windowEvents.set(type, fn), removeEventListener: type => windowEvents.delete(type), dispatchEvent: event => windowEvents.get(event.type)?.(event) },
      document: { activeElement: new Element(), addEventListener: (type, fn) => documentEvents.set(type, fn), removeEventListener: type => documentEvents.delete(type) },
      Node: Element, HTMLElement: Element,
    };
    const host = hookHost('../components/site-footer.tsx', 'SiteFooter', { 'next/navigation': { usePathname: () => '/tools' }, './language-provider': { useI18n: () => ({ locale }) } }, globals);
    const props = { support: { ...contentHelpers.defaultHomepageContent().tech.support, image: '/custom-support.png' } };
    const render = () => { const tree = host.render(props); host.mountEffects(); return tree; };
    const trigger = tree => elements(tree).find(node => node.props.className === 'site-support-trigger');
    let tree = render();
    assert.equal(trigger(tree).props['aria-expanded'], false);
    assert.equal(elements(tree).filter(node => node.props.className === 'site-support-widget').length, 1);
    assert.ok(!markup(tree).includes('/custom-support.png'));
    elements(tree).find(node => node.type === 'button' && textOf(node) === (locale === 'en' ? 'Contact support' : '联系客服')).props.onClick(); tree = render();
    assert.equal(trigger(tree).props['aria-expanded'], true);
    const panel = elements(tree).find(node => node.props.className === 'site-support-panel');
    assert.equal(panel.type, 'section'); assert.equal(panel.props['aria-modal'], 'false');
    assert.equal(panel.props.id, trigger(tree).props['aria-controls']);
    assert.ok(markup(tree).includes('/custom-support.png'));
    elements(tree).find(node => node.props.className === 'site-support-close').props.onClick(); tree = render();
    assert.equal(trigger(tree).props['aria-expanded'], false); assert.equal(restored, 1); assert.equal(documentEvents.size, 0);
    trigger(tree).props.onClick(); tree = render();
    let prevented = false; documentEvents.get('keydown')({ key: 'Escape', preventDefault() { prevented = true; } }); tree = render();
    assert.equal(prevented, true); assert.equal(trigger(tree).props['aria-expanded'], false);
    const storefront = storefrontHost(globals); const storeTree = storefront.render();
    assert.ok(!markup(storeTree).includes('class="service-widget"'));
    assert.ok(!markup(storeTree).includes('/mobile-access-qr.png'));
    elements(storeTree).find(node => node.type === 'button' && textOf(node) === '在线微信客服').props.onClick(); tree = render();
    assert.equal(trigger(tree).props['aria-expanded'], true);
    const beforeOutside = restored;
    documentEvents.get('pointerdown')({ target: new Element() }); tree = render();
    assert.equal(trigger(tree).props['aria-expanded'], false); assert.equal(restored, beforeOutside);
  }
});
test('商品接口 HTTP 500 时首页明确提示读取失败，不能静默显示成只有工具',async()=>{
  const host=storefrontHost({window:{localStorage:{getItem:()=>null},location:{search:'',hash:''}},fetch:async url=>url==='/api/products'?new Response('server error',{status:500}):Response.json(url==='/api/tools'?tools:url==='/api/auth/session'?{authenticated:false}:[])});
  host.render();host.mountEffects();await new Promise(resolve=>setImmediate(resolve));host.render();host.mountEffects();await new Promise(resolve=>setImmediate(resolve));const html=markup(host.render());assert.ok(html.includes('商品列表暂不可用'));assert.ok(html.includes('role="alert"'));assert.equal((html.match(/class="tool-entry-card"/g)||[]).length, 8);assert.equal((html.match(/class="product-card refined-card"/g)||[]).length,0);
});

test('首页分类列表每页 12 件，点击翻页换商品，切换分类重置页码且含更多入口', () => {
  const host = storefrontHost();
  let tree = host.render();
  elements(tree).find(element => element.type === 'button' && textOf(element) === '账号服务').props.onClick();
  tree = host.render();
  let html = markup(tree);
  assert.equal((html.match(/class="product-card refined-card"/g) || []).length, 12);
  assert.ok(html.includes('更多商品'));
  elements(tree).find(element => element.type === pagination.CatalogPagination && element.props.label === '商品分页').props.onChange(2);
  html = markup(host.render());
  assert.ok(html.includes('href="/product/13"')); assert.ok(!html.includes('href="/product/1"'));
  tree = host.render();
  elements(tree).find(element => element.type === 'button' && textOf(element) === '全部商品').props.onClick();
  tree = host.render();
  elements(tree).find(element => element.type === 'button' && textOf(element) === '账号服务').props.onClick();
  assert.ok(markup(host.render()).includes('href="/product/1"'));
});

test('技术服务推荐和更多列表均 12 个一页，更多按钮展示未推荐服务并重置页码', () => {
  const host = storefrontHost();
  let tree = host.render();
  elements(tree).find(element => element.type === 'button' && element.props['aria-pressed'] === false && textOf(element).includes('上门技术服务')).props.onClick();
  tree = host.render();
  assert.equal((markup(tree).match(/class="technical-reference-card"/g) || []).length, 12);
  elements(tree).find(element => element.type === pagination.CatalogPagination && element.props.label === '技术服务分页').props.onChange(2);
  tree = host.render();
  assert.equal((markup(tree).match(/class="technical-reference-card"/g) || []).length, 2);
  elements(tree).find(element => element.type === 'button' && textOf(element) === '更多服务 →').props.onClick();
  tree = host.render();
  assert.equal((markup(tree).match(/class="technical-reference-card"/g) || []).length, 12);
  elements(tree).find(element => element.type === pagination.CatalogPagination && element.props.label === '技术服务分页').props.onChange(3);
  const html = markup(host.render());
  assert.equal((html.match(/class="technical-reference-card"/g) || []).length, 2);
  assert.ok(html.includes('技术服务25')); assert.ok(html.includes('技术服务26'));
});

test('后台模块及商品上移操作、模式切换和保存连通，刷新读取同一配置', async () => {
  const records = [...products.slice(0, 3), ...tools.slice(0, 2)].map(item => ({ ...item, product_type: item.slug ? 'tool' : 'digital', status: 'active' }));
  let saved = helpers.defaultHomepageDisplay();
  const host = hookHost('../components/admin-homepage-display.tsx', 'HomepageDisplayManagement', { '../lib/homepage-display': helpers, '../lib/page-seo': pageSeo, './catalog-pagination': pagination }, {
    window: { setTimeout(fn) { queueMicrotask(fn); return 1; }, clearTimeout() {} },
    async fetch(_, options) {
      if (options?.method === 'POST') { saved = JSON.parse(options.body); return Response.json({ ok: true }); }
      return Response.json({ config: saved, items: records });
    },
  });
  host.render(); host.mountEffects();
  await new Promise(resolve => setImmediate(resolve));
  let tree = host.render();
  let rows = elements(tree).filter(element => element.type === 'tr');
  let row = rows.find(element => textOf(element).includes('工具服务') && textOf(element).includes('下移'));
  elements(row).find(element => element.type === 'button' && textOf(element) === '下移').props.onClick();
  tree = host.render();
  rows = elements(tree).filter(element => element.type === 'tr');
  row = rows.find(element => textOf(element).includes('商品2'));
  elements(row).find(element => element.type === 'button' && textOf(element) === '上移').props.onClick();
  tree = host.render();
  elements(tree).find(element => element.type === 'button' && textOf(element) === '保存首页设置').props.onClick();
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(saved.sectionOrder.slice(0, 2), ['category:会员', 'tools']);
  assert.deepEqual(saved.itemOrder.slice(0, 3), [2, 1, 3]);
  tree = host.render();
  elements(tree).find(element => element.type === 'select' && element.props.value === 'grouped').props.onChange({ target: { value: 'flat' } });
  tree = host.render();
  elements(tree).find(element => element.type === 'button' && textOf(element) === '保存首页设置').props.onClick();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(saved.mode, 'flat');
  tree = host.render();
  elements(tree).find(element => element.type === 'button' && textOf(element) === '刷新配置').props.onClick();
  await new Promise(resolve => setImmediate(resolve));
  tree = host.render();
  assert.ok(elements(tree).some(element => element.type === 'select' && element.props.value === 'flat'));
  assert.ok(markup(tree).includes('商品2'));
});

test('后台版本切换、双语SEO编辑及刷新保留目录顺序，预览不提交修改', async () => {
  let saved = { ...helpers.defaultHomepageDisplay(), style: 'classic', itemOrder: [1], sectionOrder: ['tools'] };
  let writes = 0;
  const host = hookHost('../components/admin-homepage-display.tsx', 'HomepageDisplayManagement', { '../lib/homepage-display': helpers, '../lib/page-seo': pageSeo, './catalog-pagination': pagination }, {
    window: { setTimeout(fn) { queueMicrotask(fn); return 1; }, clearTimeout() {} },
    async fetch(_, options) { if (options?.method === 'POST') { writes++; saved = JSON.parse(options.body); return Response.json({ ok: true }); } return Response.json({ config: saved, items: [products[0]] }); },
  });
  host.render(); host.mountEffects(); await new Promise(resolve => setImmediate(resolve));
  let tree = host.render();
  assert.equal(elements(tree).find(e => e.type === 'a' && e.props.href === '/home/tech').props.target, '_blank'); assert.equal(writes, 0);
  elements(tree).find(e => e.type === 'input' && e.props.value === 'tech').props.onChange();
  tree = host.render(); elements(tree).find(e => e.type === 'button' && textOf(e) === 'SEO设置').props.onClick();
  tree = host.render(); elements(tree).find(e => e.type === 'input' && e.props.maxLength === 180).props.onChange({ target: { value: '新的中文首页标题' } });
  tree = host.render(); elements(tree).find(e => e.type === 'textarea' && e.props.rows === 3).props.onChange({ target: { value: '获客、建站,获客' } });
  tree = host.render(); elements(tree).find(e => e.type === 'button' && textOf(e) === 'English').props.onClick();
  tree = host.render(); elements(tree).find(e => e.type === 'input' && e.props.maxLength === 180).props.onChange({ target: { value: 'New English homepage' } });
  tree = host.render(); elements(tree).find(e => e.type === 'button' && textOf(e) === '保存首页设置').props.onClick(); await new Promise(resolve => setImmediate(resolve));
  assert.equal(saved.style, 'tech'); assert.equal(saved.seo.zh.title, '新的中文首页标题'); assert.equal(saved.seo.en.title, 'New English homepage'); assert.deepEqual(saved.seo.zh.keywords, ['获客', '建站']); assert.deepEqual(saved.itemOrder, [1]);
  tree = host.render(); elements(tree).find(e => e.type === 'button' && textOf(e) === '刷新配置').props.onClick(); await new Promise(resolve => setImmediate(resolve));
  tree = host.render(); assert.equal(elements(tree).find(e => e.type === 'input' && e.props.value === 'tech').props.checked, true); assert.equal(writes, 1);
});


test('旧配置自动显示两版原有内容，新内容持久保存且不互相覆盖', async () => {
  const content = contentHelpers.defaultHomepageContent();
  content.tech.entries[0].title.zh = '我们的获客入口';
  content.tech.entries[0].image = '/custom-leads.png';
  content.tech.entries.reverse();
  content.classic.banners[0].title.zh = '经典版新宣传';
  const config = { ...helpers.defaultHomepageDisplay(), content };
  assert.equal(helpers.validateHomepageDisplay(config), true);
  const setup = admin({ config });
  assert.equal((await setup.save(config)).status, 200);
  const saved = JSON.parse(setup.writes[0].values[0]);
  const reloaded = (await (await admin({ config: saved }).route.GET(new Request('http://localhost'))).json()).config;
  assert.deepEqual(reloaded.content, content);
  assert.equal(contentHelpers.homepageContent().tech.entries.length, 8);
  for (const image of ['/media/home-portal/leads.png', '/media/home-portal/leads.webp', '/media/home-portal/leads-agent.png', '/media/home-portal/leads-agent.webp', '/media/home-portal/leads-crawler.png', '/media/home-portal/leads-crawler.webp', '/media/home-portal/leads-crawler-ai.png', '/media/home-portal/leads-crawler-ai.webp']) {
    const legacy = structuredClone(content), lead = legacy.tech.entries.find(entry => entry.key === 'leads');
    lead.image = image;
    const updated = contentHelpers.homepageContent(legacy).tech.entries.find(entry => entry.key === 'leads');
    assert.equal(updated.image, '/media/home-portal/leads-spider-ai.png');
    assert.deepEqual({ ...updated, image }, lead); assert.equal(lead.image, image);
  }
  for (const mutate of [c => { c.tech.entries[0].href = 'javascript:alert(1)'; }, c => { c.classic.banners[1].image = '//other.example/image.png'; }, c => { c.tech.entries[1].key = c.tech.entries[0].key; }, c => { c.tech.entries.forEach(e => e.enabled = false); }, c => { c.tech.title.zh = 'x'.repeat(1001); }]) {
    const bad = structuredClone(config); mutate(bad.content);
    const blocked = admin(); assert.equal((await blocked.save(bad)).status, 400); assert.equal(blocked.writes.length, 0);
  }
});

test('首页数字服务卡片兼容旧个人中心配置，中英文入口、后台配置与图标同步且保留自定义内容', () => {
  const defaults = contentHelpers.defaultHomepageContent();
  const digital = defaults.tech.entries.find(entry => entry.key === 'account');
  assert.equal(digital.title.zh, 'AI数字服务'); assert.equal(digital.title.en, 'AI digital services');
  assert.equal(digital.href, '/?channel=mall#channel-content'); assert.equal(digital.image, '/media/home-portal/digital.png');
  const legacy = structuredClone(defaults);
  legacy.tech.entries = legacy.tech.entries.filter(entry => !['personal', 'technical'].includes(entry.key));
  Object.assign(legacy.tech.entries.find(entry => entry.key === 'account'), {
    title: { zh: '个人中心', en: 'Account center' }, description: { zh: '统一管理账户与服务', en: 'Your account and services' },
    href: '/account', image: '/media/home-portal/account.png',
  });
  legacy.tech.entries.reverse();
  const before = structuredClone(legacy), normalized = contentHelpers.homepageContent(legacy);
  assert.deepEqual(legacy, before); assert.equal(contentHelpers.validHomepageContent(legacy), true);
  assert.deepEqual(normalized.tech.entries.map(entry => entry.key), [...legacy.tech.entries.map(entry => entry.key), 'technical', 'personal']);
  assert.deepEqual(normalized.tech.entries.find(entry => entry.key === 'account'), digital);
  for (const locale of ['zh-CN', 'en']) {
    const portal = load('../components/home-portal.tsx', { './storefront-header': { StorefrontHeader: () => null }, './language-provider': { useI18n: () => ({ locale }) } });
    const html = markup(React.createElement(portal.HomePortal, { content: legacy.tech }));
    const card = [...html.matchAll(/<a class="hp-entry" href="([^"]+)">([\s\S]*?)<\/a>/g)].find(match => match[2].includes('digital.png'));
    assert.ok(card); assert.equal(card[1], '/?channel=mall#channel-content');
    assert.ok(card[2].includes(locale === 'en' ? 'AI digital services' : 'AI数字服务')); assert.ok(card[2].includes('digital.webp'));
  }
  const custom = { ...legacy.tech.entries[0], image: '/custom-digital.png', description: { zh: '自己的介绍', en: 'Our own description' }, enabled: false };
  const upgraded = contentHelpers.normalizeHomepageEntry(custom);
  assert.equal(upgraded.image, custom.image); assert.deepEqual(upgraded.description, custom.description); assert.equal(upgraded.enabled, false);
  for (const entry of [{ ...custom, href: '/custom-account' }, { ...custom, title: { zh: '团队入口', en: 'Team hub' } }]) {
    assert.deepEqual(contentHelpers.normalizeHomepageEntry(entry), entry);
  }
  assert.deepEqual(normalized.classic, legacy.classic); assert.equal(normalized.tech.footer.links.at(-1).href, '/account');
});

test('科技版和经典版前台渲染已保存内容，自定义图片不误用默认WebP', () => {
  const content = contentHelpers.defaultHomepageContent();
  content.tech.title.zh = '智能服务导航';
  content.tech.entries[0].title.zh = '新的获客服务';
  content.tech.entries[0].image = '/custom-leads.png'; content.tech.entries[0].href = '/custom-leads';
  content.tech.entries[1].enabled = false;
  content.tech.footer.tagline.zh = '新的页脚介绍';
  const portal = load('../components/home-portal.tsx', { './storefront-header': { StorefrontHeader: () => null }, './language-provider': { useI18n: () => ({ locale: 'zh-CN' }) } });
  const html = markup(React.createElement(portal.HomePortal, { content: content.tech }));
  assert.ok(html.includes('智能服务导航')); assert.ok(html.includes('新的获客服务')); assert.ok(html.includes('href="/ai-leads"')); assert.ok(!html.includes('href="/custom-leads"')); assert.ok(html.includes('src="/custom-leads.png"')); assert.ok(!html.includes('leads-spider-ai.webp')); assert.ok(html.includes('website.webp')); assert.ok(!html.includes('AI站长工具')); assert.ok(footerMarkup(content.tech.footer).includes('新的页脚介绍'));
  content.classic.channels[0].title.zh = '经典数字商城'; content.classic.benefits[0].title.zh = '极速交付';
  content.classic.footer.tagline.zh = '经典版服务介绍';
  const tree = storefrontHost().render({ initialConfig: { ...helpers.defaultHomepageDisplay(), content } });
  const classic = markup(tree); assert.ok(classic.includes('经典数字商城')); assert.ok(classic.includes('极速交付')); assert.ok(!classic.includes('经典版服务介绍')); assert.ok(footerMarkup(content.tech.footer).includes('新的页脚介绍'));
  content.classic.banners[0].title.zh = '经典版宣传标题'; content.classic.banners[0].image = '/classic-banner.webp'; content.classic.banners[0].link.label.zh = '进入数字服务';
  const banners = load('../components/storefront-banners.tsx');
  const bannerHtml = markup(React.createElement(banners.StorefrontBanners, { banners: content.classic.banners }));
  assert.ok(bannerHtml.includes('经典版宣传标题')); assert.ok(bannerHtml.includes('src="/classic-banner.webp"')); assert.ok(bannerHtml.includes('进入数字服务'));
});

test('首页内容编辑器分别编辑两版与两种语言，排序和隐藏保留其他版本资料', () => {
  let content = contentHelpers.defaultHomepageContent();
  const host = hookHost('../components/admin-homepage-content.tsx', 'HomepageContentEditor', {});
  const props = () => ({ content, disabled: false, onUpload() {}, onChange(update) { content = update(content); } });
  let tree = host.render(props());
  elements(tree).find(e => e.type === 'input' && e.props.value === 'AI智能获客').props.onChange({ target: { value: '业务获客' } });
  tree = host.render(props());
  const card = elements(tree).find(e => e.props.className === 'homepage-content-card' && textOf(e).includes('业务获客'));
  elements(card).find(e => e.type === 'input' && e.props.type === 'checkbox').props.onChange({ target: { checked: false } });
  elements(card).find(e => e.type === 'button' && textOf(e) === '下移').props.onClick();
  assert.equal(content.tech.entries[1].key, 'leads'); assert.equal(content.tech.entries[1].enabled, false);
  tree = host.render(props()); elements(tree).find(e => e.type === 'button' && textOf(e) === '经典版内容').props.onClick();
  tree = host.render(props()); elements(tree).find(e => e.type === 'input' && e.props.value === 'AI 会员与实用工具').props.onChange({ target: { value: '会员与数字服务' } });
  tree = host.render(props()); elements(tree).find(e => e.type === 'button' && textOf(e) === 'English content').props.onClick();
  tree = host.render(props()); elements(tree).find(e => e.type === 'input' && e.props.value === 'AI memberships and practical tools').props.onChange({ target: { value: 'Our digital services' } });
  assert.equal(content.classic.banners[0].title.zh, '会员与数字服务'); assert.equal(content.classic.banners[0].title.en, 'Our digital services'); assert.equal(content.tech.entries[1].title.zh, '业务获客');
});

test('SEO空配置显示当前生效值，可直接修改、保存、刷新并恢复默认', async () => {
  let saved = helpers.defaultHomepageDisplay();
  const host = hookHost('../components/admin-homepage-display.tsx', 'HomepageDisplayManagement', { '../lib/homepage-display': helpers, '../lib/page-seo': pageSeo, './catalog-pagination': pagination }, {
    window: { setTimeout(fn) { queueMicrotask(fn); return 1; }, clearTimeout() {} },
    async fetch(_, options) { if (options?.method === 'POST') { saved = JSON.parse(options.body); return Response.json({ ok: true }); } return Response.json({ config: saved, items: [] }); },
  });
  host.render(); host.mountEffects(); await new Promise(resolve => setImmediate(resolve));
  let tree = host.render();
  const defaults = homepageSeo.effectiveHomepageSeo();
  assert.equal(elements(tree).find(e => e.type === 'input' && e.props.maxLength === 180).props.value, String(pageSeo.buildPageMetadata('home').title));
  assert.equal(elements(tree).find(e => e.type === 'textarea' && e.props.rows === 4).props.value, pageSeo.buildPageMetadata('home').description);
  assert.equal(elements(tree).find(e => e.type === contentEditor.HomepageImageField).props.value, pageSeo.defaultSeoImage);
  elements(tree).find(e => e.type === 'input' && e.props.maxLength === 180).props.onChange({ target: { value: '在原有基础上修改的标题' } });
  tree = host.render(); elements(tree).find(e => e.type === 'button' && textOf(e) === '保存首页设置').props.onClick(); await new Promise(resolve => setImmediate(resolve));
  assert.equal(saved.seo.zh.title, '在原有基础上修改的标题'); assert.equal(saved.seo.en.title, defaults.en.title);
  tree = host.render(); elements(tree).find(e => e.type === 'button' && textOf(e) === '刷新配置').props.onClick(); await new Promise(resolve => setImmediate(resolve));
  tree = host.render(); assert.equal(elements(tree).find(e => e.type === 'input' && e.props.maxLength === 180).props.value, saved.seo.zh.title);
  elements(tree).find(e => e.type === 'button' && textOf(e) === '恢复默认SEO').props.onClick();
  tree = host.render(); assert.equal(elements(tree).find(e => e.type === 'input' && e.props.maxLength === 180).props.value, defaults.zh.title);
});


test('首页图片上传沿用权限与持久目录，仅首页权限限制5MB，非法类型与未授权不写文件', async () => {
  async function upload(permissions, mime = 'image/webp', size = 16) {
    const writes = [];
    const route = load('../app/api/product-images/route.ts', {
      'node:fs/promises': { async mkdir() {}, async writeFile(path, body) { writes.push({ path, bytes: body.length }); }, async readFile() { throw Error('Unexpected read'); } },
      'node:path': nodePath,
      '../../../lib/admin-auth': { getAdminContext: async () => permissions === null ? null : {}, hasAdminPermission: (_, permission) => permissions.includes(permission), adminDenied: () => Response.json({}, { status: 403 }) },
    }, { process: { env: { UPLOAD_DIR: 'test-uploads' } }, File, Buffer, crypto: { randomUUID } });
    const body = new FormData(); body.set('file', new File([new Uint8Array(size)], 'homepage.webp', { type: mime }));
    const response = await route.POST(new Request('http://localhost/api/product-images', { method: 'POST', body }));
    return { response, writes };
  }
  for (const permissions of [null, [], ['orders']]) {
    const result = await upload(permissions); assert.equal(result.response.status, 403); assert.equal(result.writes.length, 0);
  }
  const result = await upload(['homepage-display']); assert.equal(result.response.status, 200); assert.equal(result.writes.length, 1);
  assert.match((await result.response.json()).url, /^\/api\/product-images\?key=products%2F/); assert.ok(result.writes[0].path.startsWith(nodePath.join('test-uploads', 'products')));
  const oversized = await upload(['homepage-display'], 'image/webp', 5 * 1024 * 1024 + 1); assert.equal(oversized.response.status, 400); assert.equal(oversized.writes.length, 0);
  const svg = await upload(['homepage-display'], 'image/svg+xml'); assert.equal(svg.response.status, 400); assert.equal(svg.writes.length, 0);
  const existing = await upload(['products'], 'image/png', 5 * 1024 * 1024 + 1); assert.equal(existing.response.status, 200);
});

test('已有40个自定义SEO关键词仍可加载和保存，默认关键词由前台继续合并', () => {
  const seo = { ...helpers.defaultHomepageSeo(), zh: { title: '已有标题', description: '已有描述', keywords: Array.from({ length: 40 }, (_, i) => `业务词${i}`) } };
  const effective = homepageSeo.effectiveHomepageSeo(seo);
  assert.equal(effective.zh.keywords.length, 40);
  assert.equal(helpers.validHomepageSeo(effective), true);
  const actual = pageSeo.buildPageMetadata('home', { keywords: effective.zh.keywords });
  for (const word of pageSeo.requiredSeoKeywords) assert.ok(actual.keywords.includes(word));
});


test('编辑链接的暂时空值保留草稿与其他修改，保存拦截非法地址而不重置表单', async () => {
  let writes = 0;
  const host = hookHost('../components/admin-homepage-display.tsx', 'HomepageDisplayManagement', { '../lib/homepage-display': helpers, '../lib/page-seo': pageSeo, './catalog-pagination': pagination }, {
    window: { setTimeout(fn) { queueMicrotask(fn); return 1; }, clearTimeout() {} },
    async fetch(_, options) { if (options?.method === 'POST') { writes++; return Response.json({ ok: true }); } return Response.json({ config: helpers.defaultHomepageDisplay(), items: [] }); },
  });
  host.render(); host.mountEffects(); await new Promise(resolve => setImmediate(resolve));
  let tree = host.render();
  elements(tree).find(e => e.type === contentEditor.HomepageContentEditor).props.onChange(current => { const next = structuredClone(current); next.tech.title.zh = '保留的草稿标题'; next.tech.entries[0].href = ''; return next; });
  tree = host.render();
  let editor = elements(tree).find(e => e.type === contentEditor.HomepageContentEditor);
  assert.equal(editor.props.content.tech.title.zh, '保留的草稿标题'); assert.equal(editor.props.content.tech.entries[0].href, '');
  elements(tree).find(e => e.type === 'button' && textOf(e) === '保存首页设置').props.onClick(); await new Promise(resolve => setImmediate(resolve));
  assert.equal(writes, 0);
  tree = host.render(); editor = elements(tree).find(e => e.type === contentEditor.HomepageContentEditor);
  editor.props.onChange(current => { const next = structuredClone(current); next.tech.entries[0].href = '/ai-leads'; return next; });
  tree = host.render(); assert.equal(elements(tree).find(e => e.type === contentEditor.HomepageContentEditor).props.content.tech.title.zh, '保留的草稿标题');
  elements(tree).find(e => e.type === 'button' && textOf(e) === '保存首页设置').props.onClick(); await new Promise(resolve => setImmediate(resolve)); assert.equal(writes, 1);
});


test('六入口配置补齐为八入口时保留排序与隐藏状态，重复读取不重复添加，个人中心保持独立', () => {
  const saved = contentHelpers.defaultHomepageContent();
  saved.tech.entries = saved.tech.entries.filter(entry => !['personal', 'technical'].includes(entry.key)).reverse();
  saved.tech.entries[0].enabled = false; saved.tech.entries[1].title = { zh: '自定义入口', en: 'Custom entry' }; saved.tech.entries[1].href = '/custom-tool';
  const snapshot = structuredClone(saved), upgraded = contentHelpers.homepageContent(saved);
  assert.equal(upgraded.tech.entries.length, 8); assert.deepEqual(saved, snapshot);
  assert.deepEqual(upgraded.tech.entries.slice(0, 6), saved.tech.entries);
  assert.deepEqual(contentHelpers.homepageContent(upgraded), upgraded);
  const personal = upgraded.tech.entries.find(entry => entry.key === 'personal');
  assert.equal(personal.href, '/account'); assert.equal(personal.title.zh, '个人中心'); assert.equal(personal.image, '/media/home-portal/account.png');
  upgraded.tech.entries.find(entry => entry.key === 'technical').enabled = false;
  assert.equal(contentHelpers.homepageContent(upgraded).tech.entries.filter(entry => entry.key === 'technical').length, 1);
  assert.equal(contentHelpers.homepageContent(upgraded).tech.entries.find(entry => entry.key === 'technical').enabled, false);
});

test('首页智能体及已保存的旧入口先进入宣传页，其他功能保留原有入口', () => {
  const content = contentHelpers.defaultHomepageContent();
  assert.deepEqual(content.tech.entries.map(entry => entry.href), ['/ai-leads', '/ai-operations', '/ai-leads', '/ai-leads', '/tools', '/?channel=mall#channel-content', '/?channel=technical#channel-content', '/account']);
  content.tech.entries[0].href = '/ai-leads?source=home#start';
  const original = structuredClone(content);
  assert.equal(contentHelpers.homepageContent(content).tech.entries[0].href, '/ai-leads');
  assert.deepEqual(content, original);
  content.tech.entries.find(entry => entry.key === 'personal').image = '';
  const portal = load('../components/home-portal.tsx', { './storefront-header': { StorefrontHeader: () => null }, './language-provider': { useI18n: () => ({ locale: 'zh-CN' }) } });
  const html = markup(React.createElement(portal.HomePortal, { content: content.tech }));
  assert.ok(html.includes('href="/ai-leads"')); assert.ok(!html.includes('href="/ai-leads/workspace'));
  assert.ok(html.includes('/media/home-portal/account.webp')); assert.ok(!html.includes('/media/home-portal/personal.png'));
  for (const key of ['leads', 'website', 'social', 'marketing']) for (const href of ['/custom-leads', '/ai-leads/workspace?agent=marketing', 'https://example.org/ai-leads']) assert.equal(contentHelpers.homepageEntryHref({ key, href }), '/ai-leads');
  assert.equal(contentHelpers.homepageEntryHref({ key: 'custom', href: '/ai-leads/workspace?agent=website' }), '/ai-leads');
  assert.equal(contentHelpers.homepageEntryHref({ key: 'custom', href: '/custom-tool' }), '/custom-tool');
  assert.equal(contentHelpers.homepageEntryHref({ key: 'tools', href: '/ai-leads' }), '/ai-leads');
});

test('站长入口直接渲染实际发布工具看板，不出现进入功能的第二层按钮', async () => {
  const dashboard = () => null, tool = { ...toolHelpers.aiLeadsPreviewTool, id: 90, name: '站长分析工具', slug: 'yxstar-site-tool', chargeType: 'points', pointsCost: 10 };
  let calls = 0;
  const page = load('../app/ai-operations/page.tsx', {
    '@/components/storefront-header': { StorefrontHeader: () => null }, '@/components/site-analysis-dashboard': { SiteAnalysisDashboard: dashboard },
    '@/lib/tool-service-data': { async getPublishedTools() { calls++; return [toolHelpers.aiLeadsPreviewTool, tool]; } }, '@/lib/tool-services': toolHelpers,
  });
  const tree = await page.default();
  assert.equal(elements(tree).find(node => node.type === dashboard).props.tool, tool);
  assert.equal(calls, 1); assert.ok(!textOf(tree).includes('进入综合看板'));
  for (const fail of [false, true]) {
    const unavailable = load('../app/ai-operations/page.tsx', {
      '@/components/storefront-header': { StorefrontHeader: () => null }, '@/components/site-analysis-dashboard': { SiteAnalysisDashboard: dashboard },
      '@/lib/tool-service-data': { async getPublishedTools() { if (fail) throw Error('private database error'); return []; } }, '@/lib/tool-services': toolHelpers,
    });
    const state = await unavailable.default(); assert.ok(textOf(state).includes('站长工具暂不可用')); assert.ok(!textOf(state).includes('private database')); assert.ok(!elements(state).some(node => node.type === dashboard));
  }
});
