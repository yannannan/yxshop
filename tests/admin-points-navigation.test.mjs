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
  const { PointsManagement } = load('../components/admin-points-management.tsx', { './points-package-editor':{ PointsPackageEditor:empty }, '../lib/points':points });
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
  const navigation = () => { const child = elements(page()).find(node => node.type.name === 'AdminNavigation'); return render(child.type, child.props, navigationFrame); };
  function pointPanel() {
    const child = elements(page()).find(node => node.type === PointsManagement);
    assert.ok(child, 'Selected points menu must mount PointsManagement');
    if (pointsKey !== child.key) { pointsKey = child.key; pointsFrame = frame(); }
    let tree=render(child.type,child.props,pointsFrame);if(typeof tree?.type==='function')tree=render(tree.type,tree.props,pointsFrame);return {child,tree};
  }
  async function effect(owner) { owner.effects[0]?.(); while (timers.length) timers.shift()(); await new Promise(resolve => setImmediate(resolve)); }
  return { requests, page, pointPanel, navigation,
    async initialize() { page(); await effect(pageFrame); },
    select(label) { const navigation = elements(page()).find(node => node.type.name === 'AdminNavigation'); elements(render(navigation.type, navigation.props, navigationFrame)).find(node => node.type === 'button' && text(node).endsWith(label)).props.onClick(); },
    async loadPoints() { pointPanel(); await effect(pointsFrame); return pointPanel().tree; },
  };
}

test('数据库保留旧VPN菜单时只展示商城积分，充值套餐和用户积分仍正常查询', async () => {
  const f = fixture(); await f.initialize();
  assert.ok(!text(f.navigation()).includes('VPN'));
  let tree = await f.loadPoints();
  for (const label of ['商城积分管理','充值套餐','充值订单','用户积分','积分流水','测试充值套餐']) assert.ok(text(tree).includes(label), label);
  assert.match(f.requests.at(-1), /channel=mall&resource=packages/);
  button(tree, '用户积分').props.onClick(); tree = await f.loadPoints();
  assert.match(f.requests.at(-1), /channel=mall&resource=wallets/); assert.ok(text(tree).includes('暂无记录'));
  assert.ok(!text(f.navigation()).includes('VPN'));
  button(tree, '充值套餐').props.onClick(); await f.loadPoints(); assert.match(f.requests.at(-1), /channel=mall&resource=packages/);
  assert.ok(!f.requests.some(url => /channel=vpn|vpn-plans|vpn-payments/.test(url)));
});

test('旧版points菜单仍进入商城渠道，接口失败保留标题与功能标签并显示错误', async () => {
  const legacy = fixture({ menus:[{ id:206, menu_code:'points', menu_name:'积分管理', component_key:'points', menu_type:'menu', visible:1, status:'active' }] });
  await legacy.initialize(); assert.ok(text(await legacy.loadPoints()).includes('商城积分管理'));
  const failed = fixture({ pointsError:true }); await failed.initialize(); const tree = await failed.loadPoints();
  assert.ok(text(tree).includes('商城积分管理')); assert.ok(button(tree, '充值订单')); assert.ok(text(tree).includes('积分数据暂不可用，请稍后重试'));
});

test('无后台权限时不挂载积分面板，也不请求任何积分数据', async () => {
  const f = fixture({ denied:true }); await f.initialize();
  assert.ok(text(f.page()).includes('无后台访问权限')); assert.ok(!f.requests.some(url => url.startsWith('/api/admin/points')));
});

test('当前VPN套餐菜单、仅剩旧菜单和默认导航都不再出现已移除模块', async () => {
  const vpn = { id:208, parent_id:null, menu_code:'points-vpn', menu_name:'VPN套餐管理', component_key:'points-vpn', menu_type:'menu', visible:1, status:'active' };
  const mall = { ...menuTree[0].children[0], parent_id:null };
  const current = fixture({ menus:[vpn,mall] }); await current.initialize();
  assert.ok(text(await current.loadPoints()).includes('商城积分管理'));
  assert.ok(!text(current.navigation()).includes('VPN'));
  for (const menus of [[],[vpn]]) {
    const f = fixture({ menus }); await f.initialize();
    assert.ok(text(f.navigation()).includes('商城积分管理'));
    assert.ok(!text(f.navigation()).includes('VPN'));
    f.select('商城积分管理');
    assert.ok(text(await f.loadPoints()).includes('商城积分管理'));
  }
  assert.equal(vpn.menu_name, 'VPN套餐管理');
});

test('后台会话过滤数据库中的旧VPN菜单及组件别名，同时保留菜单数据', async () => {
  const menus = [...menuTree, ...menuTree[0].children, { ...menuTree[0].children[1], id:209, menu_code:'custom-vpn-alias' }].map(menu => { const row = { ...menu }; delete row.children; return row; });
  const before = JSON.stringify(menus), queries = [];
  const DB = { prepare(sql) { queries.push(sql); return { bind() { return this; },
    async first() {
      if (sql.includes('FROM users WHERE phone=')) return { id:1, phone:'13800000000', status:'active', permission_type:'10002', permission_type_name:'超级管理员' };
      if (sql.includes('FROM sys_role')) return { id:1 };
      if (sql.includes('FROM sys_admin_user')) return { id:1, username:'13800000000', display_name:'管理员', status:'active' };
      throw Error('Unexpected auth query');
    }, async all() { return { results:menus }; }, async run() { return { meta:{ changes:1 } }; },
  }; } };
  const exports = {};
  vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../lib/admin-auth.ts', import.meta.url), 'utf8'), { compilerOptions:{ module:ts.ModuleKind.CommonJS, target:ts.ScriptTarget.ES2022 } }).outputText, { exports, Date, require(name) { if (name === '@/db/mysql-runtime') return { env:{ DB } }; if (name === '@/db/setup') return { getVerifiedSessionPhone:() => '13800000000' }; throw Error(name); } });
  const context = await exports.getAdminContext({});
  assert.ok(context.menuCodes.includes('points-mall')); assert.ok(!context.menuCodes.includes('points-vpn')); assert.ok(!context.menuCodes.includes('custom-vpn-alias'));
  assert.ok(!JSON.stringify(context.menuTree).includes('VPN')); assert.equal(JSON.stringify(menus), before);
  assert.ok(!queries.some(sql => /DELETE|DROP|TRUNCATE|ALTER|UPDATE sys_menu|vpn_/i.test(sql)));
});
