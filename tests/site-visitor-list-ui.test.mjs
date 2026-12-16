import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { visitorLoader, siteA } from './helpers/site-visitor-fixture.mjs';

function elements(node) { return !node || typeof node !== 'object' ? [] : [node, ...React.Children.toArray(node.props?.children).flatMap(elements)]; }
function text(node) { return typeof node === 'string' || typeof node === 'number' ? String(node) : React.Children.toArray(node?.props?.children).map(text).join(''); }
const button = (tree, value) => elements(tree).find(node => node.type === 'button' && text(node) === value);
const settle = () => new Promise(resolve => setImmediate(resolve));
function fixture(locale = 'zh-CN', deferred = false) {
  const translations = visitorLoader()('lib/i18n.ts'), t = translations.translator(locale);
  const frame = () => ({ states:[], cursor:0, effects:[], cleanup:undefined });
  const root = frame(), detail = frame(), dialog = frame(); let owner = root, failDelete = false;
  const requests = [], pending = [];
  let rows = [{ day:'2026-12-14', ip:'203.0.113.1', customerId:'V000000000001', countries:['CN'], devices:['desktop'], browsers:['Chrome'], durationSeconds:12, measuredVisits:1, visits:1, pages:1, firstAt:'2026-12-14T05:00:00Z', lastAt:'2026-12-14T05:00:00Z' }];
  const react = { ...React, useState(initial) { const current = owner, index = current.cursor++; if (!(index in current.states)) current.states[index] = typeof initial === 'function' ? initial() : initial; return [current.states[index], value => { current.states[index] = typeof value === 'function' ? value(current.states[index]) : value; }]; }, useEffect(callback) { owner.effects.push(callback); }, useRef(value) { const index = owner.cursor++; return owner.states[index] ??= { current:value }; }, useId:() => 'visitor-dialog' };
  const component = visitorLoader({ react, './language-provider':{ useI18n:() => ({ locale, t }) }, '../lib/site-analysis-client':{ async siteAnalysisRequest(path, options) {
    requests.push({ path, options });
    if (options.method === 'POST') { if (failDelete) throw new Error('模拟删除失败'); rows = []; return { deletedVisitors:1, deletedVisits:1 }; }
    if (deferred) return new Promise(resolve => pending.push(resolve));
    if (path.includes('&visitor=')) return { details:{ rows:[{ id:'event-1', ip:'203.0.113.1', country:'CN', device:'desktop', browser:'Chrome', module:'Products', path:'/products', durationSeconds:12, at:'2026-12-14T05:00:00Z' }], total:1, page:1, pageSize:20, customerId:'V000000000001', activityReady:true } };
    return { visitors:{ rows, total:rows.length, page:1, pageSize:20, activityReady:true, summary:{ uniqueIps:rows.length ? 24 : 0, pageviews:rows.length ? 120 : 0, countries:rows.length ? 3 : 0, averageDurationSeconds:rows.length ? 12.5 : null, measuredVisits:rows.length ? 100 : 0 } } };
  } } })('components/site-visitor-list.tsx');
  function renderComponent(component, props, current) { owner = current; owner.cursor = 0; owner.effects = []; return component(props); }
  const render = () => renderComponent(component.SiteVisitorList, { siteId:siteA, toolId:50 }, root);
  const renderDetails = () => { const child = elements(render()).find(node => node.type.name === 'VisitorDetails'); return renderComponent(child.type, child.props, detail); };
  const renderDialog = () => { const child = renderDetails(); return renderComponent(child.type, child.props, dialog); };
  function start(current) { current.cleanup?.(); current.cleanup = current.effects[0](); }
  return { t, requests, pending, render, renderDetails, renderDialog, rows:() => rows,
    failDelete(value) { failDelete = value; },
    start() { render(); start(root); },
    async load() { render(); start(root); await settle(); return render(); },
    async loadDetails() { renderDetails(); start(detail); await settle(); return renderDetails(); },
    dispose() { root.cleanup?.(); detail.cleanup?.(); },
  };
}

test('访客列表展示所需汇总字段与北京时间，详情按同一日期/IP读取，未勾选无法删除', async () => {
  for (const locale of ['zh-CN','en']) {
    const f = fixture(locale); let tree = await f.load();
    for (const label of ['客户编号','统计日期','IP地址','国家','访问终端','浏览器名称','停留时间(秒)','访问时间','访问页面数','操作']) assert.ok(text(tree).includes(f.t(label)), label);
    assert.ok(text(tree).includes('2026-12-14 13:00:00')); assert.ok(text(tree).includes('203.0.113.1')); assert.equal(button(tree, f.t('批量删除')).props.disabled, true);
    button(tree, f.t('详情')).props.onClick(); tree = await f.loadDetails();
    assert.ok(text(tree).includes('/products')); assert.ok(text(tree).includes('Products')); assert.ok(text(tree).includes('2026-12-14 13:00:00'));
    const query = new URLSearchParams(f.requests.at(-1).path); assert.equal(query.get('visitor'), siteA); assert.equal(query.get('day'), '2026-12-14'); assert.equal(query.get('ip'), '203.0.113.1');
    f.dispose();
  }
});

test('勾选后需确认才删除，取消不发请求，失败保留选择与弹窗，成功清空选择并重新读取', async () => {
  const f = fixture(); let tree = await f.load();
  elements(tree).find(node => node.props['aria-label'] === '全选当前页访客').props.onChange({ target:{ checked:true } }); tree = f.render();
  assert.equal(button(tree, '批量删除').props.disabled, false); button(tree, '批量删除').props.onClick(); tree = f.render();
  assert.equal(f.requests.filter(row => row.options.method === 'POST').length, 0);
  button(tree, '取消').props.onClick(); tree = f.render(); assert.ok(!button(tree, '确认删除'));
  button(tree, '批量删除').props.onClick(); tree = f.render(); f.failDelete(true);
  button(tree, '确认删除').props.onClick(); await settle(); tree = f.render();
  assert.ok(text(tree).includes('模拟删除失败')); assert.ok(button(tree, '确认删除')); assert.equal(button(tree, '批量删除').props.disabled, false);
  f.failDelete(false); button(tree, '确认删除').props.onClick(); await settle(); tree = await f.load();
  assert.ok(!button(tree, '确认删除')); assert.equal(button(tree, '批量删除').props.disabled, true); assert.ok(text(tree).includes('已删除访客记录'));
  const body = JSON.parse(f.requests.find(row => row.options.method === 'POST').options.body);
  assert.deepEqual(body.visitors, [{ day:'2026-12-14', ip:'203.0.113.1' }]); assert.equal(body.site, siteA); assert.equal(body.tool, 50);
  f.dispose();
});

test('顶部统计显示服务器全量结果，去掉冗余说明，点击日期框打开选择且保留原生输入兼容', async () => {
  for (const locale of ['zh-CN','en']) {
    const f = fixture(locale); const tree = await f.load();
    assert.ok(text(tree).includes(f.t('访客统计')));
    const metrics = elements(tree).filter(node => node.props?.className?.startsWith('seo-visitor-metric '));
    assert.deepEqual(metrics.map(node => text(elements(node).find(item => item.type === 'dd'))), ['24','120','3','12.5']);
    assert.ok(!text(tree).includes(f.t('按北京时间每天、同一站点的唯一IP汇总；访问页面数按不同页面路径去重，未识别IP的记录保留在实时访问明细中。')));
    const dates = elements(tree).filter(node => node.type === 'input' && node.props.type === 'date'); let opened = 0;
    for (const date of dates) {
      date.props.onClick({ currentTarget:{ showPicker() { opened++; } } });
      assert.doesNotThrow(() => date.props.onClick({ currentTarget:{} }));
      assert.doesNotThrow(() => date.props.onClick({ currentTarget:{ showPicker() { throw Error('Unsupported'); } } }));
      assert.ok(date.props.onChange); assert.ok(!date.props.readOnly);
    }
    assert.equal(opened, 2); f.dispose();
  }
});

test('筛选与卸载取消旧查询，迟到响应不覆盖新筛选的数据', async () => {
  const f = fixture('zh-CN', true); f.start(); const old = f.requests[0];
  let tree = f.render(); elements(tree).find(node => node.props['aria-label'] === '搜索IP地址').props.onChange({ target:{ value:'203.0.113.2' } }); tree = f.render();
  elements(tree).find(node => node.type === 'form').props.onSubmit({ preventDefault() {} }); f.start();
  assert.equal(old.options.signal.aborted, true);
  f.pending[1]({ visitors:{ rows:[], total:0, page:1, pageSize:20, activityReady:true } }); await settle();
  f.pending[0]({ visitors:{ rows:f.rows(), total:1, page:1, pageSize:20, activityReady:true } }); await settle(); tree = f.render();
  assert.ok(text(tree).includes('暂无访客记录')); assert.ok(!text(tree).includes('V000000000001'));
  f.dispose(); assert.equal(f.requests[1].options.signal.aborted, true);
});

test('详情弹窗点击内容或滚动区域不关闭，点击遮罩和取消键关闭并保留原列表', async () => {
  const f=fixture();let tree=await f.load();button(tree,'详情').props.onClick();await f.loadDetails();
  const dialog=f.renderDialog(),element={getBoundingClientRect:()=>({left:100,right:1000,top:100,bottom:800})};
  dialog.props.onClick({target:element,currentTarget:element,clientX:400,clientY:300});
  assert.ok(elements(f.render()).some(node=>node.type.name==='VisitorDetails'));
  dialog.props.onClick({target:element,currentTarget:element,clientX:20,clientY:20});
  assert.ok(!elements(f.render()).some(node=>node.type.name==='VisitorDetails'));
  button(f.render(),'详情').props.onClick();let prevented=false;
  f.renderDialog().props.onCancel({preventDefault(){prevented=true;}});assert.equal(prevented,true);
  tree=f.render();assert.ok(!elements(tree).some(node=>node.type.name==='VisitorDetails'));assert.ok(text(tree).includes('V000000000001'));f.dispose();
});
