import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync, existsSync } from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import ts from 'typescript';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import * as styles from '../lib/site-style.ts';
import * as logos from '../lib/tool-logos.ts';
import * as display from '../lib/homepage-display.ts';
import * as toolHelpers from '../lib/tool-services.ts';

const require = createRequire(import.meta.url);
function load(file, mocks = {}, globals = {}) {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(readFileSync(new URL(file, import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText, {
    exports, Request, Response, Headers, URL, URLSearchParams, setTimeout, clearTimeout, console: { error() {} }, ...globals,
    require(name) { if (name in mocks) return mocks[name]; if (name.endsWith('.css')) return {}; if (['react', 'react/jsx-runtime'].includes(name)) return require(name); throw Error('Unexpected import '+name); },
  });
  return exports;
}

test('全站预览版本只接受两种明确值，浏览前台保留预览，后台与下载不携带预览', () => {
  assert.equal(styles.previewSiteStyle('/home/tech', new URLSearchParams('homeVersion=classic')), 'tech');
  assert.equal(styles.previewSiteStyle('/tools/document-signature.html', new URLSearchParams('homeVersion=classic')), 'classic');
  for (const path of ['/admin', '/admin/users', '/api/admin/tools']) assert.equal(styles.previewSiteStyle(path, new URLSearchParams('homeVersion=tech')), undefined);
  assert.equal(styles.previewSiteStyle('/tools', new URLSearchParams('homeVersion=unknown')), undefined);
  assert.equal(styles.previewHref('/tools?category=all#items', 'tech', 'https://www.yxstar.shop'), '/tools?category=all&homeVersion=tech#items');
  assert.equal(styles.previewHref('/home/classic', 'tech', 'https://www.yxstar.shop'), '/home/classic?homeVersion=classic');
  for (const href of ['/admin', '/api/account/results/1', '/installer.exe', 'https://example.org/', 'blob:https://www.yxstar.shop/file', '#top']) assert.equal(styles.previewHref(href, 'tech', 'https://www.yxstar.shop'), href);
});

test('请求入口覆盖伪造预览头，预览跨页生效且禁止收录，后台沿用正式配置', () => {
  const proxy = load('../proxy.ts', { 'next/server': { NextResponse: { next: options => ({ requestHeaders: options?.request.headers, headers: new Headers() }) } }, './lib/site-style': styles }).proxy;
  function request(path) { return { nextUrl: new URL(path, 'https://www.yxstar.shop'), headers: new Headers({ 'x-yx-style-preview': 'tech' }) }; }
  let result = proxy(request('/tools?homeVersion=classic'));
  assert.equal(result.requestHeaders.get('x-yx-style-preview'), 'classic'); assert.equal(result.headers.get('x-robots-tag'), 'noindex, follow');
  result = proxy(request('/account')); assert.equal(result.requestHeaders.get('x-yx-style-preview'), null);
  result = proxy(request('/admin?homeVersion=tech')); assert.equal(result.requestHeaders.get('x-yx-style-preview'), null); assert.equal(result.requestHeaders.get('x-yx-admin-page'), '1');
  assert.equal(proxy(request('/api/tools')).requestHeaders, undefined);
});

test('服务器首屏就包含选中的全站版本，科技预览不改变经典正式配置', async () => {
  const passthrough = ({ children }) => children;
  for (const [configured, preview, expected] of [['classic', null, 'classic'], ['tech', null, 'tech'], ['classic', 'tech', 'tech'], ['tech', 'classic', 'classic']]) {
    const page = load('../app/layout.tsx', {
      '@/lib/i18n-server': { getI18n: async () => ({ locale: 'zh-CN' }) }, '@/lib/page-seo-server': { getPageMetadata: async () => ({}) },
      '@/components/language-provider': { LanguageProvider: passthrough }, '@/components/tool-activity': { ToolActivity: () => null }, '@/components/mobile-access': { MobileAccess: () => null },
      '@/components/site-style-provider': { SiteStyleProvider: passthrough }, '@/components/site-footer': { SiteFooter: () => null }, '@/lib/homepage-display-data': { getHomepageDisplay: async () => ({ ...display.defaultHomepageDisplay(), style: configured }) },
      '@/lib/site-style': styles, 'next/headers': { headers: async () => new Headers(preview ? { 'x-yx-style-preview': preview } : {}) },
    });
    const html = renderToStaticMarkup(await page.default({ children: React.createElement('main', null, 'page') }));
    assert.ok(html.includes(`data-site-style="${expected}"`));
  }
});

test('两套主题的选择器分开且都排除后台，科技版不改动文档画布像素', () => {
  const classic = readFileSync(new URL('../app/public-theme.css', import.meta.url), 'utf8');
  const tech = readFileSync(new URL('../app/tech-theme.css', import.meta.url), 'utf8');
  assert.ok(!classic.includes('body:not(:has([data-admin-ui]))')); assert.ok(!classic.includes('body[data-site-style="tech"]'));
  assert.ok(!tech.includes('body:not(:has([data-admin-ui]))')); assert.ok(!tech.includes('body[data-site-style="classic"]'));
  assert.ok(classic.includes('body[data-site-style="classic"]:not(:has([data-admin-ui]))'));
  assert.ok(tech.includes('body[data-site-style="tech"]:not(:has([data-admin-ui]))'));
  assert.ok(!/canvas\s*\{[^}]*filter:/.test(tech));
});

test('内置科技Logo与经典上传Logo独立，新上传的科技Logo按slug覆盖且文件随仓库交付', () => {
  const classic = '/api/product-images?key=products%2Fclassic.png';
  const customTech = '/api/product-images?key=products%2Ftech.webp';
  for (const slug of ['document-signature', 'stamp-maker', 'handprint-maker', 'video-extractor', 'image-processor', 'c-drive-cleaner']) {
    const tool = { slug, logo: classic };
    assert.equal(logos.toolLogoSource(tool, 'classic'), classic);
    assert.equal(logos.toolLogoSource(tool, 'tech'), `/media/tool-logos/tech/${slug}.webp`);
    assert.equal(logos.toolLogoSource(tool, 'tech', { [slug]: customTech }), customTech);
    assert.equal(logos.toolLogoSource(tool, 'classic', { [slug]: customTech }), classic);
    for (const suffix of ['png','webp']) assert.ok(existsSync(new URL(`../public/media/tool-logos/tech/${slug}.${suffix}`, import.meta.url)));
  }
  assert.equal(logos.toolLogoSource({ slug: 'yxstar-site-tool' }, 'tech'), '/media/home-portal/webmaster.webp');
  assert.equal(logos.toolLogoSource({ slug: 'ai-leads' }, 'tech'), '/media/home-portal/leads-crawler-ai.webp');
  assert.equal(display.validateHomepageDisplay({ ...display.defaultHomepageDisplay(), techToolLogos: { 'stamp-maker': customTech } }), true);
  assert.equal(display.validateHomepageDisplay({ ...display.defaultHomepageDisplay(), techToolLogos: { 'stamp-maker': 'javascript:alert(1)' } }), false);
});

test('科技工具目录显示当前位置导航、玻璃图标和原生功能入口，经典目录继续原布局', () => {
  const Image = ({ src, alt, width, height }) => React.createElement('img', { src, alt, width, height });
  const tool = { ...toolHelpers.aiLeadsPreviewTool, id: 5, slug: 'document-signature', name: '文件签名', logo: '/api/product-images?key=products%2Fold.png' };
  for (const style of ['classic','tech']) {
    const page = load('../components/tool-directory.tsx', {
      '@/components/language-provider': { useI18n: () => ({ t: value => value }) }, 'next/image': Image,
      '../lib/tool-services': toolHelpers, '../lib/homepage-display': display, './catalog-pagination': { CatalogPagination: () => null },
      '../lib/tool-logos': logos, './site-style-context': { useSiteStyle: () => ({ style, techToolLogos: {} }) },
    });
    const html = renderToStaticMarkup(React.createElement(page.ToolDirectory, { tools: [tool], directoryPage: true }));
    assert.equal(html.includes('tool-directory-breadcrumb'), style === 'tech');
    assert.ok(html.includes('href="/tools/document-signature.html"'));
    assert.ok(html.includes(style === 'tech' ? '/media/tool-logos/tech/document-signature.webp' : 'old.png'));
  }
});

test('科技Logo更新只修改JSON独立键，不覆盖已有SEO、首页版本或经典商品Logo', async () => {
  let stored = { ...display.defaultHomepageDisplay(), style: 'classic', seo: { ...display.defaultHomepageSeo(), zh: { title: '已有标题', description: '已有描述', keywords: [] } }, techToolLogos: { 'stamp-maker': '/old.webp' } };
  const writes = [], request = body => new Request('http://localhost/api/admin/tool-logos', { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body) });
  let denied = false;
  const db = { prepare(sql) { let values; return { bind(...args) { values = args; return this; }, async first() { return { config_json: JSON.stringify(stored) }; }, async run() { assert.ok(sql.includes('JSON_SET')); assert.ok(!sql.includes('UPDATE products')); const slug = values[2].split('"')[1]; stored.techToolLogos[slug] = values[3]; writes.push({ sql, values }); } }; } };
  const api = load('../app/api/admin/tool-logos/route.ts', {
    '@/db/mysql-runtime': { env: { DB: { async transaction(fn) { return fn(db); } } } },
    '@/lib/admin-auth': { getAdminContext: async () => denied ? null : {}, hasAdminPermission: (_, permission) => permission === 'tools', adminDenied: () => Response.json({}, { status: 403 }) },
    '@/lib/homepage-display': display, '@/lib/image-request': { requireImageOrigin() {} }, '@/lib/tool-services': toolHelpers,
  });
  const logo = '/api/product-images?key=products%2Fnew.webp';
  assert.equal((await api.POST(request({ slug: 'document-signature', logo }))).status, 200);
  assert.equal(stored.style, 'classic'); assert.equal(stored.seo.zh.title, '已有标题'); assert.equal(stored.techToolLogos['stamp-maker'], '/old.webp'); assert.equal(stored.techToolLogos['document-signature'], logo);
  const count = writes.length;
  for (const body of [{slug:'document-signature',logo:'https://untrusted.test/logo.svg'}, {slug:'../bad',logo}, {slug:'stamp-maker',logo:'javascript:alert(1)'}, '{']) assert.equal((await api.POST(request(body))).status, 400);
  denied = true; assert.equal((await api.POST(request({slug:'stamp-maker',logo}))).status,403); assert.equal(writes.length,count);
});


test('后台科技Logo上传只保存科技覆盖，普通编辑不触发额外Logo写入', async () => {
  const slots = [], sent = []; let cursor = 0, tree;
  const walk = node => Array.isArray(node) ? node.flatMap(walk) : React.isValidElement(node) ? [node, ...walk(node.props.children)] : [];
  const hooks = { ...React, useState(initial) { const i = cursor++; if (!(i in slots)) slots[i] = typeof initial === 'function' ? initial() : initial; return [slots[i], next => { slots[i] = typeof next === 'function' ? next(slots[i]) : next; }]; }, useEffect() {}, useCallback: fn => fn };
  const oldLogo = '/api/product-images?key=products%2Fclassic.png', techLogo = '/api/product-images?key=products%2Fglass.webp';
  const tool = { id: 91, tool_slug:'document-signature',name:'文件在线签名',cover_image:oldLogo,tool_charge_type:'free',status:'active' };
  const component = load('../components/admin-tool-management.tsx', {
    react: hooks, 'next/image': () => null, 'next/link': () => null, '../lib/tool-services':toolHelpers, '../lib/tool-logos':logos,
    './site-style-context': { useSiteStyle: () => ({style:'tech',techToolLogos:{}}) },
    './admin-tool-payment':{ToolPaymentConfig(){}}, './tool-points-editor':{ToolPointsEditor(){}}, './admin-tool-statistics':{ToolStatistics(){}}, './admin-software-publishing':{SoftwarePublishing(){}},
  }, { FormData, Event, window:{dispatchEvent(){}}, fetch: async (url,options) => {
    if (!options?.method) return Response.json({tools:[tool]});
    if (url === '/api/product-images') return Response.json({url:techLogo});
    sent.push({url,body:JSON.parse(options.body)}); return Response.json({id:91,ok:true});
  } });
  const render = () => { cursor = 0; tree = component.ToolManagement({onCreateClose(){}}); };
  const button = label => walk(tree).find(node => node.type === 'button' && node.props.children === label);
  const flush = async () => { await new Promise(resolve => setImmediate(resolve)); render(); };
  render(); slots[0] = [tool]; slots[1] = false; render();
  button('编辑 / 收款配置').props.onClick(); render(); button('保存工具').props.onClick(); await flush();
  assert.equal(sent.length,1); assert.equal(sent[0].body.logo,oldLogo);
  button('编辑 / 收款配置').props.onClick(); render();
  walk(tree).find(node=>node.type === 'input' && node.props.type === 'file').props.onChange({target:{files:[new File(['test'],'logo.webp',{type:'image/webp'})]}}); await flush();
  button('保存工具').props.onClick(); await flush();
  assert.equal(sent[1].url,'/api/admin/tools'); assert.equal(sent[1].body.logo,oldLogo);
  assert.equal(sent[2].url,'/api/admin/tool-logos'); assert.equal(sent[2].body.logo,techLogo);
});
