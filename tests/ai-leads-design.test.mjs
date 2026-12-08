import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import test from 'node:test';
import ts from 'typescript';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import * as design from '../lib/ai-leads-design.ts';
import * as workspaceDesign from '../lib/ai-workspace-design.ts';
import * as leadManagement from '../lib/ai-lead-management.ts';
import * as tools from '../lib/tool-services.ts';
import * as homepage from '../lib/homepage-display.ts';
import * as logos from '../lib/tool-logos.ts';
import * as leadsNavigation from '../lib/ai-leads-navigation.ts';
import * as siteStyles from '../lib/site-style.ts';

const require = createRequire(import.meta.url);
function load(file, mocks = {}, globals = {}) {
  const exports = {}, code = ts.transpileModule(readFileSync(new URL(file, import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText;
  vm.runInNewContext(code, { exports, Response, Request, URL, URLSearchParams, AbortController, Date, console,
    fetch() { throw Error('UI preview must not send collection requests'); },
    ...globals,
    require(name) { if (name in mocks) return mocks[name];
      if (name === 'react-dom') return { createPortal: children => children };
      if (['react', 'react/jsx-runtime', '@heroicons/react/24/outline'].includes(name)) return require(name);
      if (['./ai-workspace-ui', './ai-workspace-data', './ai-workspace-studio', './ai-acquisition-flow', './ai-workspace-leads', './ai-lead-tags'].includes(name)) return load('../components/' + name.slice(2) + '.tsx', mocks, globals);
      if (name === '../lib/ai-lead-management') return leadManagement;
      throw Error(`Unexpected import ${name}`);
    },
  });
  return exports;
}
function elements(tree) { return React.isValidElement(tree) ? [tree, ...React.Children.toArray(tree.props.children).flatMap(elements)] : []; }
const text = tree => React.Children.toArray(tree?.props?.children).map(child => React.isValidElement(child) ? text(child) : String(child)).join('');
const markup = tree => renderToStaticMarkup(tree);
function host(name = 'workspace', locale = 'zh-CN', globals = {}, props = {}) {
  let cursor = 0; const slots = [];
  let timerId = 0; const timers = new Map();
  const timerWindow = { setTimeout(fn, delay) { timers.set(++timerId, { fn, delay }); return timerId; }, clearTimeout(id) { timers.delete(id); }, matchMedia() { return { matches: false }; } };
  let effect, renderingRoot = false;
  const react = { ...React, useId() { cursor++; return 'leads-ui'; }, useEffect(callback) { if (renderingRoot) effect = callback; },
    useRef(value) { const index = cursor++; if (!(index in slots)) slots[index] = { current: value }; return slots[index]; },
    useState(value) { const index = cursor++; if (!(index in slots)) slots[index] = value;
      return [slots[index], next => { slots[index] = typeof next === 'function' ? next(slots[index]) : next; }]; },
  };
  const exported = load(`../components/ai-leads-${name}.tsx`, { react,
    './language-provider': { useI18n: () => ({ locale }) }, '../lib/ai-leads-design': design, '../lib/ai-workspace-design': workspaceDesign,
    '../lib/ai-leads-navigation': leadsNavigation, './account-sign-in-dialog': { AccountSignInDialog: SignInDialog },
    './site-style-context': { useSiteStyle: () => ({ preview: globals.sitePreview }) }, '../lib/site-style': siteStyles }, { window: timerWindow, ...globals });
  const Component = exported[name === 'workspace' ? 'AiLeadsWorkspace' : 'AiLeadsLanding'];
  return { render() { cursor = 0; renderingRoot = true; try { return Component(props); } finally { renderingRoot = false; } }, mountEffect() { return effect?.(); }, setLocale(next) { locale = next; }, timers,
    tick() { const cleanup = effect?.(); const pending = [...timers.entries()][0]; if (pending) { timers.delete(pending[0]); pending[1].fn(); } cleanup?.(); },
    finishPreview() { let tree; for (let stage = 0; stage < 4; stage++) { this.tick(); tree = this.render(); } return tree; },
  };
}
function SignInDialog() { return null; }
function studioHost(name, props = {}, locale = 'zh-CN') {
  const slots = []; let cursor = 0;
  const react = { ...React, useId: () => 'studio', useEffect() {},
    useState(initial) { const i = cursor++; if (!(i in slots)) slots[i] = initial; return [slots[i], value => { slots[i] = typeof value === 'function' ? value(slots[i]) : value; }]; },
    useRef(initial) { const i = cursor++; if (!(i in slots)) slots[i] = { current: initial }; return slots[i]; },
  };
  const component = load('../components/ai-workspace-studio.tsx', { react, './language-provider': { useI18n: () => ({ locale }) }, '../lib/ai-workspace-design': workspaceDesign })[name];
  return { render() { cursor = 0; return component(props); } };
}
class LeadUiNode {
  constructor(rect = { top:250, bottom:280, left:1080, right:1200 }) { this.rect = rect; this.isConnected = true; this.children = new Set(); this.focused = false; }
  contains(node) { return node === this || this.children.has(node); }
  focus() { this.focused = true; }
  getBoundingClientRect() { return this.rect; }
  querySelector() { return this.firstInput; }
}
function leadPanelHost(initialRecords, locale = 'zh-CN') {
  const slots = [], updates = [], conversions = [], tasks = []; let cursor = 0, records = structuredClone(initialRecords), effect, cleanup;
  const docEvents = new Map(), windowEvents = new Map();
  const surface = events => ({ addEventListener(type, callback) { if (!events.has(type)) events.set(type, new Set()); events.get(type).add(callback); }, removeEventListener(type, callback) { events.get(type)?.delete(callback); } });
  const uiWindow = { innerWidth:1280, innerHeight:900, ...surface(windowEvents) }, uiDocument = { body:{}, ...surface(docEvents) };
  const react = { ...React, useId: () => 'lead-panel', useEffect(callback) { effect = callback; },
    useState(initial) { const i = cursor++; if (!(i in slots)) slots[i] = initial; return [slots[i], value => { slots[i] = typeof value === 'function' ? value(slots[i]) : value; }]; },
    useRef(initial) { const i = cursor++; if (!(i in slots)) slots[i] = { current: initial }; return slots[i]; },
  };
  const component = load('../components/ai-workspace-leads.tsx', { react, './language-provider': { useI18n: () => ({ locale }) }, '../lib/ai-leads-design': design }, { document:uiDocument, window:uiWindow, Node:LeadUiNode }).WorkspaceLeadsPanel;
  return { records: () => records, updates, conversions, tasks, uiWindow,
    runEffect() { cleanup?.(); cleanup = effect?.(); }, dispose() { cleanup?.(); cleanup = undefined; },
    listeners: () => [...docEvents.values(), ...windowEvents.values()].reduce((sum, values) => sum + values.size, 0),
    dispatchDocument(type, event) { for (const callback of docEvents.get(type) || []) callback({ type, ...event }); },
    dispatchWindow(type, event) { for (const callback of windowEvents.get(type) || []) callback({ type, ...event }); },
    render() { cursor = 0; return component({ records, onUpdate(record) { updates.push(record); records = records.map(value => value.id === record.id ? record : value); }, onConvert(record) { conversions.push(record.id); records = records.map(value => value.id === record.id ? { ...record, status: 'converted' } : value); }, onOpenTask: id => tasks.push(id) }); }
  };
}
function openLeadFields(h, tree, button = new LeadUiNode()) {
  elements(tree).find(node => node.props.className === 'lm-fields-trigger').props.onClick({ currentTarget:button });
  return h.render();
}
function tagEditorHost(locale = 'zh-CN') {
  const slots = []; let cursor = 0, tags = [];
  const react = { ...React, useId: () => 'tag-editor', useState(initial) { const i = cursor++; if (!(i in slots)) slots[i] = initial; return [slots[i], value => { slots[i] = typeof value === 'function' ? value(slots[i]) : value; }]; } };
  const component = load('../components/ai-lead-tags.tsx', { react, './language-provider': { useI18n: () => ({ locale }) } }).LeadTagsEditor;
  return { tags: () => tags, render() { cursor = 0; return component({ tags, onChange(next) { tags = next; } }); } };
}
function customerPanelHost(initialRecords, locale = 'zh-CN') {
  const slots = []; let cursor = 0, records = structuredClone(initialRecords);
  const react = { ...React, useId: () => 'customer-panel', useState(initial) { const i = cursor++; if (!(i in slots)) slots[i] = initial; return [slots[i], value => { slots[i] = typeof value === 'function' ? value(slots[i]) : value; }]; } };
  const wrapper = load('../components/ai-workspace-data.tsx', { react, './language-provider': { useI18n: () => ({ locale }) }, '../lib/ai-workspace-design': workspaceDesign, '../lib/ai-leads-design': design }).WorkspaceDataPanel;
  return { records: () => records, render() { cursor = 0; const entry = wrapper({ kind: 'customers', records, onUpdate(record) { records = records.map(value => value.id === record.id ? record : value); } }); return entry.type(entry.props); } };
}
const workspaceFile = (scene, locale = 'zh-CN') => scene + '-' + (locale === 'en' ? 'en' : 'zh') + '.webp';
const imageFile = (scene, locale = 'zh-CN') => scene + (locale === 'en' ? '' : '-zh') + '.webp';
const findButton = (tree, label) => elements(tree).find(node => node.type === 'button' && text(node) === label);
function openTaskStrategies(h, tree, locale = 'zh-CN') {
  elements(tree).find(node => node.props.role === 'tab' && node.props['data-sidebar-section'] === 'data').props.onClick();
  tree = h.render();
  elements(tree).find(node => node.type === 'button' && node.props['aria-label'] === (locale === 'en' ? 'My AI tasks' : '我的AI任务')).props.onClick();
  return h.render();
}
const change = (tree, name, value) => elements(tree).find(node => ['input', 'textarea'].includes(node.type) && node.props.name === name).props.onChange({ target: { value } });
const submit = tree => elements(tree).find(node => node.type === 'form').props.onSubmit({ preventDefault() {} });
const selectFocusProduct = (tree, value) => elements(tree).find(node => node.type === 'select' && node.props.name === 'focusProduct').props.onChange({ target: { value } });
const openFocusManagement = tree => elements(tree).find(node => node.type === 'button' && node.props.className === 'al-focus-manage').props.onClick();
function addFocusProduct(h, tree, name, locale = 'zh-CN') {
  findButton(tree, locale === 'en' ? 'Add an interest' : '添加我的关注').props.onClick(); tree = h.render();
  change(tree, 'focusName', name); tree = h.render();
  findButton(tree, locale === 'en' ? 'Save interest' : '保存关注').props.onClick();
  return h.render();
}

test('站长工具统一识别旧标识与运营名称，兼容已有页面地址和内置入口', () => {
  for (const slug of tools.siteAnalysisSlugs) { assert.equal(tools.isWebsiteAnalysis(slug), true); assert.equal(tools.builtInToolEntry(slug), `/tools/${slug}.html`); }
  assert.equal(tools.isWebsiteAnalysis('custom-tool', ' 站长运营工具 '), true);
  assert.equal(tools.builtInToolEntry('custom-tool', '站长运营工具'), '/tools/custom-tool.html');
  assert.equal(tools.builtInToolEntry('other'), '');
  assert.equal(tools.mapTool({ tool_slug: 'yxstar-site-tool', name: '站长运营工具', tool_charge_type: 'free' }).entryConfigured, true);
});

test('获客目录和导航共用同一个宣传入口，预览入口无真实商品或积分配置', async () => {
  assert.equal(tools.toolPagePath('ai-leads'), '/ai-leads'); assert.equal(tools.builtInToolEntry('ai-leads'), '/ai-leads');
  assert.equal(tools.aiLeadsPreviewTool.chargeType, 'free'); assert.equal(tools.aiLeadsPreviewTool.id, 0);
  const data = load('../lib/tool-service-data.ts', { '@/db/mysql-runtime': { env: { DB: { prepare() { throw Error('Preview entry must not read a product'); } } } },
    './tool-services': tools, './tool-module-pricing': {}, './tool-entry-settings': {}, './tool-entries': {} });
  assert.equal(await data.getPublishedTool('ai-leads'), tools.aiLeadsPreviewTool);
  const forbidden = () => { throw Error('Preview entry must not use accounts, billing or database'); };
  const access = load('../app/api/tools/access/route.ts', { '@/db/mysql-runtime': { env: { DB: { prepare: forbidden } } }, '@/db/setup': { getVerifiedSessionPhone: forbidden },
    '@/lib/tool-services': tools, '@/lib/tool-entitlements': {}, '@/lib/points-service': {}, '@/lib/tool-points-usage': {}, '@/lib/tool-module-pricing': {} });
  const response = await access.GET(new Request('https://www.yxstar.shop/api/tools/access?slug=ai-leads'));
  assert.equal(response.status, 200); assert.deepEqual(await response.json(), { entryUrl: '/ai-leads', preview: true });
});

test('目录预览卡片提供原生导航及预览标识，不向真实工具统计上报虚拟商品', () => {
  const directory = load('../components/tool-directory.tsx', { '@/components/language-provider': { useI18n: () => ({ t: text => text }) },
    'next/image': props => { const attributes = { ...props }; delete attributes.unoptimized; return React.createElement('img', attributes); }, '../lib/tool-services': tools,
    '../lib/homepage-display': homepage, '../lib/tool-logos': logos, './site-style-context': { useSiteStyle: () => ({ style: 'classic' }) }, './catalog-pagination': { CatalogPagination: () => null } });
  const html = markup(React.createElement(directory.ToolDirectory, { tools: [tools.aiLeadsPreviewTool] }));
  assert.ok(html.includes('href="/ai-leads"')); assert.ok(!html.includes('href="/ai-leads/workspace"')); assert.ok(html.includes('界面预览')); assert.ok(html.includes('/tool-icons/ai-leads.svg'));
  assert.ok(!html.includes('data-tool-entry='));
});

test('站长按名称识别的自定义旧入口也返回内置地址，不依赖未配置的外部网址', async () => {
  const access = load('../app/api/tools/access/route.ts', { '@/db/mysql-runtime': { env: { DB: { prepare(sql) {
    assert.ok(sql.startsWith('SELECT')); return { bind() { return this; }, async first() { return { id: 50, name: '站长运营工具', tool_charge_type: 'free', tool_url: '' }; } };
  } } } }, '@/db/setup': {}, '@/lib/tool-services': tools, '@/lib/tool-entitlements': {}, '@/lib/points-service': {}, '@/lib/tool-points-usage': {}, '@/lib/tool-module-pricing': {} });
  const response = await access.GET(new Request('https://www.yxstar.shop/api/tools/access?slug=custom-site-service'));
  assert.equal(response.status, 200); assert.equal((await response.json()).entryUrl, '/tools/custom-site-service.html');
});

test('宣传页中英文展示15个平台，海外筛选包含Amazon、eBay及Instagram', () => {
  for (const locale of ['zh-CN','en']) {
    const h=host('landing',locale);let tree=h.render(),html=markup(tree);
    for(const name of ['Facebook','LinkedIn','Instagram','YouTube','TikTok','WhatsApp','Amazon','eBay','Email']) assert.ok(html.includes(name));
    const allPlatforms=elements(tree).find(node=>node.props.className==='al-platform-showcase');
    assert.equal(elements(allPlatforms).filter(node=>node.type==='article').length,15);
    for(const key of ['social','marketing','website']) assert.ok(html.includes('/ai-leads/workspace?agent='+key));
    assert.ok(elements(tree).filter(node=>node.type==='a'&&node.props.href==='/ai-leads/workspace').length>=3);
    assert.ok(html.includes(locale==='en'?'AI calling':'AI电话'));
    assert.ok(html.includes(locale==='en'?'not enabled':'尚未开放'));
    findButton(tree,locale==='en'?'International':'海外').props.onClick();tree=h.render();
    const list=elements(tree).find(node=>node.props.className==='al-platform-showcase');
    assert.equal(elements(list).filter(node=>node.type==='article').length,10);
    for(const name of ['Instagram','Amazon','eBay']) assert.ok(markup(list).includes(name));
    assert.ok(!markup(list).includes(locale==='en'?'Douyin':'抖音'));
    findButton(tree,locale==='en'?'China':'国内').props.onClick();tree=h.render();
    const domestic=markup(elements(tree).find(node=>node.props.className==='al-platform-showcase'));
    assert.ok(!domestic.includes('Amazon'));assert.ok(!domestic.includes('eBay'));
    findButton(tree,locale==='en'?'All':'全部').props.onClick();tree=h.render();
    assert.equal(elements(elements(tree).find(node=>node.props.className==='al-platform-showcase')).filter(node=>node.type==='article').length,15);
  }
});

test('宣传页使用真实界面截图及本地品牌素材，不增加第二套导航或概念图', () => {
  for(const locale of ['zh-CN','en']) {
    const tree=host('landing',locale).render(),html=markup(tree);
    assert.ok(html.includes('al-site al-landing al-growth-landing'));assert.ok(!html.includes('<svg'));
    assert.equal(elements(tree).filter(node=>node.type==='nav').length,0);
    const shots=(html.match(/<img\b[^>]*>/g)||[]).filter(tag=>tag.includes('/media/ai-leads/workspace/'));
    assert.equal(shots.length,6);assert.ok(shots[0].includes(workspaceFile('prospecting',locale)));assert.equal(shots.filter(tag=>tag.includes('fetchPriority="low"')||tag.includes('fetchpriority="low"')).length,4);
    assert.match(shots[0],/loading="eager"/);assert.match(shots[0],/fetchpriority="high"/i);assert.match(shots[0],/-small\.webp(?:\?v=\d+)? 720w/);
    assert.ok(html.includes('id="capabilities"'));assert.ok(html.includes('/media/platform-brands/instagram.png'));
    assert.ok(html.includes(locale==='en'?'Real interface':'实际界面截图'));
    assert.ok(!html.includes('keyword-discovery'));assert.ok(!html.includes('AI-generated feature concepts'));
    assert.ok(markup(elements(tree).find(node=>node.props['aria-labelledby']==='al-profiles-title')).includes(workspaceFile('customers',locale)));
  }
});

test('三组中英文功能位图及响应式版本为真实WebP文件，生成来源与提示词可追溯', () => {
  const manifest = JSON.parse(readFileSync(new URL('../public/media/ai-leads/assets.json', import.meta.url), 'utf8'));
  assert.equal(manifest.assets.length, 12); assert.equal(new Set(manifest.assets.map(asset => asset.scene)).size, 3);
  assert.deepEqual([...new Set(manifest.assets.map(asset => asset.locale))].sort(), ['en', 'zh-CN']);
  assert.equal(manifest.generator, 'Built-in image_gen');
  const provenance = readFileSync(new URL('../public/media/ai-leads/ASSETS.md', import.meta.url), 'utf8');
  let total = 0;
  for (const asset of manifest.assets) {
    assert.match(asset.file, /^[a-z-]+\.webp$/); assert.ok(provenance.includes(asset.scene));
    const bytes = readFileSync(new URL('../public/media/ai-leads/' + asset.file, import.meta.url));
    assert.equal(bytes.toString('ascii', 0, 4), 'RIFF'); assert.equal(bytes.toString('ascii', 8, 12), 'WEBP');
    assert.equal(bytes.length, asset.bytes); assert.equal(createHash('sha256').update(bytes).digest('hex'), asset.sha256);
    assert.ok(asset.width >= 900 && asset.height >= 600); total += bytes.length;
  }
  for (const scene of ['keyword-discovery', 'precision-analysis', 'lead-profiles']) {
    for (const locale of ['zh-CN', 'en']) {
      const variants = manifest.assets.filter(asset => asset.scene === scene && asset.locale === locale);
      assert.equal(variants.length, 2); assert.deepEqual(variants.map(asset => asset.width).sort((a,b) => a-b), [900,1536]);
      assert.ok(variants.some(asset => asset.file === imageFile(scene, locale)));
    }
  }
  assert.ok(total < 2000000, 'both language sets and responsive versions together should stay below 2MB');
});

test('语言切换同步真实截图和srcSet，不重置用户当前浏览的功能页', () => {
  const h=host('landing');let tree=h.render();
  elements(tree).find(node=>node.type==='button'&&node.props['aria-label']==='完整客户画像与统一管理').props.onClick();
  for(const locale of ['zh-CN','en','zh-CN']) {
    h.setLocale(locale);tree=h.render();
    const shots=(markup(tree).match(/<img\b[^>]*>/g)||[]).filter(tag=>tag.includes('/media/ai-leads/workspace/'));
    assert.equal(shots.length,6);for(const shot of shots) {assert.ok(shot.includes('-'+(locale==='en'?'en':'zh')+'.webp'));assert.match(shot,/-small\.webp(?:\?v=\d+)? 720w/);}
    const current=elements(tree).find(node=>node.type==='figure'&&node.props.hidden===false);
    assert.ok(markup(current).includes(workspaceFile('customers',locale)));
  }
});

test('五组实际界面可手动切换、回绕与暂停，不打断用户浏览', () => {
  for(const locale of ['zh-CN','en']) {
    const h=host('landing',locale),current=tree=>elements(tree).find(node=>node.type==='figure'&&node.props.hidden===false);
    const arrow=(tree,label)=>elements(tree).find(node=>node.type==='button'&&node.props['aria-label']===label);
    let tree=h.render();assert.ok(markup(current(tree)).includes(workspaceFile('prospecting',locale)));
    arrow(tree,locale==='en'?'Previous scene':'上一张').props.onClick();tree=h.render();
    assert.ok(markup(current(tree)).includes(workspaceFile('customers',locale)));assert.ok(findButton(tree,locale==='en'?'Play':'播放'));
    arrow(tree,locale==='en'?'Next scene':'下一张').props.onClick();tree=h.render();assert.ok(markup(current(tree)).includes(workspaceFile('prospecting',locale)));
    arrow(tree,locale==='en'?'AI marketing orchestration':'AI自动化营销编排').props.onClick();tree=h.render();assert.ok(markup(current(tree)).includes(workspaceFile('marketing',locale)));
  }
});

test('自动轮播六秒切换，悬停、焦点、隐藏页面和减少动态效果均暂停，卸载清理定时器', () => {
  const timers = new Map(), listeners = {}, motionListeners = {};
  let sequence = 0;
  const media = { matches: false, addEventListener(name, fn) { motionListeners[name] = fn; }, removeEventListener(name) { delete motionListeners[name]; } };
  const doc = { hidden: false, addEventListener(name, fn) { listeners[name] = fn; }, removeEventListener(name) { delete listeners[name]; } };
  const h = host('landing', 'zh-CN', { window: { matchMedia: () => media }, document: doc,
    setInterval(fn, delay) { assert.equal(delay, 6000); const id = ++sequence; timers.set(id, fn); return id; }, clearInterval(id) { timers.delete(id); } });
  let tree = h.render(), cleanup = h.mountEffect(); assert.equal(timers.size, 1);
  [...timers.values()][0](); tree = h.render();
  assert.ok(markup(elements(tree).find(node => node.type === 'figure' && node.props.hidden === false)).includes(workspaceFile('social')));
  doc.hidden = true; listeners.visibilitychange(); assert.equal(timers.size, 0);
  doc.hidden = false; listeners.visibilitychange(); assert.equal(timers.size, 1);
  media.matches = true; motionListeners.change(); assert.equal(timers.size, 0);
  media.matches = false; motionListeners.change(); assert.equal(timers.size, 1);
  const carousel = () => elements(tree).find(node => node.props.className === 'al-launch-carousel');
  carousel().props.onMouseEnter(); cleanup(); tree = h.render(); assert.equal(h.mountEffect(), undefined); assert.equal(timers.size, 0);
  carousel().props.onMouseLeave(); tree = h.render(); cleanup = h.mountEffect(); assert.equal(timers.size, 1);
  carousel().props.onFocusCapture(); cleanup(); tree = h.render(); assert.equal(h.mountEffect(), undefined); assert.equal(timers.size, 0);
  carousel().props.onBlurCapture({ currentTarget: { contains: () => false }, relatedTarget: null }); tree = h.render(); cleanup = h.mountEffect(); assert.equal(timers.size, 1);
  cleanup(); assert.equal(timers.size, 0); assert.deepEqual(Object.keys(listeners), []); assert.deepEqual(Object.keys(motionListeners), []);
});

test('任务配置保存在任务记录详情，创建页不展示线索，示例线索统一进入线索管理', () => {
  for (const locale of ['zh-CN', 'en']) {
    const h = host('workspace', locale); let tree = h.render();
    const title = (zh, en) => locale === 'en' ? en : zh;
    const field = name => elements(tree).find(node => node.props.name === 'fields' && node.props.value === name);
    const dataPanel = () => elements(tree).find(node => node.props.kind === 'leads');
    assert.equal(field('avatar').props.checked, true); assert.equal(field('name').props.checked, true);
    const initialLeads = dataPanel().props.records.length;
    submit(tree); tree = h.render(); assert.ok(flow(tree).props.issues[0]);
    change(tree, 'keyword', '眼科设备\n寻找海外代理商'); tree = h.render();
    elements(tree).find(node => node.type === 'select' && node.props.name === 'quantity').props.onChange({ target: { value: '100' } }); tree = h.render(); tree = addFocusProduct(h, tree, '海外代理商', locale);
    for (const name of ['accountId', 'phone', 'bio', 'email']) { field(name).props.onChange(); tree = h.render(); }
    submit(tree); tree = h.render();
    assert.equal(dataPanel().props.records.length, initialLeads);
    tree = h.finishPreview();
    assert.ok(!elements(tree).some(node => ['al-panel al-results', 'al-panel al-profile'].includes(node.props.className)));
    assert.ok(!markup(tree).includes('Sample lead preview')); assert.ok(!markup(tree).includes('线索结果预览'));
    assert.equal(dataPanel().props.records.length, initialLeads + 3);
    assert.equal(dataPanel().props.records.filter(record => record.id.startsWith('preview-')).length, 3);
    const completedFlow = markup(flow(tree)); assert.ok(!completedFlow.includes('href="#'));
    assert.ok(completedFlow.includes(title('查看任务记录', 'View task records')));
    flow(tree).props.onOpenTasks(); tree = h.render();
    assert.ok(markup(tree).includes(title('任务记录列表', 'Task records')));
    assert.ok(markup(tree).includes(title('100 条 / 次', '100 leads per collection')));
    findButton(tree, title('查看详情', 'View details')).props.onClick(); tree = h.render();
    const details = elements(tree).find(node => node.props.className === 'al-panel al-task-detail');
    assert.ok(details); assert.ok(text(details).includes('眼科设备\n寻找海外代理商'));
    assert.ok(text(details).includes('海外代理商')); assert.ok(text(details).includes(title('演示完成', 'Demo completed')));
    assert.ok(text(details).includes(title('3 条演示线索', '3 sample leads')));
    for (const f of design.acquisitionFields) assert.ok(text(details).includes(locale === 'en' ? f.en : f.zh));
    assert.equal(elements(details).filter(node => node.type === 'table').length, 0);
    findButton(tree, title('返回任务记录', 'Back to task records')).props.onClick(); tree = h.render();
    assert.equal(elements(tree).filter(node => node.type === 'article' && node.props['data-task-id']).length, 1);
    findButton(tree, title('查看详情', 'View details')).props.onClick(); tree = h.render();
    findButton(tree, title('查看线索管理', 'Open Lead management')).props.onClick(); tree = h.render();
    assert.equal(elements(tree).find(node => node.type === 'main').props['data-workspace-view'], 'leads');
    assert.equal(dataPanel().props.records.length, initialLeads + 3);
    tree = openTaskStrategies(h, tree, locale);
    findButton(tree, title('载入策略', 'Load strategy')).props.onClick(); tree = h.render();
    assert.equal(elements(tree).find(node => node.props.name === 'keyword').props.value, '眼科设备\n寻找海外代理商');
    assert.equal(flow(tree).props.stage, null); assert.equal(dataPanel().props.records.length, initialLeads + 3);
    assert.equal(elements(host().render()).find(node => node.props.kind === 'leads').props.records.length, initialLeads);
  }
});

test('平台与精度条件校验保留，任务详情仅显示保存时选择的字段', () => {
  const h = host(); let tree = h.render(); change(tree, 'keyword', '电动车'); tree = h.render();
  findButton(tree, '清空选择').props.onClick(); tree = h.render(); submit(tree); tree = h.render(); assert.ok(markup(tree).includes('请至少选择一个平台。'));
  elements(tree).find(node => node.props.name === 'platforms' && node.props.value === 'jd').props.onChange(); tree = h.render();
  for (const name of ['avatar', 'name']) { elements(tree).find(node => node.props.name === 'fields' && node.props.value === name).props.onChange(); tree = h.render(); }
  submit(tree); tree = h.render(); assert.ok(markup(tree).includes('请至少选择一个展示字段。'));
  elements(tree).find(node => node.props.name === 'fields' && node.props.value === 'email').props.onChange(); tree = h.render(); submit(tree); tree = h.render(); tree = h.finishPreview();
  tree = openTaskStrategies(h, tree); findButton(tree, '查看详情').props.onClick(); tree = h.render();
  const grid = elements(tree).find(node => node.props.className === 'al-task-detail-grid');
  const precision = React.Children.toArray(grid.props.children).find(node => elements(node).some(child => child.type === 'dt' && text(child) === '线索挖掘-精度配置'));
  assert.equal(text(precision), '线索挖掘-精度配置邮箱');
});
test('任务详情按记录保留完整配置与执行时间段，修改新任务不会覆盖历史详情', () => {
  const h = host(); let tree = h.render();
  const prompt = '第一份任务\n' + '筛选渠道客户'.repeat(400);
  change(tree, 'keyword', prompt); tree = h.render();
  elements(tree).find(node => node.props.name === 'execution' && node.props.value === 'daily').props.onChange(); tree = h.render();
  change(tree, 'startTime', '21:30'); tree = h.render(); change(tree, 'endTime', '03:15'); tree = h.render();
  submit(tree); tree = h.render(); tree = h.finishPreview();
  change(tree, 'keyword', '第二份任务'); tree = h.render();
  elements(tree).find(node => node.props.name === 'execution' && node.props.value === 'immediate').props.onChange(); tree = h.render();
  submit(tree); tree = h.render(); tree = h.finishPreview();
  tree = openTaskStrategies(h, tree);
  const rows = elements(tree).filter(node => node.type === 'article' && node.props['data-task-id']);
  assert.equal(rows.length, 2);
  findButton(rows.find(node => node.props['data-task-id'] === 1), '查看详情').props.onClick(); tree = h.render();
  let details = elements(tree).find(node => node.props.className === 'al-panel al-task-detail');
  assert.ok(text(details).includes(prompt)); assert.ok(text(details).includes('21:30')); assert.ok(text(details).includes('03:15'));
  assert.ok(!text(details).includes('第二份任务'));
  findButton(tree, '返回任务记录').props.onClick(); tree = h.render();
  findButton(elements(tree).find(node => node.type === 'article' && node.props['data-task-id'] === 2), '查看详情').props.onClick(); tree = h.render();
  details = elements(tree).find(node => node.props.className === 'al-panel al-task-detail');
  assert.ok(text(details).includes('第二份任务')); assert.ok(text(details).includes('立即执行')); assert.ok(!text(details).includes('21:30'));
  findButton(tree, '载入策略').props.onClick(); tree = h.render();
  assert.equal(elements(tree).find(node => node.props.name === 'keyword').props.value, '第二份任务');
  assert.equal(flow(tree).props.stage, null);
});

test('关注产品下拉追加勾选名称，新增时校验并自动入选，重复名称不重复添加且可取消重选', () => {
  const h = host(); let tree = h.render();
  const footer = elements(tree).find(node => node.props.className === 'ag-sidebar-footer');
  assert.equal(text(footer), '返回产品介绍');
  assert.ok(!elements(tree).some(node => node.props.name === 'marketing'));
  assert.ok(!markup(tree).includes('补充营销内容')); assert.ok(!markup(tree).includes('未补充营销方向时'));
  const choices = () => elements(elements(tree).find(node => node.props.name === 'focusProduct')).filter(node => node.type === 'option');
  const selected = () => elements(tree).filter(node => node.props.name === 'focusProducts');
  assert.equal(selected().length, 0);
  selectFocusProduct(tree, 'ophthalmic'); tree = h.render();
  assert.equal(selected().length, 1); assert.equal(selected()[0].props.checked, true);
  assert.equal(choices().find(node => node.props.value === 'ophthalmic').props.disabled, true);
  tree = addFocusProduct(h, tree, '   '); assert.ok(markup(tree).includes('请输入1至60字的关注名称。'));
  change(tree, 'focusName', '  海外医疗 / 渠道采购  '); tree = h.render(); findButton(tree, '保存关注').props.onClick(); tree = h.render();
  const added = choices().find(node => text(node) === '海外医疗 / 渠道采购');
  assert.ok(added); assert.equal(selected().length, 2); assert.equal(added.props.disabled, true);
  assert.ok(!elements(tree).some(node => node.props.name === 'focusName'));
  assert.equal(flow(tree).props.stage, null, 'saving an interest does not execute a task');
  tree = addFocusProduct(h, tree, '海外医疗 / 渠道采购'); assert.equal(choices().length, 6); assert.equal(selected().length, 2);
  selected().find(node => node.props.value === added.props.value).props.onChange(); tree = h.render();
  assert.equal(selected().length, 1); assert.equal(choices().find(node => node.props.value === added.props.value).props.disabled, false);
  selectFocusProduct(tree, added.props.value); tree = h.render(); assert.equal(selected().length, 2);
  tree = addFocusProduct(h, tree, 'OPHTHALMIC EQUIPMENT'); assert.equal(choices().length, 6); assert.equal(selected().length, 2);
  findButton(tree, '添加我的关注').props.onClick(); tree = h.render(); change(tree, 'focusName', '不保存的名称'); tree = h.render();
  findButton(tree, '取消').props.onClick(); tree = h.render(); assert.ok(!markup(tree).includes('不保存的名称')); assert.equal(choices().length, 6);
});

test('关注产品切换语言保留选择，自定义原文不被翻译，任务快照恢复各个关注项', () => {
  const h = host(); let tree = h.render(); selectFocusProduct(tree, 'distributors'); tree = h.render();
  tree = addFocusProduct(h, tree, '医疗设备 / 跨境代理');
  h.setLocale('en'); tree = h.render();
  const selectedText = () => elements(tree).filter(node => node.props.className === 'al-focus-chip').map(text);
  assert.deepEqual(selectedText(), ['Agents / distributors', '医疗设备 / 跨境代理']);
  assert.ok(!markup(tree).includes('设计预览'));
  change(tree, 'keyword', '医疗设备'); tree = h.render(); submit(tree); tree = h.render(); tree = h.finishPreview();
  const snapshot = flow(tree).props.preview;
  assert.equal(snapshot.focusProducts.length, 2); assert.equal(snapshot.marketing, 'Agents / distributors / 医疗设备 / 跨境代理');
  for (const node of elements(tree).filter(node => node.props.name === 'focusProducts')) node.props.onChange();
  tree = h.render(); assert.equal(selectedText().length, 0);
  tree = openTaskStrategies(h, tree, 'en'); findButton(tree, 'Load strategy').props.onClick(); tree = h.render();
  assert.deepEqual(selectedText(), ['Agents / distributors', '医疗设备 / 跨境代理']);
  assert.equal(flow(tree).props.stage, null);
  assert.equal(snapshot.focusProducts.length, 2);
  h.setLocale('zh-CN'); tree = h.render(); assert.deepEqual(selectedText(), ['代理商／经销商', '医疗设备 / 跨境代理']);
  assert.equal(elements(tree).filter(node => node.type === 'option' && text(node) === '医疗设备 / 跨境代理').length, 1);
});

test('关注管理删除条目时同步清理下拉和已选项，撤销恢复原顺序与勾选状态', () => {
  for (const locale of ['zh-CN', 'en']) {
    const h = host('workspace', locale); let tree = h.render(); selectFocusProduct(tree, 'ophthalmic'); tree = h.render();
    tree = addFocusProduct(h, tree, '测试关注', locale);
    const selectedIds = () => elements(tree).filter(node => node.props.name === 'focusProducts').map(node => node.props.value);
    const originalIds = selectedIds();
    openFocusManagement(tree); tree = h.render();
    const deletion = () => elements(tree).find(node => node.type === 'button' && node.props['aria-label'] === (locale === 'en' ? 'Delete interest 测试关注' : '删除关注 测试关注'));
    assert.ok(elements(tree).some(node => node.type === 'h2' && text(node) === (locale === 'en' ? 'Manage my interests' : '管理我的关注')));
    deletion().props.onClick(); tree = h.render();
    assert.ok(!elements(tree).some(node => node.type === 'option' && text(node) === '测试关注'));
    assert.deepEqual(selectedIds(), ['ophthalmic']); assert.equal(flow(tree).props.draft.marketing, locale === 'en' ? 'Ophthalmic equipment' : '眼科设备');
    findButton(tree, locale === 'en' ? 'Undo' : '撤销').props.onClick(); tree = h.render(); assert.deepEqual(selectedIds(), originalIds);
    deletion().props.onClick(); tree = h.render(); findButton(tree, locale === 'en' ? 'Done' : '完成').props.onClick(); tree = h.render();
    assert.ok(!elements(tree).some(node => node.type === 'dialog')); assert.equal(selectedIds().length, 1);
    assert.ok(!elements(tree).some(node => node.type === 'option' && text(node) === '测试关注'));
  }
});

test('删除关注后新增项目不复用旧任务中的标识，载入旧策略仍恢复正确名称', () => {
  const h = host(); let tree = h.render(); tree = addFocusProduct(h, tree, '产品 A'); tree = addFocusProduct(h, tree, '产品 B');
  change(tree, 'keyword', '产品关键词'); tree = h.render(); submit(tree); tree = h.render(); tree = h.finishPreview();
  const snapshot = flow(tree).props.preview, oldId = snapshot.focusProducts[0].id;
  openFocusManagement(tree); tree = h.render();
  elements(tree).find(node => node.type === 'button' && node.props['aria-label'] === '删除关注 产品 A').props.onClick(); tree = h.render();
  findButton(tree, '完成').props.onClick(); tree = h.render(); tree = addFocusProduct(h, tree, '产品 C');
  const next = elements(tree).find(node => node.type === 'option' && text(node) === '产品 C'); assert.notEqual(next.props.value, oldId);
  assert.deepEqual(Array.from(snapshot.focusProducts, item => item.zh), ['产品 A', '产品 B']);
  tree = openTaskStrategies(h, tree); findButton(tree, '载入策略').props.onClick(); tree = h.render();
  assert.deepEqual(elements(tree).filter(node => node.props.className === 'al-focus-chip').map(text), ['产品 A', '产品 B']);
  const options = elements(elements(tree).find(node => node.props.name === 'focusProduct')).filter(node => node.type === 'option' && node.props.value?.startsWith('custom-focus-'));
  assert.equal(options.length, 3); assert.equal(new Set(options.map(node => node.props.value)).size, 3);
});

test('所有关注都可删除，列表清空仍保留管理入口并可撤销或重新添加', () => {
  const h = host('workspace', 'en'); let tree = h.render();
  for (const product of design.acquisitionFocusProducts) { selectFocusProduct(tree, product.id); tree = h.render(); }
  openFocusManagement(tree); tree = h.render();
  for (const product of design.acquisitionFocusProducts) {
    elements(tree).find(node => node.type === 'button' && node.props['aria-label'] === 'Delete interest ' + product.en).props.onClick(); tree = h.render();
  }
  assert.ok(markup(tree).includes('No products of interest'));
  assert.equal(elements(tree).filter(node => node.props.name === 'focusProducts').length, 0);
  const picker = elements(tree).find(node => node.props.name === 'focusProduct');
  assert.equal(elements(picker).filter(node => node.type === 'option' && node.props.value).length, 0);
  assert.ok(elements(tree).some(node => node.type === 'button' && node.props.className === 'al-focus-manage'));
  findButton(tree, 'Undo').props.onClick(); tree = h.render(); assert.equal(elements(tree).filter(node => node.props.name === 'focusProducts').length, 1);
  findButton(tree, 'Done').props.onClick(); tree = h.render(); tree = addFocusProduct(h, tree, 'New interest', 'en');
  assert.ok(elements(tree).some(node => node.type === 'option' && text(node) === 'New interest'));
});

test('新增关注支持回车保存和Esc取消，中文输入法确认候选字时不提前保存', () => {
  const h = host(); let tree = h.render(); findButton(tree, '添加我的关注').props.onClick(); tree = h.render();
  change(tree, 'focusName', '新能源设备'); tree = h.render();
  let prevented = 0;
  const key = (value, composing = false) => elements(tree).find(node => node.props.name === 'focusName').props.onKeyDown({ key: value, nativeEvent: { isComposing: composing }, preventDefault() { prevented++; } });
  key('Enter', true); tree = h.render(); assert.equal(prevented, 0); assert.ok(elements(tree).some(node => node.props.name === 'focusName'));
  key('Enter'); tree = h.render(); assert.equal(prevented, 1); assert.ok(elements(tree).some(node => node.props.name === 'focusProducts' && node.props.checked));
  assert.ok(!elements(tree).some(node => node.props.name === 'focusName')); assert.equal(flow(tree).props.stage, null);
  findButton(tree, '添加我的关注').props.onClick(); tree = h.render(); key('Escape'); tree = h.render();
  assert.ok(!elements(tree).some(node => node.props.name === 'focusName'));
});

test('关注产品不显示文字标签，新增通过独立弹窗完成并支持关闭，中英文名称一致', () => {
  for (const locale of ['zh-CN', 'en']) {
    const h = host('workspace', locale); let tree = h.render();
    const select = elements(tree).find(node => node.props.name === 'focusProduct');
    assert.equal(select.props['aria-label'], locale === 'en' ? 'My products of interest' : '我的关注产品');
    assert.ok(!elements(tree).some(node => node.type === 'label' && node.props.htmlFor === select.props.id));
    const trigger = findButton(tree, locale === 'en' ? 'Add an interest' : '添加我的关注');
    assert.equal(trigger.props['aria-haspopup'], 'dialog'); assert.equal(trigger.props['aria-expanded'], false);
    const controls = elements(tree).find(node => node.props.className === 'al-focus-controls');
    assert.deepEqual(elements(controls).filter(node => node.type === 'button').map(text), locale === 'en' ? ['Add an interest', 'Manage / delete interests'] : ['添加我的关注', '管理／删除关注']);
    assert.ok(!elements(select).some(node => node.type === 'option' && /管理|Manage/.test(text(node))));
    trigger.props.onClick(); tree = h.render();
    const dialog = elements(tree).find(node => node.type === 'dialog' && node.props.className === 'al-focus-dialog');
    assert.ok(dialog); assert.equal(dialog.props.id, trigger.props['aria-controls']);
    assert.ok(!elements(elements(tree).find(node => node.type === 'form')).includes(dialog));
    assert.ok(elements(dialog).some(node => node.type === 'h2' && text(node) === (locale === 'en' ? 'Add an interest' : '添加我的关注')));
    const close = elements(dialog).find(node => node.type === 'button' && node.props['aria-label'] === (locale === 'en' ? 'Close add interest' : '关闭添加关注'));
    close.props.onClick(); tree = h.render(); assert.ok(!elements(tree).some(node => node.type === 'dialog'));
    assert.equal(flow(tree).props.stage, null);
  }
});

test('左侧页签隔离智能体与获客数据，切换保留各组视图与已填关键词', () => {
  for (const locale of ['zh-CN', 'en']) {
    const h = host('workspace', locale); let tree = h.render();
    const tab = section => elements(tree).find(node => node.props.role === 'tab' && node.props['data-sidebar-section'] === section);
    const panel = section => elements(tree).find(node => node.props.role === 'tabpanel' && node.props.id === tab(section).props['aria-controls']);
    const view = () => elements(tree).find(node => node.type === 'main').props['data-workspace-view'];
    assert.equal(text(tab('agents')), locale === 'en' ? 'AI prospecting' : 'AI智能获客');
    assert.equal(text(tab('data')), locale === 'en' ? 'AI lead data' : 'AI获客数据');
    assert.equal(tab('agents').props['aria-selected'], true); assert.equal(panel('data').props.hidden, true);
    assert.equal(elements(panel('agents')).filter(node => node.props.className === 'ag-agent-card').length, 4);
    change(tree, 'keyword', '医疗 equipment'); tree = h.render();
    tab('data').props.onClick(); tree = h.render();
    assert.equal(view(), 'leads'); assert.equal(panel('agents').props.hidden, true); assert.equal(panel('data').props.hidden, false);
    const dataMenu = elements(panel('data')).find(node => node.type === 'nav');
    assert.ok(!text(dataMenu).includes(locale === 'en' ? 'DATA & TASKS' : '数据与任务'));
    assert.equal(elements(dataMenu).filter(node => node.props.className === 'ag-data-menu-icon').length, 7);
    elements(panel('data')).find(node => node.props['aria-label'] === (locale === 'en' ? 'Customer management' : '客户管理')).props.onClick(); tree = h.render();
    assert.equal(view(), 'customers');
    tab('agents').props.onClick(); tree = h.render(); assert.equal(view(), 'collect');
    assert.equal(elements(tree).find(node => node.props.name === 'keyword').props.value, '医疗 equipment');
    elements(panel('agents')).find(node => node.props['aria-label'] === (locale === 'en' ? 'AI social media' : 'AI新媒体运营')).props.onClick(); tree = h.render();
    tab('data').props.onClick(); tree = h.render(); assert.equal(view(), 'customers');
    tab('agents').props.onClick(); tree = h.render(); assert.equal(view(), 'social');
  }
});

test('数据深链默认打开数据页签，智能体深链默认打开智能体页签', () => {
  for (const initialView of ['collect', 'history', 'social', 'marketing', 'website', 'leads', 'customers', 'campaigns', 'sites', 'operations', 'statistics']) {
    const tree = host('workspace', 'en', {}, { initialView }).render();
    const selected = elements(tree).find(node => node.props.role === 'tab' && node.props['aria-selected']);
    const section = ['leads', 'customers', 'history', 'campaigns', 'sites', 'operations', 'statistics'].includes(initialView) ? 'data' : 'agents';
    assert.equal(selected.props['data-sidebar-section'], section);
    assert.equal(selected.props.tabIndex, 0);
    assert.equal(elements(tree).find(node => node.type === 'main').props['data-workspace-view'], initialView);
    const panel = elements(tree).find(node => node.props.id === selected.props['aria-controls']);
    assert.equal(panel.props['aria-labelledby'], selected.props.id); assert.equal(panel.props.hidden, false);
  }
});

test('创建AI挖掘任务移除右上切换，策略列表位于获客数据并可载入配置返回创建界面', () => {
  for (const locale of ['zh-CN', 'en']) {
    const h = host('workspace', locale); let tree = h.render();
    const taskLabel = locale === 'en' ? 'My AI tasks' : '我的AI任务';
    const createLabel = locale === 'en' ? 'Create AI discovery task' : '创建AI挖掘任务';
    const nav = () => elements(tree).find(node => node.type === 'button' && node.props['aria-label'] === taskLabel);
    assert.ok(elements(tree).some(node => node.type === 'h2' && text(node) === createLabel));
    assert.ok(!elements(tree).some(node => node.props.className === 'ag-subnav'));
    assert.ok(!findButton(tree, locale === 'en' ? 'Preview history' : '预览记录'));
    change(tree, 'keyword', '渠道合作'); tree = h.render();
    tree = openTaskStrategies(h, tree, locale);
    assert.equal(nav().props['aria-current'], 'page');
    assert.ok(elements(tree).some(node => node.type === 'h1' && text(node) === taskLabel));
    assert.equal(elements(tree).find(node => node.props.role === 'tab' && node.props['aria-selected']).props['data-sidebar-section'], 'data');
    assert.ok(markup(tree).includes(locale === 'en' ? 'No AI tasks yet' : '还没有AI任务'));
    findButton(tree, createLabel).props.onClick(); tree = h.render();
    assert.equal(elements(tree).find(node => node.props.name === 'keyword').props.value, '渠道合作');
    submit(tree); tree = h.render(); tree = h.finishPreview();
    tree = openTaskStrategies(h, tree, locale);
    assert.equal(text(elements(nav()).find(node => node.type === 'small')), '1');
    findButton(tree, locale === 'en' ? 'Load strategy' : '载入策略').props.onClick(); tree = h.render();
    assert.equal(elements(tree).find(node => node.props.role === 'tab' && node.props['aria-selected']).props['data-sidebar-section'], 'agents');
    assert.equal(elements(tree).find(node => node.props.name === 'keyword').props.value, '渠道合作');
    elements(tree).find(node => node.props.role === 'tab' && node.props['data-sidebar-section'] === 'data').props.onClick(); tree = h.render();
    assert.equal(nav().props['aria-current'], 'page');
  }
});

test('四类AI任务统一分类查询、状态与关键词组合筛选、详情和专属菜单，统计跟随记录变化', () => {
  for (const locale of ['zh-CN', 'en']) {
    const h = host('workspace', locale); let tree = h.render();
    const tr = (zh, en) => locale === 'en' ? en : zh;
    assert.equal(workspaceDesign.workspaceAgents[0].detailZh, '跨平台检索高意向线索并线索归集');
    change(tree, 'keyword', '眼科设备'); tree = h.render(); submit(tree); tree = h.render(); tree = h.finishPreview();
    const inputs = [
      { key: '1', agent: 'marketing', title: '海外合作营销', status: 'draft', parameters: [{ zh: '平台', en: 'Platform', value: 'Facebook' }] },
      { key: '1', agent: 'website', title: '品牌建站任务', status: 'completed', parameters: [{ zh: '品牌', en: 'Brand', value: 'Northstar' }], websiteHtml: '<h1>Saved design</h1>' },
      { key: '1', agent: 'social', title: '视频内容排期', status: 'scheduled', parameters: [{ zh: '计划时间', en: 'Planned time', value: '2026-12-09 10:00' }], output: '保存的运营文案\n第二行' },
    ];
    for (const input of inputs) { elements(tree).find(node => node.type.name === ({ marketing: 'WorkspaceMarketingPanel', website: 'WorkspaceWebsitePanel', social: 'WorkspaceSocialPanel' })[input.agent]).props.onTask(input); tree = h.render(); }
    tree = openTaskStrategies(h, tree, locale);
    const rows = () => elements(tree).filter(node => node.type === 'article' && node.props['data-task-id']);
    const nav = label => elements(tree).find(node => node.type === 'button' && node.props['aria-label'] === label);
    const select = (name, value) => { elements(tree).find(node => node.type === 'select' && node.props.name === name).props.onChange({ target: { value } }); tree = h.render(); };
    assert.equal(rows().length, 4); assert.equal(text(elements(nav(tr('我的AI任务', 'My AI tasks'))).find(node => node.type === 'small')), '4');
    assert.ok(!markup(tree).includes('我的任务策略'));
    for (const input of inputs) {
      select('taskAgent', input.agent); assert.equal(rows().length, 1); assert.equal(rows()[0].props['data-task-agent'], input.agent);
      findButton(rows()[0], tr('查看详情', 'View details')).props.onClick(); tree = h.render();
      const details = elements(tree).find(node => node.props.className === 'al-panel al-task-detail');
      assert.ok(text(details).includes(input.title)); assert.ok(text(details).includes(input.parameters[0].value));
      if (input.output) assert.ok(text(details).includes(input.output));
      if (input.websiteHtml) { const preview = elements(details).find(node => node.type === 'iframe'); assert.equal(preview.props.sandbox, ''); assert.equal(preview.props.srcDoc, input.websiteHtml); }
      findButton(tree, tr('返回任务记录', 'Back to task records')).props.onClick(); tree = h.render();
    }
    findButton(tree, tr('重置筛选', 'Reset filters')).props.onClick(); tree = h.render();
    elements(tree).find(node => node.props['aria-label'] === tr('搜索AI任务', 'Search AI tasks')).props.onChange({ target: { value: 'FACEBOOK' } }); tree = h.render();
    assert.equal(rows().length, 1); select('taskStatus', 'scheduled'); assert.equal(rows().length, 0);
    assert.ok(markup(tree).includes(tr('没有匹配的任务', 'No matching tasks')));
    findButton(tree, tr('重置筛选', 'Reset filters')).props.onClick(); tree = h.render(); assert.equal(rows().length, 4);
    for (const [zh, en, agent] of [['我的营销', 'My campaigns', 'marketing'], ['我的建站', 'My websites', 'website'], ['运营记录', 'Content records', 'social']]) {
      nav(tr(zh, en)).props.onClick(); tree = h.render(); assert.equal(rows().length, 1); assert.equal(rows()[0].props['data-task-agent'], agent);
    }
    elements(tree).find(node => node.type.name === 'WorkspaceMarketingPanel').props.onTask({ ...inputs[0], status: 'paused' }); tree = h.render();
    nav(tr('我的AI任务', 'My AI tasks')).props.onClick(); tree = h.render(); assert.equal(rows().length, 4);
    select('taskStatus', 'paused'); assert.equal(rows().length, 1); assert.equal(rows()[0].props['data-task-agent'], 'marketing');
    nav(tr('数据统计', 'Data statistics')).props.onClick(); tree = h.render();
    const meters = elements(tree).filter(node => node.type === 'meter'); assert.equal(meters.length, 4); assert.ok(meters.every(node => node.props.value === 1 && node.props.max === 4));
    const stats = elements(tree).find(node => node.type.name === 'WorkspaceStats'); assert.equal(stats.props.items[0].value, 4);
    const paused = elements(tree).find(node => node.props.className === 'al-task-status-totals'); assert.ok(text(paused).includes(tr('已暂停1', 'Paused1')));
  }
});

test('营销、运营与建站实际界面操作回传任务，保存和状态更新复用记录且保留原始配置', () => {
  const captured = new Map();
  const onTask = task => captured.set(task.agent + ':' + task.key, structuredClone(task));
  const set = (tree, id, value) => elements(tree).find(node => node.props.id === 'studio-' + id).props.onChange({ target: { value } });
  const social = studioHost('WorkspaceSocialPanel', { onTask }); let tree = social.render();
  set(tree, 'brand', '宇星'); tree = social.render(); set(tree, 'topic', '跨境设备'); tree = social.render(); submit(tree); tree = social.render();
  assert.equal(captured.size, 1); assert.ok(captured.get('social:1').output.includes('跨境设备'));
  set(tree, 'brand', '另一个品牌'); tree = social.render();
  elements(tree).find(node => node.props.type === 'datetime-local').props.onChange({ target: { value: '2026-12-09T10:00' } }); tree = social.render();
  findButton(tree, '加入排期').props.onClick(); tree = social.render();
  assert.equal(captured.size, 1); assert.equal(captured.get('social:1').status, 'scheduled'); assert.equal(captured.get('social:1').parameters[0].value, '宇星');
  const marketing = studioHost('WorkspaceMarketingPanel', { customers: workspaceDesign.sampleCustomers, onTask }); tree = marketing.render();
  findButton(tree, '创建营销计划').props.onClick(); tree = marketing.render(); set(tree, 'campaign', '合作营销'); tree = marketing.render();
  elements(tree).find(node => node.props.type === 'checkbox').props.onChange(); tree = marketing.render(); submit(tree); tree = marketing.render();
  assert.equal(captured.size, 2); assert.equal(captured.get('marketing:1').status, 'draft');
  assert.ok(captured.get('marketing:1').parameters.some(value => value.value.includes(workspaceDesign.sampleCustomers[0].name)));
  findButton(tree, '模拟运行').props.onClick(); tree = marketing.render(); assert.equal(captured.get('marketing:1').status, 'running');
  findButton(tree, '暂停演示').props.onClick(); tree = marketing.render(); assert.equal(captured.get('marketing:1').status, 'paused'); assert.equal(captured.size, 2);
  const website = studioHost('WorkspaceWebsitePanel', { onTask }); tree = website.render();
  set(tree, 'brand', '品牌网站'); tree = website.render(); set(tree, 'business', '智能设备'); tree = website.render(); submit(tree); tree = website.render();
  assert.equal(captured.size, 3); assert.ok(captured.get('website:1').websiteHtml.includes('智能设备'));
  findButton(tree, '发布方案').props.onClick(); tree = website.render(); set(tree, 'domain', 'www.example.com'); tree = website.render();
  elements(tree).filter(node => node.type === 'form').at(-1).props.onSubmit({ preventDefault() {} }); tree = website.render();
  assert.equal(captured.size, 3); assert.ok(captured.get('website:1').parameters.some(value => value.value === 'www.example.com'));
});

test('数据菜单排序支持键盘、完成、取消和恢复默认，排序不跳页也不改写数据', () => {
  for (const locale of ['zh-CN', 'en']) {
    const h = host('workspace', locale, {}, { initialView: 'leads' }); let tree = h.render();
    const tr = (zh, en) => locale === 'en' ? en : zh;
    const nav = () => elements(tree).find(node => node.props.className === 'ag-data-nav');
    const buttons = () => elements(nav()).filter(node => node.type === 'button');
    const order = () => buttons().map(node => node.props['data-data-menu-key']);
    const main = () => elements(tree).find(node => node.type === 'main').props['data-workspace-view'];
    const key = (view, value) => { let prevented = false; buttons().find(node => node.props['data-data-menu-key'] === view).props.onKeyDown({ key: value, preventDefault() { prevented = true; } }); tree = h.render(); return prevented; };
    const counts = Object.fromEntries(buttons().map(node => [node.props['data-data-menu-key'], text(elements(node).find(child => child.type === 'small'))]));
    assert.equal(key('leads', 'ArrowRight'), false); assert.deepEqual(order(), [...workspaceDesign.workspaceDataMenuOrder]);
    findButton(tree, tr('调整顺序', 'Reorder')).props.onClick(); tree = h.render(); assert.equal(nav().props['data-editing'], true);
    assert.equal(elements(nav()).filter(node => node.props.className === 'ag-data-menu-grip').length, 7);
    buttons().find(node => node.props['data-data-menu-key'] === 'customers').props.onClick(); tree = h.render(); assert.equal(main(), 'leads');
    assert.equal(key('statistics', 'Home'), true); assert.equal(order()[0], 'statistics');
    key('statistics', 'ArrowDown'); assert.equal(order()[2], 'statistics');
    key('statistics', 'ArrowLeft'); assert.equal(order()[1], 'statistics');
    const committed = order(); findButton(tree, tr('完成', 'Done')).props.onClick(); tree = h.render(); assert.equal(nav().props['data-editing'], false);
    assert.ok(text(elements(tree).find(node => node.props.className === 'ag-data-sort-status')).includes(tr('菜单顺序已更新', 'Menu order updated')));
    findButton(tree, tr('调整顺序', 'Reorder')).props.onClick(); tree = h.render(); key('leads', 'End');
    findButton(tree, tr('取消', 'Cancel')).props.onClick(); tree = h.render(); assert.deepEqual(order(), committed);
    elements(tree).find(node => node.props.role === 'tab' && node.props['data-sidebar-section'] === 'agents').props.onClick(); tree = h.render();
    elements(tree).find(node => node.props.role === 'tab' && node.props['data-sidebar-section'] === 'data').props.onClick(); tree = h.render(); assert.deepEqual(order(), committed);
    findButton(tree, tr('调整顺序', 'Reorder')).props.onClick(); tree = h.render();
    findButton(tree, tr('恢复默认', 'Reset')).props.onClick(); tree = h.render(); assert.deepEqual(order(), [...workspaceDesign.workspaceDataMenuOrder]);
    key('leads', 'Escape'); assert.deepEqual(order(), committed); assert.equal(nav().props['data-editing'], false);
    findButton(tree, tr('调整顺序', 'Reorder')).props.onClick(); tree = h.render();
    findButton(tree, tr('恢复默认', 'Reset')).props.onClick(); tree = h.render(); findButton(tree, tr('完成', 'Done')).props.onClick(); tree = h.render();
    assert.deepEqual(order(), [...workspaceDesign.workspaceDataMenuOrder]);
    assert.deepEqual(Object.fromEntries(buttons().map(node => [node.props['data-data-menu-key'], text(elements(node).find(child => child.type === 'small'))])), counts);
    buttons().find(node => node.props['data-data-menu-key'] === 'customers').props.onClick(); tree = h.render(); assert.equal(main(), 'customers');
    const fresh = host('workspace', locale, {}, { initialView: 'leads' }).render();
    assert.deepEqual(elements(fresh).filter(node => node.props['data-data-menu-key']).map(node => node.props['data-data-menu-key']), [...workspaceDesign.workspaceDataMenuOrder]);
  }
});

test('鼠标和触控拖动有浮层和目标反馈，松开才排序，取消、丢失捕获或移出菜单均可撤销', () => {
  const targets = new Map(); let hit = null, captured = false;
  const navElement = { contains: element => [...targets.values()].includes(element), getBoundingClientRect: () => ({ top: 80, bottom: 400 }), scrollTop: 0 };
  const source = { parentElement: navElement, getBoundingClientRect: () => ({ left: 10, top: 100, width: 158, height: 48 }), setPointerCapture() { captured = true; }, hasPointerCapture() { return captured; }, releasePointerCapture() { captured = false; } };
  for (const key of workspaceDesign.workspaceDataMenuOrder) { const target = { dataset: { dataMenuKey: key }, closest() { return this; } }; targets.set(key, target); }
  const h = host('workspace', 'zh-CN', { document: { elementFromPoint: () => hit } }, { initialView: 'leads' }); let tree = h.render();
  const button = key => elements(tree).find(node => node.props['data-data-menu-key'] === key);
  const nav = () => elements(tree).find(node => node.props.className === 'ag-data-nav');
  const order = () => elements(nav()).filter(node => node.type === 'button').map(node => node.props['data-data-menu-key']);
  const pointer = (overrides = {}) => ({ pointerId: 3, pointerType: 'mouse', button: 0, isPrimary: true, clientX: 20, clientY: 110, currentTarget: source, preventDefault() {}, ...overrides });
  findButton(tree, '调整顺序').props.onClick(); tree = h.render();
  button('leads').props.onPointerDown(pointer({ button: 2 })); assert.equal(captured, false);
  button('leads').props.onPointerDown(pointer()); tree = h.render(); assert.equal(captured, true);
  button('leads').props.onPointerMove(pointer({ clientX: 22, clientY: 112 })); tree = h.render(); assert.ok(!elements(tree).some(node => node.props.className === 'ag-data-drag-preview'));
  hit = targets.get('sites'); button('leads').props.onPointerMove(pointer({ clientX: 200, clientY: 220 })); tree = h.render();
  assert.deepEqual(order(), [...workspaceDesign.workspaceDataMenuOrder]); assert.equal(button('sites').props['data-drop-target'], true);
  const ghost = elements(tree).find(node => node.props.className === 'ag-data-drag-preview'); assert.ok(ghost); assert.equal(ghost.props['aria-hidden'], 'true');
  button('leads').props.onPointerUp(pointer({ pointerId: 99 })); tree = h.render(); assert.equal(captured, true);
  button('leads').props.onPointerUp(pointer({ clientX: 200, clientY: 220 })); tree = h.render();
  assert.equal(captured, false); assert.deepEqual(order(), ['customers', 'history', 'campaigns', 'sites', 'leads', 'operations', 'statistics']);
  assert.ok(!elements(tree).some(node => node.props.className === 'ag-data-drag-preview'));
  const committed = order();
  for (const cancel of ['onPointerCancel', 'onLostPointerCapture', 'outside', 'escape']) {
    hit = targets.get('statistics'); button('customers').props.onPointerDown(pointer({ pointerType: 'touch' }));
    button('customers').props.onPointerMove(pointer({ pointerType: 'touch', clientX: 200, clientY: 300 })); tree = h.render();
    if (cancel === 'outside') { hit = null; button('customers').props.onPointerUp(pointer({ clientX: 500, clientY: 600 })); }
    else if (cancel === 'escape') button('customers').props.onKeyDown({ key: 'Escape', preventDefault() {} });
    else button('customers').props[cancel](pointer());
    tree = h.render(); assert.deepEqual(order(), committed); assert.equal(captured, false); assert.ok(!elements(tree).some(node => node.props.className === 'ag-data-drag-preview'));
  }
  findButton(tree, '完成').props.onClick(); tree = h.render();
  findButton(tree, '调整顺序').props.onClick(); tree = h.render();
  button('leads').props.onKeyDown({ key: 'Home', preventDefault() {} }); tree = h.render();
  elements(tree).find(node => node.props.role === 'tab' && node.props['data-sidebar-section'] === 'agents').props.onClick(); tree = h.render();
  elements(tree).find(node => node.props.role === 'tab' && node.props['data-sidebar-section'] === 'data').props.onClick(); tree = h.render();
  assert.deepEqual(order(), committed); assert.equal(nav().props['data-editing'], false);
});

test('线索管理四色统计、组合筛选与六项字段展示，中英文详情包含策略和来源任务', () => {
  for (const locale of ['zh-CN', 'en']) {
    const tr = (zh, en) => locale === 'en' ? en : zh;
    const records = workspaceDesign.sampleProspects.map((record, index) => ({ ...record, discovery: { ...record.discovery, taskId: index % 2 + 1, taskTitle: '渠道任务' + (index % 2 + 1), prompt: '完整提示词\n' + record.discovery.prompt } }));
    const h = leadPanelHost(records, locale); let tree = h.render();
    const rows = () => elements(tree).filter(node => node.type === 'tr' && node.props['data-lead-id']);
    const metric = tone => elements(tree).find(node => node.props.className === 'lm-metric' && node.props['data-tone'] === tone);
    assert.deepEqual(['blue', 'green', 'amber', 'violet'].map(tone => text(elements(metric(tone)).find(node => node.type === 'strong'))), ['4', '3', '1', '4']);
    assert.equal(rows().length, 4); metric('green').props.onClick(); tree = h.render(); assert.equal(rows().length, 3);
    findButton(tree, tr('清除筛选', 'Clear filters')).props.onClick(); tree = h.render();
    elements(tree).find(node => node.props['aria-label'] === tr('搜索线索', 'Search leads')).props.onChange({ target: { value: 'DEMO_ACCOUNT_001' } }); tree = h.render(); assert.equal(rows().length, 1);
    elements(tree).find(node => node.props['aria-label'] === tr('筛选来源平台', 'Filter source platform')).props.onChange({ target: { value: '1688' } }); tree = h.render(); assert.equal(rows().length, 0);
    findButton(tree, tr('重置筛选', 'Reset filters')).props.onClick(); tree = h.render(); assert.equal(rows().length, 4);
    elements(tree).find(node => node.props['aria-label'] === tr('筛选来源任务', 'Filter source task')).props.onChange({ target: { value: 'task:2' } }); tree = h.render(); assert.equal(rows().length, 2);
    findButton(tree, tr('清除筛选', 'Clear filters')).props.onClick(); tree = h.render();
    tree = openLeadFields(h, tree);
    const settings = elements(tree).find(node => node.props.className === 'lm-field-settings'); assert.equal(elements(settings).filter(node => node.type === 'input').length, 6);
    const emailLabel = elements(settings).find(node => node.type === 'label' && text(node) === tr('邮箱', 'Email'));
    elements(emailLabel).find(node => node.type === 'input').props.onChange(); tree = h.render();
    assert.ok(!text(elements(tree).find(node => node.props.className === 'lm-table')).includes('mobility@example.com'));
    assert.ok(elements(settings).some(node => node.type === 'input' && node.props.disabled));
    findButton(tree, tr('查看详情', 'View details')).props.onClick(); tree = h.render();
    const fields = elements(tree).filter(node => node.props['data-field']); assert.equal(fields.length, 6);
    assert.equal(elements(fields.find(node => node.props['data-field'] === 'phone')).find(node => node.type === 'dd').props['data-field-state'], 'missing');
    elements(elements(tree).find(node => node.type.name === 'WorkspaceDialog')).find(node => node.props.className === 'lm-task-link').props.onClick(); tree = h.render(); assert.deepEqual(h.tasks, [1]);
    assert.ok(!elements(tree).some(node => node.type.name === 'WorkspaceDialog'));
    findButton(tree, tr('查看详情', 'View details')).props.onClick(); tree = h.render(); findButton(tree, tr('匹配与策略', 'Fit and strategy')).props.onClick(); tree = h.render();
    assert.ok(text(elements(tree).find(node => node.props.className === 'lm-strategy-detail')).includes(records[0].discovery.prompt));
    elements(tree).find(node => node.type === 'textarea').props.onChange({ target: { value: '下周确认渠道合作' } }); tree = h.render(); submit(tree); tree = h.render();
    assert.equal(h.records()[0].note, '下周确认渠道合作'); assert.ok(text(elements(tree).find(node => node.props.className === 'lm-notice')).includes(tr('备注与标签已保存', 'Note and tags saved')));
  }
});

test('线索分页与批量操作只处理当前页，筛选清空选择，转客户保留已挖掘资料', () => {
  const records = Array.from({ length: 27 }, (_, index) => ({ ...workspaceDesign.sampleProspects[index % 4], id: 'lead-' + index, name: '演示企业 ' + index, status: index === 0 ? 'converted' : 'new' }));
  const h = leadPanelHost(records); let tree = h.render();
  const rows = () => elements(tree).filter(node => node.type === 'tr' && node.props['data-lead-id']);
  const selectAll = () => elements(tree).find(node => node.props['aria-label'] === '选择当前页全部线索');
  assert.equal(rows().length, 10); selectAll().props.onChange({ target: { checked: true } }); tree = h.render();
  findButton(tree, '加入待跟进').props.onClick(); tree = h.render();
  assert.equal(h.updates.length, 9); assert.equal(h.records()[0].status, 'converted'); assert.ok(elements(elements(tree).find(node => node.props.className === 'lm-batch-actions')).filter(node => node.type === 'button').every(node => node.props.disabled));
  findButton(tree, '查看详情').props.onClick(); tree = h.render();
  const dialog = elements(tree).find(node => node.type.name === 'WorkspaceDialog'); dialog.props.onClose(); tree = h.render();
  elements(tree).find(node => node.props['aria-label'] === '下一页线索').props.onClick(); tree = h.render(); assert.equal(rows().length, 10);
  selectAll().props.onChange({ target: { checked: true } }); tree = h.render();
  elements(tree).find(node => node.props['aria-label'] === '筛选来源平台').props.onChange({ target: { value: 'Facebook' } }); tree = h.render();
  assert.ok(elements(elements(tree).find(node => node.props.className === 'lm-batch-actions')).filter(node => node.type === 'button').every(node => node.props.disabled));
  findButton(tree, '清除筛选').props.onClick(); tree = h.render();
  elements(tree).find(node => node.props['aria-label'] === '每页线索数量').props.onChange({ target: { value: '20' } }); tree = h.render(); assert.equal(rows().length, 20);
  elements(tree).find(node => node.props['aria-label'] === '下一页线索').props.onClick(); tree = h.render(); assert.equal(rows().length, 7);
  const first = rows()[0], recordId = first.props['data-lead-id']; findButton(first, '转为客户').props.onClick(); tree = h.render();
  assert.deepEqual(h.conversions, [recordId]); assert.equal(h.records().find(record => record.id === recordId).status, 'converted');
  assert.ok(h.records().find(record => record.id === recordId).accountId);
  assert.equal(elements(rows()[0]).find(node => node.type === 'select').props.disabled, true);
});

test('完成挖掘保留每条线索的任务、提示词与精度配置，并可从线索来源返回对应任务详情', () => {
  const h = host(); let tree = h.render(); change(tree, 'keyword', '电动车\n寻找海外经销商'); tree = h.render(); submit(tree); tree = h.render(); tree = h.finishPreview();
  const panel = elements(tree).find(node => node.props.kind === 'leads');
  const added = panel.props.records.filter(record => record.id.startsWith('preview-'));
  assert.equal(added.length, 3); assert.ok(added.every(record => record.discovery.taskId === 1 && record.discovery.prompt === '电动车\n寻找海外经销商'));
  assert.ok(added.every(record => record.aiNote.zh.includes('电动车') && record.aiNote.en.includes(record.platform) && record.tags.length >= 2));
  assert.ok(added.every(record => record.minedAt === record.discovery.capturedAt && Number.isFinite(Date.parse(record.createdAt)) && record.note === '' && record.country === undefined));
  assert.deepEqual(Array.from(added[0].discovery.fields), ['avatar', 'name']);
  assert.equal(leadManagement.leadFieldState(added[0], 'email').state, 'unselected');
  assert.equal(leadManagement.leadFieldState(added[0], 'avatar').state, 'missing');
  panel.props.onOpenTask(1); tree = h.render(); assert.ok(elements(tree).some(node => node.props.className === 'al-panel al-task-detail'));
  assert.ok(text(elements(tree).find(node => node.props.className === 'al-panel al-task-detail')).includes('电动车\n寻找海外经销商'));
});

test('左侧页签支持方向键、Home与End切换并同步焦点和选中状态', () => {
  const h = host(); let tree = h.render();
  for (const [key, section] of [['ArrowRight', 'data'], ['ArrowRight', 'agents'], ['End', 'data'], ['Home', 'agents'], ['ArrowLeft', 'data']]) {
    const current = elements(tree).find(node => node.props.role === 'tab' && node.props['aria-selected']);
    let prevented = false, focused = '';
    current.props.onKeyDown({ key, preventDefault() { prevented = true; }, currentTarget: { parentElement: { querySelector(selector) { return { focus() { focused = selector; } }; } } } });
    tree = h.render(); assert.equal(prevented, true); assert.equal(focused, `[data-sidebar-section="${section}"]`);
    const tabs = elements(tree).filter(node => node.props.role === 'tab');
    assert.equal(tabs.find(node => node.props['aria-selected']).props['data-sidebar-section'], section);
    assert.equal(tabs.filter(node => node.props.tabIndex === 0).length, 1);
  }
});

test('英文营销预设和管理视图均显示英文，搜索词保留用户原文', () => {
  const h = host('workspace', 'en'); let tree = h.render(); change(tree, 'keyword', '眼科设备'); tree = h.render();
  selectFocusProduct(tree, 'ophthalmic'); tree = h.render(); submit(tree); tree = h.render(); tree = h.finishPreview();
  assert.ok(markup(tree).includes('Ophthalmic equipment')); assert.ok(markup(tree).includes('眼科设备'));
  elements(tree).find(node => node.type === 'button' && node.props['aria-label'] === 'Lead management').props.onClick(); tree = h.render(); assert.ok(markup(tree).includes('Lead list'));
  assert.ok(!markup(tree).includes('意向客户'));
});

const flow = tree => elements(tree).find(node => node.type?.name === 'AcquisitionFlow');
test('AI流程跟随当前配置，完成预览后才生成记录与线索，重复提交不重复执行', () => {
  const h = host(); let tree = h.render();
  assert.ok(markup(tree).includes('3/4 项必填已就绪'));
  const focus = elements(tree).find(node => node.type === 'fieldset' && node.props['data-acquisition-section'] === '2' && node.props.onFocusCapture);
  focus.props.onFocusCapture(); tree = h.render(); assert.equal(flow(tree).props.activeStep, 2);
  change(tree, 'keyword', '渠道合作'); tree = h.render(); submit(tree); tree = h.render();
  for (let stage = 0; stage < 4; stage++) {
    assert.equal(flow(tree).props.stage, stage);
    assert.ok(elements(tree).find(node => node.props.className === 'al-config-inputs').props.disabled);
    assert.ok(!markup(tree).includes('contact@example.com'));
    assert.equal(elements(tree).filter(node => node.type === 'tbody').length, 0);
    submit(tree); tree = h.render(); assert.equal(flow(tree).props.stage, stage);
    h.tick(); tree = h.render();
  }
  assert.equal(flow(tree).props.stage, null); assert.ok(markup(tree).includes('data-flow-state="complete"'));
  assert.ok(!elements(tree).find(node => node.props.className === 'al-config-inputs').props.disabled);
  tree = openTaskStrategies(h, tree);
  assert.equal(elements(tree).filter(node => node.type === 'article').length, 1);
  assert.ok(markup(tree).includes('仅本次会话保留，刷新后清空'));
  findButton(tree, '载入策略').props.onClick(); tree = h.render();
  assert.ok(markup(tree).includes('data-flow-state="complete"'));
  change(tree, 'keyword', '新的关键词'); tree = h.render();
  assert.ok(markup(tree).includes('data-flow-state="configuring"')); assert.equal(flow(tree).props.preview.keyword, '渠道合作');
});

test('停止演示和组件卸载清理定时器，不产生未完成记录，重新预览从首步开始', () => {
  const h = host(); let tree = h.render(); change(tree, 'keyword', '电动车'); tree = h.render(); submit(tree); tree = h.render();
  h.tick(); tree = h.render(); assert.equal(flow(tree).props.stage, 1);
  const cleanup = h.mountEffect(); assert.equal(h.timers.size, 1);
  flow(tree).props.onStop(); cleanup(); tree = h.render(); assert.equal(h.timers.size, 0);
  assert.equal(flow(tree).props.stage, null); assert.equal(flow(tree).props.preview, null);
  tree = openTaskStrategies(h, tree); assert.ok(markup(tree).includes('还没有AI任务'));
  findButton(tree, '创建AI挖掘任务').props.onClick(); tree = h.render(); submit(tree); tree = h.render(); assert.equal(flow(tree).props.stage, 0);
  const unmount = h.mountEffect(); unmount(); assert.equal(h.timers.size, 0);
});

test('英文AI流程使用原始关键词，切换语言保留进度，恢复旧方案不会继续旧任务', () => {
  const h = host('workspace', 'en'); let tree = h.render(); change(tree, 'keyword', '眼科设备'); tree = h.render(); submit(tree); tree = h.render();
  assert.ok(markup(tree).includes('Operation progress')); assert.ok(markup(tree).includes('Stop demo'));
  h.tick(); tree = h.render(); h.setLocale('zh-CN'); tree = h.render(); assert.equal(flow(tree).props.stage, 1);
  for (let i = 0; i < 3; i++) { h.tick(); tree = h.render(); }
  assert.equal(flow(tree).props.preview.keyword, '眼科设备');
  submit(tree); tree = h.render(); const cleanup = h.mountEffect();
  tree = openTaskStrategies(h, tree); findButton(tree, '载入策略').props.onClick(); cleanup(); tree = h.render();
  assert.equal(flow(tree).props.stage, null); assert.equal(h.timers.size, 0); assert.ok(markup(tree).includes('data-flow-state="complete"'));
});

test('缺失项分别在所属板块下提示，修正后清除，营销方向可留空', () => {
  for (const locale of ['zh-CN', 'en']) {
    const h = host('workspace', locale); let tree = h.render();
    findButton(tree, locale === 'en' ? 'Clear selection' : '清空选择').props.onClick(); tree = h.render();
    for (const name of ['avatar', 'name']) { elements(tree).find(node => node.props.name === 'fields' && node.props.value === name).props.onChange(); tree = h.render(); }
    submit(tree); tree = h.render();
    for (const [step, key] of [[0, 'keyword'], [1, 'platforms'], [2, 'fields']]) {
      const section = elements(tree).find(node => node.props['data-acquisition-section'] === String(step));
      const message = elements(section).find(node => node.props.id === 'leads-ui-' + key + '-feedback');
      assert.ok(message); assert.equal(message.props['data-tone'], 'error'); assert.ok(text(message).length > 5);
      assert.ok(flow(tree).props.issues[step]);
    }
    assert.equal(flow(tree).props.stage, null);
    change(tree, 'keyword', '渠道合作'); tree = h.render();
    elements(tree).find(node => node.props.name === 'platforms' && node.props.value === 'facebook').props.onChange(); tree = h.render();
    elements(tree).find(node => node.props.name === 'fields' && node.props.value === 'name').props.onChange(); tree = h.render();
    assert.ok(flow(tree).props.issues.every(value => !value));
    submit(tree); tree = h.render(); assert.equal(flow(tree).props.stage, 0); tree = h.finishPreview();
    assert.equal(flow(tree).props.preview.marketing, '');
  }
});

test('四步进度对应目标、平台筛选、线索精度和执行策略，滚动定位不表示真实执行', () => {
  for (const locale of ['zh-CN', 'en']) {
    const h = host('workspace', locale); let tree = h.render();
    const html = markup(flow(tree));
    const titles = locale === 'en' ? ['AI discovery keyword settings', 'Lead discovery source settings', 'Lead precision settings', 'Execution strategy'] : ['AI挖掘-关键词配置', '线索挖掘-来源配置', '线索挖掘-精度配置', '执行策略'];
    assert.equal((html.match(/<li\b/g) || []).length, 4);
    for (const title of titles) assert.ok(html.includes(title));
    assert.ok(!html.includes(locale === 'en' ? 'Review samples' : '结果预览'));
    assert.ok(findButton(tree, locale === 'en' ? 'Save and execute plan' : '保存并执行方案'));
    assert.deepEqual(elements(tree).filter(node => node.props['data-acquisition-section'] !== undefined).map(node => node.props['data-acquisition-section']), ['0', '1', '1', '2', '3']);
    elements(tree).find(node => node.props['data-acquisition-section'] === '3').props.onFocusCapture(); tree = h.render();
    assert.equal(flow(tree).props.activeStep, 3); assert.equal(flow(tree).props.stage, null);
    assert.ok(markup(flow(tree)).includes('aria-valuenow="100"'));
    assert.ok(markup(flow(tree)).includes('data-flow-state="configuring"'));
  }
});

test('每天执行校验时间段并联动最后一步，立即执行忽略不适用的时间输入', () => {
  for (const locale of ['zh-CN', 'en']) {
    const h = host('workspace', locale); let tree = h.render();
    const mode = value => elements(tree).find(node => node.type === 'input' && node.props.name === 'execution' && node.props.value === value);
    assert.equal(mode('immediate').props.checked, true);
    assert.ok(!elements(tree).some(node => node.props.name === 'startTime'));
    change(tree, 'keyword', '医疗设备'); tree = h.render(); mode('daily').props.onChange(); tree = h.render();
    assert.equal(elements(tree).find(node => node.props.name === 'startTime').props.value, '09:00');
    change(tree, 'startTime', ''); tree = h.render(); change(tree, 'endTime', ''); tree = h.render();
    submit(tree); tree = h.render(); assert.equal(flow(tree).props.activeStep, 3); assert.equal(flow(tree).props.stage, null);
    for (const name of ['startTime', 'endTime']) {
      assert.equal(elements(tree).find(node => node.props.name === name).props['aria-invalid'], true);
      assert.equal(elements(tree).find(node => node.props.id === 'leads-ui-' + name + '-feedback').props['data-tone'], 'error');
    }
    assert.ok(flow(tree).props.issues[3]);
    change(tree, 'startTime', '09:00'); tree = h.render(); change(tree, 'endTime', '09:00'); tree = h.render();
    assert.ok(elements(tree).find(node => node.props.id === 'leads-ui-endTime-feedback'));
    mode('immediate').props.onChange(); tree = h.render();
    assert.equal(flow(tree).props.issues[3], ''); assert.ok(!elements(tree).some(node => node.props.name === 'endTime'));
    submit(tree); tree = h.render(); assert.equal(flow(tree).props.stage, 0);
  }
});

test('跨夜每日策略保留在方案快照和记录中，恢复后带回时间段且不注册后台任务', () => {
  for (const locale of ['zh-CN', 'en']) {
    const h = host('workspace', locale); let tree = h.render();
    const mode = value => elements(tree).find(node => node.type === 'input' && node.props.name === 'execution' && node.props.value === value);
    change(tree, 'keyword', '国际渠道'); tree = h.render(); mode('daily').props.onChange(); tree = h.render();
    change(tree, 'startTime', '21:30'); tree = h.render(); change(tree, 'endTime', '03:15'); tree = h.render();
    submit(tree); tree = h.render(); tree = h.finishPreview();
    assert.deepEqual(JSON.parse(JSON.stringify(flow(tree).props.preview.execution)), { mode: 'daily', startTime: '21:30', endTime: '03:15' });
    assert.equal(h.timers.size, 0);
    assert.ok(markup(tree).includes(locale === 'en' ? 'background scheduling is not connected' : '后台定时执行尚未接入'));
    mode('immediate').props.onChange(); tree = h.render();
    tree = openTaskStrategies(h, tree, locale);
    assert.ok(markup(tree).includes('21:30–03:15')); assert.ok(markup(tree).includes(locale === 'en' ? '(next day)' : '（次日）'));
    findButton(tree, locale === 'en' ? 'Load strategy' : '载入策略').props.onClick(); tree = h.render();
    assert.equal(mode('daily').props.checked, true);
    assert.equal(elements(tree).find(node => node.props.name === 'startTime').props.value, '21:30');
    assert.equal(elements(tree).find(node => node.props.name === 'endTime').props.value, '03:15');
    assert.equal(flow(tree).props.stage, null); assert.equal(h.timers.size, 0);
  }
});

test('点击开始或结束时间输入框均打开原生选择器，不支持或禁止调用时仍可输入', () => {
  const h = host(); let tree = h.render();
  elements(tree).find(node => node.type === 'input' && node.props.name === 'execution' && node.props.value === 'daily').props.onChange(); tree = h.render();
  for (const name of ['startTime', 'endTime']) {
    const input = elements(tree).find(node => node.props.name === name);
    let opened = 0;
    input.props.onClick({ currentTarget: { showPicker() { opened++; } } });
    assert.equal(opened, 1);
    assert.doesNotThrow(() => input.props.onClick({ currentTarget: {} }));
    assert.doesNotThrow(() => input.props.onClick({ currentTarget: { showPicker() { throw new Error('Picker unavailable'); } } }));
    input.props.onChange({ target: { value: '12:30' } }); tree = h.render();
    assert.equal(elements(tree).find(node => node.props.name === name).props.value, '12:30');
  }
});

test('执行策略校验允许跨夜时间段并拒绝非法模式、时间格式和零长度区间', () => {
  const draft = { keyword: '医疗', quantity: 20, platforms: ['facebook'], marketing: '', fields: ['name'] };
  const daily = { mode: 'daily', startTime: '21:30', endTime: '03:15' };
  assert.deepEqual(design.acquisitionDraftIssues({ ...draft, execution: daily }), {});
  assert.equal(design.acquisitionDraftIssues({ ...draft, execution: { ...daily, mode: 'invalid' } }).execution, 'invalid');
  for (const value of ['25:00', '12:60', '9:00', '09:00:30']) assert.equal(design.acquisitionDraftIssues({ ...draft, execution: { ...daily, startTime: value } }).startTime, 'invalid');
  assert.equal(design.acquisitionDraftIssues({ ...draft, execution: { ...daily, endTime: '' } }).endTime, 'required');
  assert.equal(design.acquisitionDraftIssues({ ...draft, execution: { ...daily, endTime: daily.startTime } }).endTime, 'invalid');
  assert.deepEqual(design.acquisitionDraftIssues({ ...draft, execution: { mode: 'immediate', startTime: '', endTime: '' } }), {});
  assert.equal(design.acquisitionExecutionSummary(undefined, 'en'), 'Run immediately');
});

test('挖掘提示词使用多行文本域，三万字方案可预览与完整恢复，超限时明确提示', () => {
  const prompt = ('眼科设备 distributors\n' + '目标客户'.repeat(8_000)).slice(0, 30_000);
  for (const locale of ['zh-CN', 'en']) {
    const h = host('workspace', locale); let tree = h.render();
    const textarea = () => elements(tree).find(node => node.type === 'textarea' && node.props.name === 'keyword');
    assert.equal(textarea().props.maxLength, 30_000); assert.ok(textarea().props.rows >= 6);
    assert.ok(!elements(tree).some(node => node.type === 'input' && node.props.name === 'keyword'));
    const label = elements(tree).find(node => node.type === 'label' && node.props.htmlFor === textarea().props.id);
    assert.equal(text(label), locale === 'en' ? 'AI Discovery Prompt' : 'AI挖掘关键提示词');
    assert.ok(!markup(tree).includes('定义范围，聚焦目标')); assert.ok(!markup(tree).includes('Set your scope. Find your focus.'));
    change(tree, 'keyword', prompt); tree = h.render();
    assert.equal(textarea().props.value, prompt);
    assert.equal(text(elements(tree).find(node => node.props.className === 'al-prompt-count')), locale === 'en' ? '30,000 / 30,000 characters' : '30,000 / 30,000 字');
    submit(tree); tree = h.render(); assert.equal(flow(tree).props.stage, 0);
    tree = h.finishPreview(); assert.equal(flow(tree).props.preview.keyword, prompt);
    tree = openTaskStrategies(h, tree, locale);
    const summary = elements(tree).find(node => node.type === 'h3' && text(node) === design.summarizeAcquisitionPrompt(prompt));
    assert.ok(summary); assert.ok(text(summary).length < 100);
    findButton(tree, locale === 'en' ? 'Load strategy' : '载入策略').props.onClick(); tree = h.render(); assert.equal(textarea().props.value, prompt);
    change(tree, 'keyword', prompt + '字'); tree = h.render(); submit(tree); tree = h.render();
    assert.equal(flow(tree).props.stage, null); assert.equal(textarea().props['aria-invalid'], true);
    assert.ok(flow(tree).props.issues[0].includes('30,000'));
  }
  assert.equal(design.summarizeAcquisitionPrompt('  产品\n\n 客户\t 地区  '), '产品 客户 地区');
});

test('校验拒绝过长提示词、不支持的数量与失效字段，允许中英文正常检索', () => {
  const draft = { keyword: '医疗 equipment', quantity: 20, platforms: ['facebook'], marketing: '', fields: ['name'] };
  assert.deepEqual(design.acquisitionDraftIssues(draft), {});
  assert.equal(design.acquisitionDraftIssues({ ...draft, keyword: ' '.repeat(5) }).keyword, 'required');
  assert.equal(design.acquisitionDraftIssues({ ...draft, keyword: '字'.repeat(81) }).keyword, undefined);
  assert.equal(design.acquisitionDraftIssues({ ...draft, keyword: '字'.repeat(30_000) }).keyword, undefined);
  assert.equal(design.acquisitionDraftIssues({ ...draft, keyword: '字'.repeat(30_001) }).keyword, 'tooLong');
  assert.equal(design.acquisitionDraftIssues({ ...draft, quantity: NaN }).quantity, 'invalid');
  assert.equal(design.acquisitionDraftIssues({ ...draft, quantity: 999 }).quantity, 'invalid');
  assert.equal(design.acquisitionDraftIssues({ ...draft, platforms: ['removed-platform'] }).platforms, 'invalid');
  assert.equal(design.acquisitionDraftIssues({ ...draft, fields: ['removed-field'] }).fields, 'invalid');
  assert.equal(design.acquisitionDraftIssues({ ...draft, marketing: 'a'.repeat(501) }).marketing, 'tooLong');
});

test('滚动读线按板块位置选择当前步骤，向上滚动可返回，不把浏览标记为执行完成', () => {
  const sections = [{ step: 0, top: 100 }, { step: 1, top: 250 }, { step: 2, top: 800 }, { step: 3, top: 1100 }, { step: 4, top: 1450 }];
  for (const [line, expected] of [[0, 0], [249, 0], [250, 1], [900, 2], [1200, 3], [1500, 4], [300, 1], [100, 0]]) assert.equal(design.acquisitionStepAtPosition(sections, line), expected);
  const h = host(); let tree = h.render();
  elements(tree).find(node => node.props['data-acquisition-section'] === '3').props.onFocusCapture(); tree = h.render();
  assert.equal(flow(tree).props.activeStep, 3); assert.equal(flow(tree).props.stage, null); assert.equal(flow(tree).props.preview, null);
  const html = markup(tree); assert.ok(html.includes('当前查看')); assert.ok(!html.includes('data-flow-state="complete"'));
});


test('十组中英文真实截图及二十个WebP交付变体完整入库，品牌图片来自对应网站', () => {
 const manifest=JSON.parse(readFileSync(new URL('../public/media/ai-leads/workspace/assets.json',import.meta.url),'utf8'));
 assert.equal(manifest.assets.length,20);assert.equal(new Set(manifest.assets.map(item=>item.scene)).size,5);
 assert.deepEqual([...new Set(manifest.assets.map(item=>item.locale))].sort(),['en','zh']);
 for(const item of manifest.assets) {const bytes=readFileSync(new URL('../public/media/ai-leads/workspace/'+item.file,import.meta.url));assert.equal(bytes.toString('ascii',0,4),'RIFF');assert.equal(bytes.toString('ascii',8,12),'WEBP');assert.equal(createHash('sha256').update(bytes).digest('hex'),item.sha256);assert.equal(bytes.length,item.bytes);}
 const sources=JSON.parse(readFileSync(new URL('../public/media/platform-brands/sources.json',import.meta.url),'utf8'));assert.equal(sources.length,14);
 for(const item of sources) {assert.ok(item.source.startsWith('https://'));assert.ok(readFileSync(new URL('../public/media/platform-brands/'+item.file,import.meta.url)).length>100);}
});


test('宣传页客户数据入口直达数据板块，智能体深层入口继续使用原有账号工作台', async () => {
 const Page=load('../app/ai-leads/workspace/page.tsx',{'@/lib/page-seo-server':{},'@/components/ai-leads-workspace':{AiLeadsWorkspace(){}}, 'next/headers':{headers:async()=>new Headers()}, 'next/navigation':{redirect(){throw Error('Authenticated user must enter workspace');}}, '@/lib/ai-leads-access':{canAccessAiLeads:async()=>true}, '@/lib/ai-leads-navigation':leadsNavigation}).default;
 for(const [query,view] of [[{view:'tasks'},'history'],[{view:'history'},'history'],[{view:'campaigns'},'campaigns'],[{view:'sites'},'sites'],[{view:'operations'},'operations'],[{view:'statistics'},'statistics'],[{view:'customers'},'customers'],[{view:'leads'},'leads'],[{agent:'social'},'social'],[{agent:'marketing'},'marketing'],[{agent:'website'},'website'],[{view:'unknown'},'collect']]) assert.equal((await Page({searchParams:Promise.resolve(query)})).props.initialView,view);
 assert.ok(markup(host('landing').render()).includes('/ai-leads/workspace?view=customers'));
});

const entryClick = href => ({ button: 0, preventDefault() { this.prevented = true; }, currentTarget: { getAttribute: () => href } });
test('两种主题预览的工作台链接提前携带主题参数，登录点击不会被主题导航抢先处理', async () => {
  for (const sitePreview of ['classic', 'tech']) {
    const h = host('landing', 'zh-CN', { sitePreview, fetch: async () => Response.json({ authenticated: false }) });
    const links = elements(h.render()).filter(node => node.type === 'a' && node.props.href.startsWith('/ai-leads/workspace'));
    for (const link of links) {
      assert.equal(siteStyles.previewHref(link.props.href, sitePreview, 'https://workspace.invalid'), link.props.href);
      await link.props.onClick(entryClick(link.props.href));
      assert.ok(elements(h.render()).some(node => node.type === SignInDialog));
    }
  }
});
test('宣传页每个工作台入口均检查服务器会话，游客弹出登录且成功后保留深链与主题', async () => {
  for (const locale of ['zh-CN', 'en']) {
    const assigned = [], requests = [];
    const h = host('landing', locale, { window: { location: { assign: path => assigned.push(path) } }, async fetch(url, options) {
      requests.push({ url, options }); return Response.json({ authenticated: false });
    } });
    let tree = h.render();
    const links = elements(tree).filter(node => node.type === 'a' && node.props.href.startsWith('/ai-leads/workspace'));
    assert.equal(links.length, 7);
    for (const link of links) {
      const path = link.props.href + (link.props.href.includes('?') ? '&' : '?') + 'homeVersion=tech';
      await link.props.onClick(entryClick(path)); tree = h.render();
      const dialog = elements(tree).find(node => node.type === SignInDialog);
      assert.ok(dialog); assert.equal(assigned.length, 0);
      dialog.props.onSuccess(); assert.equal(assigned.pop(), path);
      dialog.props.onClose(); tree = h.render(); assert.ok(!elements(tree).some(node => node.type === SignInDialog));
    }
    assert.equal(requests.length, 7);
    for (const request of requests) { assert.equal(request.url, '/api/auth/session'); assert.equal(request.options.cache, 'no-store'); assert.equal(request.options.credentials, 'same-origin'); }
  }
});

test('已登录直接进入工作台，身份查询失败保持宣传页并允许重试，重复点击不并发请求', async () => {
  const assigned = []; let calls = 0, resolve;
  const h = host('landing', 'en', { window: { location: { assign: value => assigned.push(value) } }, fetch() {
    calls++; return new Promise(done => { resolve = done; });
  } });
  const start = () => elements(h.render()).find(node => node.type === 'a' && node.props.className === 'al-primary');
  const first = start().props.onClick(entryClick('/ai-leads/workspace'));
  await start().props.onClick(entryClick('/ai-leads/workspace')); assert.equal(calls, 1);
  resolve(Response.json({}, { status: 503 })); await first;
  assert.equal(assigned.length, 0); assert.ok(markup(h.render()).includes('Could not check your sign-in status'));
  const retry = start().props.onClick(entryClick('/ai-leads/workspace?agent=website'));
  resolve(Response.json({ authenticated: true })); await retry;
  assert.deepEqual(assigned, ['/ai-leads/workspace?agent=website']);
  assert.ok(!elements(h.render()).some(node => node.type === SignInDialog));
});

test('工作台页面服务端拦截游客并回到宣传页登录，保留智能体与主题，读取失败不放行', async () => {
  let allowed = false;
  const Page = load('../app/ai-leads/workspace/page.tsx', {
    '@/lib/page-seo-server': {}, '@/components/ai-leads-workspace': { AiLeadsWorkspace() {} },
    'next/headers': { headers: async () => new Headers({ cookie: 'session=test' }) },
    'next/navigation': { redirect(path) { throw Object.assign(Error('redirect'), { path }); } },
    '@/lib/ai-leads-access': { async canAccessAiLeads(request) { assert.equal(request.headers.get('cookie'), 'session=test'); if (allowed === 'error') throw Error('unavailable'); return allowed; } },
    '@/lib/ai-leads-navigation': leadsNavigation,
  }).default;
  const query = { agent: 'website', homeVersion: 'classic' };
  await assert.rejects(Page({ searchParams: Promise.resolve(query) }), error => {
    const url = new URL(error.path, 'https://example.test');
    assert.equal(url.pathname, '/ai-leads'); assert.equal(url.searchParams.get('login'), '1');
    assert.equal(url.searchParams.get('returnTo'), '/ai-leads/workspace?agent=website&homeVersion=classic');
    assert.equal(url.searchParams.get('homeVersion'), 'classic'); return true;
  });
  allowed = true; assert.equal((await Page({ searchParams: Promise.resolve(query) })).props.initialView, 'website');
  allowed = 'error'; await assert.rejects(Page({}), /unavailable/);
});

test('工作台身份检查只接受已验证且有效的账户，禁用或不存在的用户不能进入', async () => {
  let phone = null, status = 'active', reads = 0;
  const access = load('../lib/ai-leads-access.ts', {
    '@/db/setup': { getVerifiedSessionPhone: () => phone },
    '@/db/mysql-runtime': { env: { DB: { prepare(sql) { assert.equal(sql, 'SELECT status FROM users WHERE phone=?'); reads++; return { bind(value) { assert.equal(value, phone); return this; }, async first() { return status === null ? null : { status }; } }; } } } },
  });
  const request = new Request('https://example.test/ai-leads/workspace');
  assert.equal(await access.canAccessAiLeads(request), false); assert.equal(reads, 0);
  phone = '13800000000';
  for (const value of [null, 'disabled', 'inactive', 'active']) { status = value; assert.equal(await access.canAccessAiLeads(request), value === 'active'); }
});

test('登录回跳只允许本地工作台，外链与其他路径不能借登录弹窗跳转', async () => {
  const Page = load('../app/ai-leads/page.tsx', { '@/lib/page-seo-server': {}, '@/components/ai-leads-landing': { AiLeadsLanding() {} }, '@/lib/ai-leads-navigation': leadsNavigation }).default;
  for (const path of ['https://evil.test', '//evil.test', '/\\evil.test', '/admin', '/api/auth/session', '/ai-leads/workspace/../elsewhere', '/ai-leads/workspace\n']) {
    assert.equal(leadsNavigation.aiLeadsWorkspacePath(path), '');
    assert.equal((await Page({ searchParams: Promise.resolve({ login: '1', returnTo: path }) })).props.loginTarget, '/ai-leads/workspace');
  }
  assert.equal((await Page({})).props.loginTarget, undefined);
  const target = '/ai-leads/workspace?view=tasks&homeVersion=tech';
  assert.equal((await Page({ searchParams: Promise.resolve({ login: '1', returnTo: target }) })).props.loginTarget, target);
  const h = host('landing', 'zh-CN', {}, { loginTarget: target });
  assert.ok(elements(h.render()).some(node => node.type === SignInDialog));
});

test('登录弹窗沿用验证码接口，验证失败不进入后台，成功才通知账户并继续', async () => {
  let cursor = 0, notifications = 0, successes = 0, verifyAllowed = false; const slots = [], requests = [];
  const react = { ...React, useId: () => 'sign-in', useEffect() {}, useRef(value) { const index = cursor++; return slots[index] ??= { current: value }; }, useState(value) {
    const index = cursor++; if (!(index in slots)) slots[index] = value; return [slots[index], next => { slots[index] = typeof next === 'function' ? next(slots[index]) : next; }];
  } };
  const Component = load('../components/account-sign-in-dialog.tsx', { react, './language-provider': { useI18n: () => ({ locale: 'en', t: value => value }) }, '../lib/account-client': { notifyAccountChanged() { notifications++; } } }, { async fetch(url, options) {
    requests.push({ url, data: JSON.parse(options.body) });
    return url.endsWith('send-code') ? Response.json({ ok: true, registered: false, demoCode: '123456' }) : verifyAllowed ? Response.json({ ok: true }) : Response.json({ message: 'Invalid code' }, { status: 400 });
  } }).AccountSignInDialog;
  const render = () => { cursor = 0; return Component({ onClose() {}, onSuccess() { successes++; } }); };
  let tree = render(); change(tree, 'phone', '13800000000'); tree = render();
  await findButton(tree, 'Send code').props.onClick();
  // The click handler starts an async request; allow its mocked response to settle.
  await new Promise(resolve => setImmediate(resolve)); tree = render();
  assert.ok(elements(tree).some(node => node.props.name === 'email' && node.props.required));
  change(tree, 'email', 'new@example.com'); tree = render();
  elements(tree).find(node => node.type === 'form').props.onSubmit({ preventDefault() {} });
  await new Promise(resolve => setImmediate(resolve)); tree = render();
  assert.equal(successes, 0); assert.equal(notifications, 0); assert.ok(markup(tree).includes('Invalid code'));
  verifyAllowed = true; elements(tree).find(node => node.type === 'form').props.onSubmit({ preventDefault() {} });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(successes, 1); assert.equal(notifications, 1);
  assert.deepEqual(requests.at(-1), { url: '/api/auth/verify', data: { phone: '13800000000', code: '123456', email: 'new@example.com' } });
});

test('标签编辑支持多项、去重、删除和输入法，回车添加不提交外层备注表单', () => {
  for (const locale of ['zh-CN', 'en']) {
    const h = tagEditorHost(locale); let tree = h.render();
    const input = () => elements(tree).find(node => node.type === 'input');
    input().props.onChange({ target: { value: '经销商, 高意向' } }); tree = h.render();
    let prevented = false;
    input().props.onKeyDown({ key: 'Enter', nativeEvent: { isComposing: true }, preventDefault() { throw Error('IME composition must continue'); } });
    assert.equal(h.tags().length, 0);
    input().props.onKeyDown({ key: 'Enter', nativeEvent: { isComposing: false }, preventDefault() { prevented = true; } }); tree = h.render();
    assert.equal(prevented, true); assert.deepEqual(Array.from(h.tags(), tag => tag.zh), ['经销商', '高意向']); assert.equal(input().props.value, '');
    input().props.onChange({ target: { value: '经销商' } }); tree = h.render();
    findButton(tree, locale === 'en' ? 'Add tags' : '添加标签').props.onClick(); tree = h.render();
    assert.equal(h.tags().length, 2); assert.ok(elements(tree).some(node => node.props.role === 'alert'));
    elements(tree).find(node => node.type === 'button' && node.props['aria-label']?.includes('经销商')).props.onClick(); tree = h.render();
    assert.deepEqual(Array.from(h.tags(), tag => tag.zh), ['高意向']); assert.ok(!elements(tree).some(node => node.props.role === 'alert'));
    assert.ok(elements(tree).filter(node => node.type === 'button').every(node => node.props.type === 'button'));
  }
});

test('线索备注和多标签可保存及筛选，转换客户保留草稿标签、AI备注、国家与原始时间', () => {
  const record = structuredClone(workspaceDesign.sampleProspects[0]); record.status = 'new';
  const h = leadPanelHost([record]); let tree = h.render();
  assert.ok(elements(tree).some(node => node.props.className === 'lm-fields-trigger')); assert.ok(!elements(tree).some(node => node.props.className === 'lm-field-settings')); assert.ok(!text(elements(tree).find(node => node.props.className === 'lm-pool-heading')).includes('示例数据'));
  const card = elements(tree).find(node => node.props.className === 'lm-table');
  for (const label of ['AI备注', '跟进备注', '客户标签', '国家/地区', '挖掘时间', '创建时间']) assert.ok(text(card).includes(label));
  findButton(tree, '查看详情').props.onClick(); tree = h.render();
  assert.ok(text(elements(tree).find(node => node.props.className === 'lm-ai-note')).includes(record.aiNote.zh));
  elements(tree).find(node => node.type.name === 'LeadTagsEditor').props.onChange([{ zh: '自定义渠道', en: '自定义渠道' }, { zh: '重点跟进', en: 'Priority follow-up' }]);
  elements(tree).find(node => node.type === 'textarea').props.onChange({ target: { value: '  周五回访  ' } }); tree = h.render(); submit(tree); tree = h.render();
  const updated = h.records()[0]; assert.equal(updated.note, '周五回访'); assert.deepEqual(updated.tags.map(tag => tag.zh), ['自定义渠道', '重点跟进']);
  for (const key of ['aiNote', 'country', 'minedAt', 'createdAt']) assert.deepEqual(updated[key], record[key]);
  elements(tree).find(node => node.props['aria-label'] === '筛选客户标签').props.onChange({ target: { value: '自定义渠道' } }); tree = h.render();
  assert.equal(elements(tree).filter(node => node.props['data-lead-id']).length, 1);
  findButton(tree, '查看详情').props.onClick(); tree = h.render();
  elements(tree).find(node => node.type.name === 'LeadTagsEditor').props.onChange([{ zh: '转客户前追加', en: 'Added before conversion' }]);
  elements(tree).find(node => node.type === 'textarea').props.onChange({ target: { value: '转换前未保存的备注' } }); tree = h.render();
  const dialog = elements(tree).find(node => node.type.name === 'WorkspaceDialog'); findButton(dialog, '转为客户').props.onClick(); tree = h.render();
  const converted = h.records()[0]; assert.equal(converted.note, '转换前未保存的备注'); assert.equal(converted.tags[0].zh, '转客户前追加');
  assert.equal(converted.status, 'converted'); for (const key of ['aiNote', 'country', 'minedAt', 'createdAt']) assert.deepEqual(converted[key], record[key]);
});

test('客户卡片和列表携带多标签，客户详情编辑备注与标签不覆盖AI资料及时间', () => {
  const record = workspaceDesign.sampleCustomers[0], h = customerPanelHost([record]); let tree = h.render();
  assert.ok(elements(tree).some(node => node.type.name === 'LeadTagList' && node.props.tags.length > 1));
  findButton(tree, '查看客户').props.onClick(); tree = h.render();
  assert.ok(text(elements(tree).find(node => node.props.className === 'lm-ai-note')).includes(record.aiNote.zh));
  elements(tree).find(node => node.type.name === 'LeadTagsEditor').props.onChange([{ zh: '合作客户', en: 'Partner' }]);
  elements(tree).find(node => node.type === 'textarea').props.onChange({ target: { value: '已沟通' } }); tree = h.render(); submit(tree); tree = h.render();
  assert.equal(h.records()[0].note, '已沟通'); assert.equal(h.records()[0].tags[0].zh, '合作客户');
  for (const key of ['aiNote', 'country', 'minedAt', 'createdAt']) assert.deepEqual(h.records()[0][key], record[key]);
  elements(tree).find(node => node.props['aria-label'] === '列表模式').props.onClick(); tree = h.render();
  assert.ok(elements(tree).some(node => node.type === 'th' && text(node) === '客户标签'));
});

test('线索表格保留完整资料和行标题，隐藏字段同步收窄表格，状态与选择仍可操作', () => {
  for (const locale of ['zh-CN', 'en']) {
    const tr = (zh, en) => locale === 'en' ? en : zh;
    const records = workspaceDesign.sampleProspects, h = leadPanelHost(records, locale); let tree = h.render();
    const rows = () => elements(tree).filter(node => node.type === 'tr' && node.props['data-lead-id']);
    const table = () => elements(tree).find(node => node.type === 'table');
    assert.equal(rows().length, records.length);
    assert.equal(table().props['aria-label'], tr('线索列表', 'Lead list'));
    assert.equal(elements(tree).find(node => node.props.className === 'lm-table-scroll').props.tabIndex, 0);
    const head = elements(tree).find(node => node.type === 'thead');
    assert.ok(elements(head).filter(node => node.type === 'th').every(node => node.props.scope === 'col'));
    for (let index = 0; index < rows().length; index++) {
      const row = rows()[index], record = records[index];
      assert.equal(row.type, 'tr');
      assert.ok(elements(row).some(node => node.type === 'th' && node.props.scope === 'row' && text(node).includes(record.name.replace(' · 示例', ''))));
      for (const value of [record.accountId, record.email, record.platform, locale === 'en' ? record.country.en : record.country.zh, locale === 'en' ? record.aiNote.en : record.aiNote.zh]) assert.ok(text(row).includes(value));
      assert.equal(elements(row).filter(node => node.type === 'time').length, 2);
      assert.equal(elements(row).find(node => node.type.name === 'LeadTagList').props.max, 3);
      const coverage = leadManagement.leadFieldCoverage(record);
      assert.ok(text(row).includes(tr(`字段 ${coverage.available}/${coverage.requested} 已获取`, `${coverage.available}/${coverage.requested} fields available`)));
    }
    const firstId = rows()[0].props['data-lead-id'];
    elements(rows()[0]).find(node => node.type === 'input').props.onChange(); tree = h.render();
    assert.equal(rows()[0].props['data-selected'], true);
    elements(rows()[0]).find(node => node.type === 'select').props.onChange({ target: { value: 'followup' } }); tree = h.render();
    assert.equal(h.records().find(record => record.id === firstId).status, 'followup');
    const widthBefore = table().props.style.minWidth;
    tree = openLeadFields(h, tree);
    const settings = elements(tree).find(node => node.props.className === 'lm-field-settings');
    const label = elements(settings).find(node => node.type === 'label' && text(node) === tr('主页介绍', 'Profile bio'));
    elements(label).find(node => node.type === 'input').props.onChange(); tree = h.render();
    assert.ok(!elements(rows()[0]).some(node => node.props['data-lead-field'] === 'bio'));
    assert.ok(table().props.style.minWidth < widthBefore);
    findButton(rows()[0], tr('查看详情', 'View details')).props.onClick(); tree = h.render();
    assert.ok(elements(tree).some(node => node.props['data-field'] === 'bio'));
  }
});

function columnSizingHarness(h) {
  let tree = h.render(), captured = false, captureId = null;
  const measured = {};
  const columns = () => elements(tree).filter(node => node.type === 'col' && node.props['data-column-key']);
  const handle = key => elements(elements(tree).find(node => node.type === 'th' && node.props['data-column-key'] === key)).find(node => node.props.role === 'separator');
  const width = key => columns().find(node => node.props['data-column-key'] === key)?.props.style.width;
  const target = { focus() {}, closest() { return { querySelectorAll() { return columns().map(column => ({ dataset: { columnKey: column.props['data-column-key'] }, getBoundingClientRect() { return { width: measured[column.props['data-column-key']] ?? column.props.style.width }; } })); } }; }, setPointerCapture(id) { captured = true; captureId = id; }, hasPointerCapture(id) { return captured && id === captureId; }, releasePointerCapture() { captured = false; } };
  const pointer = (pointerId, clientX, extra = {}) => ({ pointerId, clientX, button: 0, isPrimary: true, currentTarget: target, preventDefault() {}, ...extra });
  return { handle, width, measured, pointer, captured: () => captured, tree: () => tree, openFields() { tree = openLeadFields(h, tree); return tree; }, render() { tree = h.render(); return tree; }, key(key, column, shiftKey = false) { let prevented = false; handle(column).props.onKeyDown({ key, shiftKey, currentTarget: target, preventDefault() { prevented = true; }, stopPropagation() {} }); this.render(); return prevented; } };
}

test('表头拖动按实际列宽起算，支持范围限制、取消及丢失捕获，拖动不改写线索', () => {
  const h = leadPanelHost(workspaceDesign.sampleProspects), r = columnSizingHarness(h), original = structuredClone(h.records());
  const rootChildren = React.Children.toArray(r.tree().props.children);
  assert.equal(rootChildren[0].props.className, 'lm-metrics-panel'); assert.equal(rootChildren[1].props.className, 'lm-panel');
  assert.equal(elements(rootChildren[0]).filter(node => node.props.className === 'lm-metric').length, 4);
  r.handle('account').props.onPointerDown(r.pointer(1, 100, { button: 2 })); r.render(); assert.equal(r.captured(), false);
  r.measured.account = 260;
  r.handle('account').props.onPointerDown(r.pointer(1, 100)); r.render(); assert.equal(r.captured(), true); assert.equal(r.width('account'), 260);
  delete r.measured.account;
  r.handle('account').props.onPointerMove(r.pointer(2, 300)); r.render(); assert.equal(r.width('account'), 260);
  r.handle('account').props.onPointerMove(r.pointer(1, 160)); r.render(); assert.equal(r.width('account'), 320);
  assert.equal(r.handle('account').props['aria-valuenow'], 320);
  r.handle('account').props.onPointerMove(r.pointer(1, 9999)); r.render(); assert.equal(r.width('account'), r.handle('account').props['aria-valuemax']);
  r.handle('account').props.onPointerUp(r.pointer(1, 160)); r.render(); assert.equal(r.width('account'), 320); assert.equal(r.captured(), false);
  r.handle('account').props.onLostPointerCapture(r.pointer(1, 160)); r.render(); assert.equal(r.width('account'), 320);
  r.handle('account').props.onPointerDown(r.pointer(3, 100)); r.render(); r.handle('account').props.onPointerMove(r.pointer(3, -999)); r.render();
  assert.equal(r.width('account'), r.handle('account').props['aria-valuemin']);
  r.handle('account').props.onPointerCancel(r.pointer(3, -999)); r.render(); assert.equal(r.width('account'), 320); assert.equal(r.captured(), false);
  r.handle('account').props.onPointerDown(r.pointer(4, 100)); r.render(); r.handle('account').props.onPointerMove(r.pointer(4, 180)); r.render();
  assert.equal(r.width('account'), 400); assert.equal(r.key('Escape', 'account'), true); assert.equal(r.width('account'), 320);
  r.handle('account').props.onPointerDown(r.pointer(5, 100)); r.render(); r.handle('account').props.onPointerMove(r.pointer(5, 180)); r.render();
  r.handle('account').props.onLostPointerCapture(r.pointer(5, 180)); r.render(); assert.equal(r.width('account'), 320);
  assert.deepEqual(h.records(), original); assert.equal(h.updates.length, 0); assert.equal(h.conversions.length, 0);
});

test('列宽可用键盘微调、双击及按钮恢复，筛选和字段隐藏不丢失已调宽度', () => {
  for (const locale of ['zh-CN', 'en']) {
    const tr = (zh, en) => locale === 'en' ? en : zh;
    const h = leadPanelHost(workspaceDesign.sampleProspects, locale), r = columnSizingHarness(h);
    assert.equal(findButton(r.tree(), tr('恢复列宽', 'Reset widths')).props.disabled, true);
    assert.equal(r.handle('notes').props['aria-controls'], elements(r.tree()).find(node => node.type === 'table').props.id);
    assert.equal(r.key('ArrowRight', 'account'), true); assert.equal(r.width('account'), 246);
    r.key('ArrowRight', 'notes'); assert.equal(r.width('notes'), 316);
    r.key('ArrowRight', 'notes', true); assert.equal(r.width('notes'), 364);
    r.key('Home', 'notes'); assert.equal(r.width('notes'), r.handle('notes').props['aria-valuemin']);
    r.key('End', 'notes'); assert.equal(r.width('notes'), r.handle('notes').props['aria-valuemax']);
    r.key('ArrowRight', 'notes'); assert.equal(r.width('notes'), r.handle('notes').props['aria-valuemax']);
    r.handle('notes').props.onDoubleClick(r.pointer(9, 0)); r.render(); assert.equal(r.width('notes'), 300); assert.equal(r.width('account'), 246);
    r.key('ArrowRight', 'notes');
    r.openFields();
    const settings = elements(r.tree()).find(node => node.props.className === 'lm-field-settings');
    const bio = elements(settings).find(node => node.type === 'label' && text(node) === tr('主页介绍', 'Profile bio'));
    elements(bio).find(node => node.type === 'input').props.onChange(); r.render(); assert.equal(r.width('bio'), undefined); assert.equal(r.width('notes'), 316);
    findButton(r.tree(), tr('清除筛选', 'Clear filters')).props.onClick(); r.render(); assert.equal(r.width('notes'), 316);
    findButton(r.tree(), tr('恢复列宽', 'Reset widths')).props.onClick(); r.render();
    assert.equal(r.width('account'), 230); assert.equal(r.width('notes'), 300); assert.equal(r.width('bio'), undefined);
    assert.equal(findButton(r.tree(), tr('恢复列宽', 'Reset widths')).props.disabled, true);
  }
});

function bindFieldPopup(tree) {
  const popup = elements(tree).find(node => node.props['data-fields-popover']);
  const node = new LeadUiNode(), input = new LeadUiNode(); node.firstInput = input; node.children.add(input); popup.props.ref.current = node;
  return { popup, node, input };
}
test('筛选分为两行，全选位于首列表头，勾选计数在翻页和筛选后准确清零且不修改线索', () => {
  for (const locale of ['zh-CN', 'en']) {
    const tr = (zh, en) => locale === 'en' ? en : zh;
    const records = Array.from({ length:12 }, (_, index) => ({ ...structuredClone(workspaceDesign.sampleProspects[index % 4]), id:`selection-${index}`, status:index % 2 ? 'qualified' : 'new' }));
    const h = leadPanelHost(records, locale); let tree = h.render();
    const rows = () => elements(tree).filter(node => node.props['data-lead-id']);
    const selectedCount = () => text(elements(tree).find(node => node.props.className === 'lm-selected-count'));
    const expectedCount = count => tr(`已勾选 ${count} 条线索`, `${count} leads selected`);
    const selectAll = () => elements(elements(tree).find(node => node.type === 'thead')).find(node => node.type === 'input');
    const checkHeader = (checked, indeterminate) => {
      const checkbox = selectAll(), node = { indeterminate:false }; checkbox.props.ref(node);
      assert.equal(checkbox.props.checked, checked); assert.equal(node.indeterminate, indeterminate);
      assert.equal(checkbox.props['aria-label'], tr('选择当前页全部线索', 'Select all leads on this page'));
    };
    const conditions = elements(tree).find(node => node.props.className === 'lm-filter-conditions');
    const filterRows = elements(conditions).filter(node => node.props.className?.split(' ').includes('lm-filter-row'));
    assert.equal(filterRows.length, 2);
    for (const row of filterRows) assert.equal(elements(row).filter(node => node.type === 'input' || node.type === 'select').length, 3);
    assert.equal(elements(conditions).filter(node => node.type === 'input' || node.type === 'select').length, 6);
    assert.ok(elements(filterRows[1]).some(node => node.type === 'button' && text(node) === tr('清除筛选', 'Clear filters')));
    assert.ok(!elements(tree).some(node => node.props.className === 'lm-status-tabs'));
    assert.ok(!elements(elements(tree).find(node => node.props.className === 'lm-result-bar')).some(node => node.type === 'input'));
    assert.equal(selectedCount(), expectedCount(0)); checkHeader(false, false); assert.equal(rows().length, 10);

    elements(rows()[0]).find(node => node.type === 'input').props.onChange(); tree = h.render();
    assert.equal(selectedCount(), expectedCount(1)); checkHeader(false, true);
    selectAll().props.onChange({ target:{ checked:true } }); tree = h.render();
    assert.equal(selectedCount(), expectedCount(10)); checkHeader(true, false);
    assert.ok(rows().every(row => elements(row).find(node => node.type === 'input').props.checked));
    elements(rows()[0]).find(node => node.type === 'input').props.onChange(); tree = h.render();
    assert.equal(selectedCount(), expectedCount(9)); checkHeader(false, true);
    selectAll().props.onChange({ target:{ checked:false } }); tree = h.render();
    assert.equal(selectedCount(), expectedCount(0)); checkHeader(false, false);
    selectAll().props.onChange({ target:{ checked:true } }); tree = h.render();
    elements(tree).find(node => node.props['aria-label'] === tr('下一页线索', 'Next lead page')).props.onClick(); tree = h.render();
    assert.equal(rows().length, 2); assert.equal(selectedCount(), expectedCount(0)); checkHeader(false, false);
    selectAll().props.onChange({ target:{ checked:true } }); tree = h.render(); assert.equal(selectedCount(), expectedCount(2));

    const status = () => elements(tree).find(node => node.type === 'select' && node.props['aria-label'] === tr('筛选线索状态', 'Filter lead status'));
    assert.equal(elements(status()).filter(node => node.type === 'option').length, 5);
    status().props.onChange({ target:{ value:'qualified' } }); tree = h.render();
    assert.equal(rows().length, 6); assert.equal(selectedCount(), expectedCount(0)); checkHeader(false, false);
    assert.ok(rows().every(row => elements(row).find(node => node.type === 'select').props.value === 'qualified'));
    selectAll().props.onChange({ target:{ checked:true } }); tree = h.render(); assert.equal(selectedCount(), expectedCount(6));
    elements(tree).find(node => node.props['aria-label'] === tr('搜索线索', 'Search leads')).props.onChange({ target:{ value:'no-such-lead-123' } }); tree = h.render();
    assert.equal(rows().length, 0); assert.equal(selectedCount(), expectedCount(0)); assert.ok(elements(tree).some(node => node.props.className === 'lm-fields-trigger'));
    assert.equal(selectAll().props.disabled, true); checkHeader(false, false);
    findButton(tree, tr('清除筛选', 'Clear filters')).props.onClick(); tree = h.render();
    assert.equal(rows().length, 10); assert.equal(status().props.value, 'all'); assert.equal(selectedCount(), expectedCount(0));
    assert.deepEqual(h.records(), records); assert.equal(h.updates.length, 0); assert.equal(h.conversions.length, 0);
  }
});

test('批量操作与计数、恢复列宽常显同一工具栏，选择已转换客户时禁用写入，批量转换只处理其他线索', () => {
  for (const locale of ['zh-CN', 'en']) {
    const tr = (zh, en) => locale === 'en' ? en : zh;
    const records = workspaceDesign.sampleProspects.slice(0, 2).map((record, index) => ({ ...structuredClone(record), status:index ? 'new' : 'converted' }));
    const h = leadPanelHost(records, locale); let tree = h.render();
    const toolbar = () => elements(tree).find(node => node.props.className === 'lm-result-bar');
    const actions = () => elements(toolbar()).find(node => node.props.className === 'lm-batch-actions');
    const buttons = () => elements(actions()).filter(node => node.type === 'button');
    const rows = () => elements(tree).filter(node => node.props['data-lead-id']);
    const count = () => text(elements(toolbar()).find(node => node.props.className === 'lm-selected-count'));
    assert.equal(buttons().length, 4); assert.ok(buttons().every(node => node.props.disabled));
    assert.ok(findButton(toolbar(), tr('恢复列宽', 'Reset widths'))); assert.ok(count().includes('0'));
    const choose = id => elements(rows().find(node => node.props['data-lead-id'] === id)).find(node => node.type === 'input').props.onChange();
    choose(records[0].id); tree = h.render();
    assert.ok(buttons().slice(0, 3).every(node => node.props.disabled)); assert.equal(buttons()[3].props.disabled, false); assert.ok(count().includes('1'));
    choose(records[1].id); tree = h.render(); assert.ok(buttons().every(node => !node.props.disabled)); assert.ok(count().includes('2'));
    findButton(actions(), tr('转为客户', 'Convert to customers')).props.onClick(); tree = h.render();
    assert.deepEqual(h.conversions, [records[1].id]); assert.equal(h.updates.length, 0);
    assert.ok(h.records().every(record => record.status === 'converted'));
    assert.equal(buttons().length, 4); assert.ok(buttons().every(node => node.props.disabled)); assert.ok(count().includes('0'));
    assert.ok(findButton(toolbar(), tr('恢复列宽', 'Reset widths')));
    elements(tree).find(node => node.props['aria-label'] === tr('搜索线索', 'Search leads')).props.onChange({ target:{ value:'no-such-lead-123' } }); tree = h.render();
    assert.equal(rows().length, 0); assert.equal(buttons().length, 4); assert.ok(buttons().every(node => node.props.disabled));
    assert.ok(findButton(toolbar(), tr('恢复列宽', 'Reset widths')));
  }
});

test('字段展示位于加宽的操作表头，下拉中可连续勾选，Esc和外部点击关闭并清理监听', () => {
  for (const locale of ['zh-CN', 'en']) {
    const tr = (zh, en) => locale === 'en' ? en : zh;
    const h = leadPanelHost(workspaceDesign.sampleProspects, locale); let tree = h.render();
    const action = elements(tree).find(node => node.type === 'th' && node.props['data-column-key'] === 'actions');
    assert.ok(elements(action).some(node => node.props.className === 'lm-fields-trigger'));
    assert.equal(elements(tree).find(node => node.type === 'col' && node.props['data-column-key'] === 'actions').props.style.width, 220);
    const summary = elements(tree).find(node => node.props.className === 'lm-results-summary');
    assert.ok(!elements(summary).some(node => node.props.className === 'lm-fields-trigger'));
    assert.ok(!elements(elements(tree).find(node => node.props.className === 'lm-filter-conditions')).some(node => node.props.className === 'lm-field-settings'));
    const trigger = new LeadUiNode({ top:250, bottom:284, left:410, right:510 }); tree = openLeadFields(h, tree, trigger);
    let bound = bindFieldPopup(tree); assert.equal(bound.popup.props.role, 'dialog');
    assert.equal(bound.popup.props.style.left, 410);
    assert.equal(elements(bound.popup).filter(node => node.type === 'input').length, 6);
    assert.ok(elements(bound.popup).some(node => node.type === 'input' && node.props.disabled));
    assert.ok(!elements(elements(tree).find(node => node.props.className === 'lm-panel')).some(node => node.props['data-fields-popover']));
    h.runEffect(); assert.equal(h.listeners(), 5); assert.equal(bound.input.focused, true);
    for (const [zh, en] of [['邮箱', 'Email'], ['手机号', 'Phone number']]) {
      const popup = elements(tree).find(node => node.props['data-fields-popover']);
      const label = elements(popup).find(node => node.type === 'label' && text(node) === tr(zh, en));
      elements(label).find(node => node.type === 'input').props.onChange(); tree = h.render();
      assert.equal(elements(tree).find(node => node.props.className === 'lm-fields-trigger').props['aria-expanded'], true);
    }
    assert.ok(!elements(tree).some(node => node.type === 'th' && node.props['data-column-key'] === 'contacts'));
    h.dispatchDocument('pointerdown', { target:bound.input }); tree = h.render(); assert.ok(elements(tree).some(node => node.props['data-fields-popover']));
    let prevented = false; h.dispatchDocument('keydown', { key:'Escape', preventDefault() { prevented = true; }, stopPropagation() {} }); tree = h.render(); h.runEffect();
    assert.equal(prevented, true); assert.equal(trigger.focused, true); assert.equal(h.listeners(), 0); assert.ok(!elements(tree).some(node => node.props['data-fields-popover']));
    trigger.focused = false; tree = openLeadFields(h, tree, trigger); bound = bindFieldPopup(tree); h.runEffect();
    h.dispatchDocument('pointerdown', { target:new LeadUiNode() }); tree = h.render(); h.runEffect(); assert.equal(trigger.focused, false); assert.equal(h.listeners(), 0);
    tree = openLeadFields(h, tree, trigger); bindFieldPopup(tree); h.runEffect(); h.dispose(); assert.equal(h.listeners(), 0);
  }
});

test('字段下拉贴合表头并限制在视口内，滚动下拉内容保持打开，页面滚动或缩放关闭', () => {
  const h = leadPanelHost(workspaceDesign.sampleProspects); h.uiWindow.innerWidth = 280; h.uiWindow.innerHeight = 320;
  let tree = openLeadFields(h, h.render(), new LeadUiNode({ top:290, bottom:318, left:255, right:275 }));
  let bound = bindFieldPopup(tree); h.runEffect();
  const style = bound.popup.props.style;
  assert.ok(style.left >= 0 && style.left + style.width <= 280); assert.ok(style.top >= 0 && style.top + style.maxHeight <= 320);
  h.dispatchWindow('scroll', { target:bound.node }); tree = h.render(); assert.ok(elements(tree).some(node => node.props['data-fields-popover']));
  h.dispatchWindow('scroll', { target:new LeadUiNode() }); tree = h.render(); h.runEffect(); assert.ok(!elements(tree).some(node => node.props['data-fields-popover']));
  tree = openLeadFields(h, tree); bound = bindFieldPopup(tree); h.runEffect(); h.dispatchWindow('resize', {}); tree = h.render(); h.runEffect();
  assert.ok(!elements(tree).some(node => node.props['data-fields-popover'])); assert.equal(h.listeners(), 0);
});
