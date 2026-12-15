import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const require = createRequire(import.meta.url);
function load(file, mocks = {}) {
  const exports = {};
  const code = ts.transpileModule(readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  vm.runInNewContext(code, { exports, Response, Request, URL, console: { error() {} }, require: name => name in mocks ? mocks[name] : require(name) });
  return exports;
}
const validation = load(new URL('../lib/vpn-plans.ts', import.meta.url));
const base = { action: 'save', id: 1, slug: 'existing', name: '现有套餐', priceCents: 1900, originalPriceCents: 0, pointsPrice: 0, durationDays: 31, trafficGiB: 100, deviceLimit: 2, sortOrder: 1, description: '现有套餐说明', canCarry: false, active: true, recommended: false };

function fixture({ denied = false, pending = false, legacy = false, failAudit = false } = {}) {
  const db = new DatabaseSync(':memory:'), log = [];
  db.exec(`CREATE TABLE users(id INTEGER PRIMARY KEY,phone TEXT,status TEXT,permission_type TEXT);
    INSERT INTO users VALUES(1,'13800000000','active','10001'),(2,'13900000000','active','10002');
    CREATE TABLE vpn_plans(id INTEGER PRIMARY KEY AUTOINCREMENT,slug TEXT UNIQUE,name TEXT,price_cents INTEGER,points_price INTEGER,duration_days INTEGER,traffic_bytes INTEGER,device_limit INTEGER,can_carry INTEGER,active INTEGER,description TEXT,sort_order INTEGER,is_trial INTEGER DEFAULT 0${legacy ? '' : ',original_price_cents INTEGER DEFAULT 0,is_recommended INTEGER DEFAULT 0'});
    INSERT INTO vpn_plans(id,slug,name,price_cents,points_price,duration_days,traffic_bytes,device_limit,can_carry,active,description,sort_order,is_trial) VALUES(1,'existing','现有套餐',1900,60,31,107374182400,2,0,1,'现有套餐说明',1,0),(99,'trial','试用',0,0,7,1073741824,1,0,0,'试用',99,1);
    CREATE TABLE vpn_plan_payment_qrs(plan_id INTEGER,amount_cents INTEGER,enabled INTEGER,image_url TEXT);
    CREATE TABLE vpn_orders(id TEXT PRIMARY KEY,plan_id INTEGER,status TEXT,amount_cents INTEGER);
    INSERT INTO vpn_orders VALUES('old-order',1,'${pending ? 'pending' : 'paid'}',1900);
    CREATE TABLE vpn_subscriptions(id INTEGER PRIMARY KEY,plan_id INTEGER,duration_days INTEGER,base_bytes INTEGER);
    INSERT INTO vpn_subscriptions VALUES(1,1,31,107374182400);
    CREATE TABLE points_wallets(user_id INTEGER PRIMARY KEY,balance INTEGER);INSERT INTO points_wallets VALUES(1,500);
    CREATE TABLE vpn_audit(actor_id INTEGER,action TEXT,target_type TEXT,target_id TEXT);`);
  if (failAudit) db.exec("CREATE TRIGGER fail_audit BEFORE INSERT ON vpn_audit BEGIN SELECT RAISE(ABORT,'audit failed');END");
  function prepare(original) {
    let values = []; const sql = original.replaceAll(' FOR UPDATE', '');
    const mysqlError = error => { if (/no such column/.test(error.message)) return { code: 'ER_BAD_FIELD_ERROR' }; if (/no such table/.test(error.message)) return { code: 'ER_NO_SUCH_TABLE' }; if (/UNIQUE constraint failed/.test(error.message)) return { code: 'ER_DUP_ENTRY' }; return error; };
    return { bind(...args) { values = args; return this; }, async all() { log.push(original); try { return { results: db.prepare(sql).all(...values) }; } catch (e) { throw mysqlError(e); } }, async first() { return (await this.all()).results[0] || null; }, async run() { log.push(original); try { const r = db.prepare(sql).run(...values); return { meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } }; } catch (e) { throw mysqlError(e); } } };
  }
  const DB = { prepare, async transaction(work) { db.exec('BEGIN'); try { const result = await work({ prepare }); db.exec('COMMIT'); return result; } catch (e) { db.exec('ROLLBACK'); throw e; } } };
  const route = load(new URL('../app/api/admin/vpn-plans/route.ts', import.meta.url), { '@/db/mysql-runtime': { env: { DB } }, '@/lib/vpn-plans': validation, '@/lib/admin-auth': { getAdminContext: async () => denied ? null : { admin: { username: '13900000000' } }, hasAdminPermission: (_admin, permission) => !denied && permission === 'points-vpn', adminDenied: () => Response.json({}, { status: 403 }) } });
  const post = (body, headers = { origin: 'http://localhost' }) => route.POST(new Request('http://localhost/api/admin/vpn-plans', { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) }));
  return { db, DB, route, post, log, plan: () => db.prepare('SELECT * FROM vpn_plans WHERE id=1').get() };
}

test('VPN专属权限、同源校验和参数验证在写入前执行', async () => {
  const denied = fixture({ denied: true }); assert.equal((await denied.route.GET(new Request('http://localhost/api/admin/vpn-plans'))).status, 403); assert.equal((await denied.post(base)).status, 403); assert.equal(denied.log.length, 0);
  const f = fixture();
  assert.equal((await f.post(base, { origin: 'https://evil.example' })).status, 403);
  assert.equal((await f.post(base, {})).status, 403);
  assert.equal((await f.post(base, { origin: 'http://localhost', 'sec-fetch-site': 'cross-site' })).status, 403);
  for (const changes of [{ priceCents: -1 }, { priceCents: 19.01 }, { pointsPrice: 1.1 }, { durationDays: 0 }, { durationDays: 1861 }, { trafficGiB: null }, { deviceLimit: -1 }, { originalPriceCents: 1000 }, { recommended: 'true' }, { active: 1 }, { canCarry: 'yes' }, { name: '' }, { description: 'x'.repeat(501) }]) assert.equal((await f.post({ ...base, ...changes })).status, 400, JSON.stringify(changes));
  assert.equal(f.log.length, 0);
  assert.equal((await f.post(base, { origin: 'https://localhost', 'x-forwarded-proto': 'https' })).status, 200, '支持受信反向代理的HTTPS同主机请求');
});

test('读取正式套餐包含上下架配置，排除试用；缺少升级字段时给出明确SQL入口', async () => {
  const f = fixture(); const data = await (await f.route.GET(new Request('http://localhost/api/admin/vpn-plans'))).json(); assert.equal(data.plans.length, 1); assert.equal(data.plans[0].price_cents, 1900);
  const legacy = fixture({ legacy: true }); const response = await legacy.route.GET(new Request('http://localhost/api/admin/vpn-plans')); assert.equal(response.status, 503); const error = await response.json(); assert.equal(error.code, 'VPN_PLAN_SCHEMA_REQUIRED'); assert.match(error.message, /22_vpn_plan_management/);
});

test('参考图的三年、五年和不限设备套餐可以保存并再次读取编辑', async () => {
  const f = fixture();
  for (const days of [1116, 1860]) {
    assert.equal((await f.post({ ...base, durationDays: days, deviceLimit: 0 })).status, 200);
    const plan = (await (await f.route.GET(new Request('http://localhost/api/admin/vpn-plans'))).json()).plans[0];
    assert.equal(plan.duration_days, days); assert.equal(plan.device_limit, 0);
    assert.equal((await f.post({ ...base, durationDays: plan.duration_days, deviceLimit: plan.device_limit, name: '再次编辑' })).status, 200);
  }
});

test('保存套餐及审计同一事务生效，保留已有订单金额、已开通权益和共享余额', async () => {
  const f = fixture(), subscriptions = JSON.stringify(f.db.prepare('SELECT * FROM vpn_subscriptions').all());
  assert.equal((await f.post({ ...base, name: '新名称', slug: 'cannot-rename', priceCents: 2500, originalPriceCents: 3000, pointsPrice: 0, durationDays: 62, trafficGiB: 200, canCarry: true, recommended: true, sortOrder: 8 })).status, 200);
  const plan = f.plan(); assert.equal(plan.slug, 'existing'); assert.equal(plan.price_cents, 2500); assert.equal(plan.points_price, 0); assert.equal(plan.duration_days, 62); assert.equal(plan.traffic_bytes, 200 * 1073741824); assert.equal(plan.can_carry, 1); assert.equal(plan.is_recommended, 1); assert.equal(plan.original_price_cents, 3000);
  assert.equal(f.db.prepare('SELECT amount_cents FROM vpn_orders').get().amount_cents, 1900); assert.equal(JSON.stringify(f.db.prepare('SELECT * FROM vpn_subscriptions').all()), subscriptions); assert.equal(f.db.prepare('SELECT balance FROM points_wallets').get().balance, 500);
  const audit = f.db.prepare('SELECT * FROM vpn_audit').get(); assert.equal(audit.actor_id, 2); assert.equal(audit.target_id, '1');
});

test('待核验订单阻止权益规则变更，允许独立改价且不追改原订单金额', async () => {
  const f = fixture({ pending: true }), before = JSON.stringify(f.plan());
  for (const change of [{ durationDays: 62 }, { trafficGiB: 101 }, { canCarry: true }]) assert.equal((await f.post({ ...base, ...change })).status, 409);
  assert.equal(JSON.stringify(f.plan()), before); assert.equal(f.db.prepare('SELECT COUNT(*) n FROM vpn_audit').get().n, 0);
  assert.equal((await f.post({ ...base, priceCents: 2200, pointsPrice: 0 })).status, 200); assert.equal(f.plan().price_cents, 2200); assert.equal(f.db.prepare('SELECT amount_cents FROM vpn_orders').get().amount_cents, 1900);
});

test('新增、上下架及重复标识处理不改动试用或已开通订阅', async () => {
  const f = fixture(); const added = await f.post({ ...base, id: 0, slug: 'new-plan', active: false }); assert.equal(added.status, 200); const id = (await added.json()).id; assert.ok(id > 1); assert.equal(f.db.prepare('SELECT active FROM vpn_plans WHERE id=?').get(id).active, 0);
  assert.equal((await f.post({ ...base, id: 0, slug: 'new-plan' })).status, 409);
  assert.equal((await f.post({ action: 'status', id: 1, active: false })).status, 200); assert.equal(f.plan().active, 0); assert.equal(f.db.prepare('SELECT COUNT(*) n FROM vpn_subscriptions').get().n, 1);
  assert.equal((await f.post({ action: 'status', id: 99, active: true })).status, 404); assert.equal((await f.post({ ...base, id: 99 })).status, 404); assert.equal((await f.post({ ...base, id: 0, slug: 'trial' })).status, 400);
});

test('审计失败时回滚套餐变更与上下架，不留下部分保存', async () => {
  const f = fixture({ failAudit: true }), before = JSON.stringify(f.plan()); assert.equal((await f.post({ ...base, priceCents: 9900 })).status, 503); assert.equal(JSON.stringify(f.plan()), before);
  assert.equal((await f.post({ action: 'status', id: 1, active: false })).status, 503); assert.equal(JSON.stringify(f.plan()), before);
});

const vpnRoot = new URL('../../../yxstar-vpnweb/', import.meta.url), hasVpn = existsSync(new URL('lib/plans.ts', vpnRoot));
test('商城保存的同一套餐配置由VPN公开接口读取，未上架和试用不公开', { skip: !hasVpn }, async () => {
  const f = fixture(); assert.equal((await f.post({ ...base, priceCents: 2600, originalPriceCents: 3000, pointsPrice: 0, recommended: true })).status, 200);
  const helpers = load(new URL('lib/plans.ts', vpnRoot));
  const publicRoute = load(new URL('app/api/plans/route.ts', vpnRoot), { 'next/server': { NextResponse: { json: Response.json.bind(Response) } }, '@/lib/plans': helpers, '@/lib/http': { respondError: () => Response.json({}, { status: 503 }) }, '@/lib/db': { rows: async sql => (await f.DB.prepare(sql).all()).results } });
  let plans = (await (await publicRoute.GET()).json()).plans; assert.equal(plans.length, 1); assert.equal(plans[0].price_cents, 2600); assert.equal('points_price' in plans[0], false); assert.equal(plans[0].is_recommended, 1); assert.equal(plans[0].original_price_cents, 3000);
  await f.post({ action: 'status', id: 1, active: false }); plans = (await (await publicRoute.GET()).json()).plans; assert.equal(plans.length, 0);
});
