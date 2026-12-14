import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import vm from 'node:vm';
import React from 'react';
import ts from 'typescript';
import * as points from '../lib/points.ts';

const require = createRequire(import.meta.url);
function elements(node) {
  if (!node || typeof node !== 'object') return [];
  return [node, ...React.Children.toArray(node.props?.children).flatMap(elements)];
}
function text(node) {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  return React.Children.toArray(node?.props?.children).map(text).join('');
}
const button = (tree, label) => elements(tree).find(node => node.type === 'button' && text(node) === label);
const empty = () => null;
const menuTree = [{ id:206, menu_code:'points', menu_name:'积分管理', component_key:'', menu_type:'directory', visible:1, status:'active', children:[
  { id:207, parent_id:206, menu_code:'points-mall', menu_name:'商城积分管理', component_key:'points-mall', menu_type:'menu', visible:1, status:'active' },
  { id:208, parent_id:206, menu_code:'points-vpn', menu_name:'VPN积分管理', component_key:'points-vpn', menu_type:'menu', visible:1, status:'active' },
] }];

function fixture({ menus = menuTree, denied = false, pointsError = false } = {}) {
  const frame = () => ({ states:[], effects:[], cursor:0 });
  const pageFrame = frame(), navigationFrame = frame();
  let current = pageFrame, pointsFrame = frame(), pointsKey;
  const requests = [], timers = [];
  const react = { ...React,
    useState(initial) {
      const owner = current, index = owner.cursor++;
      if (!(index in owner.states)) owner.states[index] = typeof initial === 'function' ? initial() : initial;
      return [owner.states[index], next => { owner.states[index] = typeof next === 'function' ? next(owner.states[index]) : next; }];
    },
    useEffect(callback) { current.effects.push(callback); },
    useCallback: callback => callback,
    useMemo: callback => callback(),
  };
  const globals = {
    window:{ setTimeout(callback) { timers.push(callback); return timers.length; }, clearTimeout() {} },
    async fetch(url) {
      requests.push(url);
      if (url.startsWith('/api/admin/session')) return Response.json(denied ? {} : { authenticated:true, admin:{ id:1, username:'13800000000', displayName:'测试管理员' }, roleCodes:['super_admin'], menuCodes:['points','points-mall','points-vpn'], menuTree:menus, superAdmin:true }, { status:denied ? 403 : 200 });
      if (url.startsWith('/api/admin/summary')) return Response.json({ products:[], users:[], orders:[], credentials:[], credentialAssignments:[], qrs:[], categories:[], notificationSettings:[], emailConfig:null });
      if (url.startsWith('/api/admin/system')) return Response.json({ initialized:true, menus:[], menuTree:[], roles:[], roleMenus:[], admins:[], adminRoles:[] });
      if (url.startsWith('/api/admin/points')) return Response.json(pointsError ? { message:'积分数据暂不可用，请稍后重试' } : { packages:[{ id:101, name:'测试充值套餐', points:200, price:20, description:'测试说明', status:'active' }], rows:[], total:0 }, { status:pointsError ? 503 : 200 });
      throw new Error('Unexpected request: ' + url);
    },
  };
  function load(file, mocks) {
    const exports = {};
    const code = ts.transpileModule(readFileSync(new URL(file, import.meta.url), 'utf8'), { compilerOptions:{ module:ts.ModuleKind.CommonJS, target:ts.ScriptTarget.ES2022, jsx:ts.JsxEmit.ReactJSX, esModuleInterop:true } }).outputText;
    vm.runInNewContext(code, { exports, console, ...globals, require(name) {
      if (name === 'react') return react;
      if (name === 'react/jsx-runtime') return require(name);
      if (name in mocks) return mocks[name];
      throw new Error('Unexpected import: ' + name);
    } });
    return exports;
  }
  const { PointsManagement } = load('../components/admin-points-management.tsx', { './points-package-editor':{ PointsPackageEditor:empty }, './admin-vpn-plan-management':{ VpnPlanManagement:empty }, '../lib/points':points });
  const { default:AdminPage } = load('../app/admin/page.tsx', {
    'next/link':empty, 'next/image':empty,
    '../../components/account-menu':{ AccountMenu:empty },
    '../../components/admin-points-management':{ PointsManagement },
    '../../lib/catalog':{ parseProductAttributes:() => [] },
    '../../components/admin-homepage-display':{ HomepageDisplayManagement:empty },
    '../../components/admin-tool-management':{ ToolManagement:empty },
    '../../components/admin-onsite-management':{ OnsiteProviderManagement:empty, OnsiteServiceManagement:empty },
    '../../components/admin-onsite-operations':{ OnsiteApplicationManagement:empty, OnsiteAppointmentManagement:empty, OnsiteConsultationManagement:empty, OnsiteOrderManagement:empty, OnsiteReviewManagement:empty },
  });
  function render(component, props, owner) { current = owner; current.cursor = 0; current.effects = []; return component(props); }
  const page = () => render(AdminPage, {}, pageFrame);
  function pointPanel() {
    const child = elements(page()).find(node => node.type === PointsManagement);
    assert.ok(child, 'Selected points menu must mount PointsManagement');
    if (pointsKey !== child.key) { pointsKey = child.key; pointsFrame = frame(); }
    return { child, tree:render(child.type, child.props, pointsFrame) };
  }
  async function effect(owner) { owner.effects[0](); while (timers.length) timers.shift()(); await new Promise(resolve => setImmediate(resolve)); }
  return { requests, page, pointPanel,
    async initialize() { page(); await effect(pageFrame); },
    select(label) { const navigation = elements(page()).find(node => node.type.name === 'AdminNavigation'); elements(render(navigation.type, navigation.props, navigationFrame)).find(node => node.type === 'button' && text(node).endsWith(label)).props.onClick(); },
    async loadPoints() { pointPanel(); await effect(pointsFrame); return pointPanel().tree; },
  };
}

test('数据库两级积分菜单可挂载真实管理面板，商城与VPN请求按渠道切换并重置功能标签', async () => {
  const f = fixture(); await f.initialize();
  assert.equal(f.pointPanel().child.props.channel, 'mall');
  let tree = await f.loadPoints();
  for (const label of ['商城积分管理','充值套餐','充值订单','用户积分','积分流水','测试充值套餐']) assert.ok(text(tree).includes(label), label);
  assert.match(f.requests.at(-1), /channel=mall&resource=packages/);
  button(tree, '用户积分').props.onClick(); tree = await f.loadPoints();
  assert.match(f.requests.at(-1), /channel=mall&resource=wallets/); assert.ok(text(tree).includes('暂无记录'));
  f.select('VPN积分管理'); assert.equal(f.pointPanel().child.props.channel, 'vpn'); tree = await f.loadPoints();
  assert.ok(text(tree).includes('VPN积分管理')); assert.match(f.requests.at(-1), /channel=vpn&resource=packages/);
  assert.ok(button(tree, 'VPN订阅套餐')); const before = f.requests.length;
  button(tree, 'VPN订阅套餐').props.onClick(); tree = await f.loadPoints();
  assert.equal(f.requests.length, before, '订阅套餐由独立面板读取，不能误用充值套餐接口');
  assert.ok(elements(tree).some(node => node.type === empty));
  button(tree, '积分流水').props.onClick(); await f.loadPoints(); assert.match(f.requests.at(-1), /channel=vpn&resource=ledger/);
  f.select('商城积分管理'); await f.loadPoints(); assert.match(f.requests.at(-1), /channel=mall&resource=packages/);
  assert.ok(!button(f.pointPanel().tree, 'VPN订阅套餐'), '商城渠道不展示VPN订阅管理入口');
});

test('旧版points菜单仍进入商城渠道，接口失败保留标题与功能标签并显示错误', async () => {
  const legacy = fixture({ menus:[{ id:206, menu_code:'points', menu_name:'积分管理', component_key:'points', menu_type:'menu', visible:1, status:'active' }] });
  await legacy.initialize(); assert.equal(legacy.pointPanel().child.props.channel, 'mall');
  const failed = fixture({ pointsError:true }); await failed.initialize(); const tree = await failed.loadPoints();
  assert.ok(text(tree).includes('商城积分管理')); assert.ok(button(tree, '充值订单')); assert.ok(text(tree).includes('积分数据暂不可用，请稍后重试'));
});

test('无后台权限时不挂载积分面板，也不请求任何积分数据', async () => {
  const f = fixture({ denied:true }); await f.initialize();
  assert.ok(text(f.page()).includes('无后台访问权限')); assert.ok(!f.requests.some(url => url.startsWith('/api/admin/points')));
});
