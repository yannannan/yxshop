import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import { visitorFixture, visitorLoader, siteA, siteB, siteOther } from './helpers/site-visitor-fixture.mjs';

test('按站点、北京时间自然日及唯一IP汇总全部访问，跨会话和浏览器不重复，路径区分大小写', async t => {
  const f = visitorFixture(); t.after(f.close);
  for (let index = 0; index < 205; index++) f.seed({ path:['/','/Products','/products'][index % 3], device:index % 2 ? 'mobile' : 'desktop', browser:index % 2 ? 'Edge' : 'Chrome', seconds:1 });
  f.seed({ at:'2026-12-13T15:59:59Z', path:'/yesterday' });
  f.seed({ at:'2026-12-13T16:00:00Z', path:'/boundary', seconds:2 });
  f.seed({ ip:'203.0.113.2' }); f.seed({ site:siteB }); f.seed({ site:siteOther }); f.seed({ ip:'', client:false });
  const result = await f.service.dailyVisitors(1, siteA, f.query()); assert.equal(result.total, 3);
  const row = result.rows.find(value => value.day === '2026-12-14' && value.ip === '203.0.113.1');
  assert.equal(row.visits, 206); assert.equal(row.pages, 4); assert.equal(row.durationSeconds, 207); assert.equal(row.measuredVisits, 206);
  assert.deepEqual(Array.from(row.devices).sort(), ['desktop','mobile']); assert.deepEqual(Array.from(row.browsers).sort(), ['Chrome','Edge']);
  const yesterday = result.rows.find(value => value.day === '2026-12-13'); assert.equal(yesterday.customerId, row.customerId); assert.equal(yesterday.durationSeconds, null);
  const detail = await f.service.visitorDetails(1, siteA, f.query({ day:row.day, ip:row.ip })); assert.equal(detail.total, 206); assert.equal(detail.rows.length, 20); assert.ok(detail.rows.every(value => value.ip === row.ip));
});

test('访客列表与详情分页查询完整记录，IPv6标准化，错误参数和站点越权不泄露数据', async t => {
  const f = visitorFixture(); t.after(f.close);
  for (let index = 1; index <= 45; index++) f.seed({ ip:'203.0.113.' + index });
  f.seed({ ip:'2001:db8::1' });
  const list = await f.service.dailyVisitors(1, siteA, f.query({ page:'2' })); assert.equal(list.total, 46); assert.equal(list.rows.length, 20);
  assert.equal((await f.service.dailyVisitors(1, siteA, f.query({ q:'2001:' }))).total, 1);
  assert.equal((await f.service.visitorDetails(1, siteA, f.query({ day:'2026-12-14', ip:'2001:0db8:0:0:0:0:0:1' }))).total, 1);
  for (const bad of [{ from:'2026-02-30' }, { from:'2026-12-15' }, { page:'0' }, { pageSize:'10000' }, { q:"%' OR 1=1" }, { from:'2020-01-01' }]) await assert.rejects(f.service.dailyVisitors(1, siteA, f.query(bad)), error => error.status === 400);
  await assert.rejects(f.service.dailyVisitors(1, siteOther, f.query()), error => error.status === 404);
  await assert.rejects(f.service.deleteVisitors(1, siteOther, [{ day:'2026-12-14', ip:'203.0.113.1' }]), error => error.status === 404);
});

test('顶部统计按全部筛选记录汇总，跨天IP去重，分页不影响统计且停留均值仅使用实测访问', async t => {
  const f = visitorFixture(); t.after(f.close);
  for (let index = 1; index <= 25; index++) f.seed({ ip:'203.0.113.' + index, country:index % 2 ? 'CN' : 'US', seconds:10 });
  f.seed({ ip:'203.0.113.1', at:'2026-12-13T15:59:59Z', country:'JP', seconds:30 });
  f.seed({ ip:'203.0.113.1', country:'', seconds:null });
  f.seed({ ip:'203.0.113.1', at:'2026-12-12T01:00:00Z', country:'GB', seconds:100 });
  f.seed({ site:siteB, country:'FR', seconds:100 }); f.seed({ ip:'', client:false, country:'DE', seconds:100 });
  const first = await f.service.dailyVisitors(1, siteA, f.query());
  assert.equal(first.rows.length, 20); assert.equal(first.total, 26);
  assert.deepEqual({ ...first.summary }, { uniqueIps:25, pageviews:27, countries:3, measuredVisits:26, averageDurationSeconds:10.8 });
  const second = await f.service.dailyVisitors(1, siteA, f.query({ page:'2' })); assert.deepEqual({ ...second.summary }, { ...first.summary });
  const filtered = await f.service.dailyVisitors(1, siteA, f.query({ q:'203.0.113.1', from:'2026-12-14', to:'2026-12-14' }));
  assert.deepEqual({ ...filtered.summary }, { uniqueIps:11, pageviews:12, countries:2, measuredVisits:11, averageDurationSeconds:10 });
  const empty = await f.service.dailyVisitors(1, siteA, f.query({ q:'198.51.100.' }));
  assert.deepEqual({ ...empty.summary }, { uniqueIps:0, pageviews:0, countries:0, measuredVisits:0, averageDurationSeconds:null });
  await f.service.deleteVisitors(1, siteA, [{ day:'2026-12-14', ip:'203.0.113.1' }]);
  const afterDelete = await f.service.dailyVisitors(1, siteA, f.query()); assert.equal(afterDelete.summary.pageviews, 25); assert.equal(afterDelete.summary.uniqueIps, 25);
  const legacy = visitorFixture({ activity:false }); t.after(legacy.close); legacy.seed();
  assert.deepEqual({ ...(await legacy.service.dailyVisitors(1, siteA, legacy.query())).summary }, { uniqueIps:1, pageviews:1, countries:1, measuredVisits:0, averageDurationSeconds:null });
});

test('批量删除按日/IP同时删除原访问、客户端及停留明细，不影响同IP其他日期、其他站点和报告', async t => {
  const f = visitorFixture(); t.after(f.close);
  f.seed({ seconds:12 }); f.seed({ seconds:8, path:'/two' }); f.seed({ ip:'203.0.113.2', seconds:3 });
  const preserved = [f.seed({ at:'2026-12-13T01:00:00Z', seconds:5 }), f.seed({ site:siteB, seconds:5 }), f.seed({ ip:'203.0.113.3', seconds:5 })];
  const selected = [{ day:'2026-12-14', ip:'203.0.113.1' }, { day:'2026-12-14', ip:'203.0.113.2' }];
  const result = await f.service.deleteVisitors(1, siteA, selected); assert.equal(result.deletedVisitors, 2); assert.equal(result.deletedVisits, 3);
  for (const table of ['site_analysis_visits','site_analysis_visit_clients','site_analysis_visit_activity']) assert.deepEqual(f.sqlite.prepare(`SELECT event_id FROM ${table} ORDER BY event_id`).all().map(row => row.event_id).sort(), preserved.sort());
  assert.equal((await f.service.visitorDetails(1, siteA, f.query({ day:'2026-12-14', ip:'203.0.113.1' }))).total, 0);
  assert.equal((await f.service.deleteVisitors(1, siteA, selected)).deletedVisits, 0);
  assert.equal(f.sqlite.prepare('SELECT last_seen_at FROM site_analysis_integrations WHERE site_id=?').get(siteA).last_seen_at, '2026-12-14T01:00:00Z');
});

test('删除事务中途失败全部回滚，重复/空选择拒绝，未升级时保持列表可读和级联删除', async t => {
  const f = visitorFixture({ failDelete:2 }); t.after(f.close); f.seed({ seconds:10 }); f.seed({ ip:'203.0.113.2', seconds:8 });
  await assert.rejects(f.service.deleteVisitors(1, siteA, [{ day:'2026-12-14', ip:'203.0.113.1' },{ day:'2026-12-14', ip:'203.0.113.2' }]), /Injected/);
  for (const table of ['site_analysis_visits','site_analysis_visit_clients','site_analysis_visit_activity']) assert.equal(f.sqlite.prepare(`SELECT COUNT(*) AS total FROM ${table}`).get().total, 2);
  for (const selected of [[], [{ day:'2026-12-14', ip:'invalid' }], Array(101).fill({ day:'2026-12-14', ip:'203.0.113.1' }), Array(2).fill({ day:'2026-12-14', ip:'203.0.113.1' })]) await assert.rejects(f.service.deleteVisitors(1, siteA, selected), error => error.status === 400);
  const legacy = visitorFixture({ activity:false }); t.after(legacy.close); legacy.seed();
  const list = await legacy.service.dailyVisitors(1, siteA, legacy.query()); assert.equal(list.activityReady, false); assert.equal(list.rows[0].durationSeconds, null);
  assert.equal((await legacy.service.deleteVisitors(1, siteA, [{ day:'2026-12-14', ip:'203.0.113.1' }])).deletedVisits, 1);
  legacy.sqlite.exec('DROP TABLE site_analysis_visit_clients'); await assert.rejects(legacy.service.dailyVisitors(1, siteA, legacy.query()), error => error.status === 503);
});

test('停留事件不增加PV，累计值重复/乱序不叠加，复核会话路径和经过时间，删除后迟到上报不重建记录', async t => {
  const f = visitorFixture(); t.after(f.close);
  const payload = { id:'visitor-event-000001', session:'visitor-session-000001', page:'https://example.org/', referrer:'', medium:'', durationSeconds:0, module:'产品模块', client:{ ip:'1.2.3.4' } };
  const request = () => new Request('https://shop.example/s/test', { headers:{ origin:'https://example.org', 'x-real-ip':'203.0.113.1', 'cf-ipcountry':'JP', 'user-agent':'Mozilla/5.0 (Windows NT 10.0) Chrome/131.0' } });
  const send = body => f.tracking.recordSiteVisit('a'.repeat(64), request(), body);
  await send(payload); f.advance(45000);
  await Promise.all([send({ ...payload, type:'activity', durationSeconds:40 }), send({ ...payload, type:'activity', durationSeconds:25 })]);
  assert.equal(f.sqlite.prepare('SELECT duration_seconds FROM site_analysis_visit_activity').get().duration_seconds, 40);
  await send({ ...payload, type:'activity', durationSeconds:999 }); assert.equal(f.sqlite.prepare('SELECT duration_seconds FROM site_analysis_visit_activity').get().duration_seconds, 47);
  await send({ ...payload, type:'activity', durationSeconds:45, session:'visitor-other-session' });
  await send({ ...payload, type:'activity', durationSeconds:45, page:'https://example.org/other' });
  assert.equal(f.sqlite.prepare('SELECT COUNT(*) AS total FROM site_analysis_visits').get().total, 1);
  assert.equal(f.sqlite.prepare('SELECT country_code FROM site_analysis_visits').get().country_code, 'JP');
  assert.equal(f.sqlite.prepare('SELECT client_ip FROM site_analysis_visit_clients').get().client_ip, '203.0.113.1');
  await f.service.deleteVisitors(1, siteA, [{ day:'2026-12-14', ip:'203.0.113.1' }]); await send({ ...payload, type:'activity', durationSeconds:45 });
  assert.equal(f.sqlite.prepare('SELECT COUNT(*) AS total FROM site_analysis_visit_activity').get().total, 0);
  for (const durationSeconds of [-1,1.5,86401,'10']) await assert.rejects(send({ ...payload, type:'activity', durationSeconds }), error => error.status === 400);
  const country = f.modules('lib/ip-geolocation.ts').trustedProxyCountry;
  assert.equal(country(request(), ''), ''); assert.equal(country(new Request('http://test', { headers:{ 'cf-ipcountry':'XX' } }), 'cf-ipcountry'), '');
});

test('访客API要求登录和站点归属，删除拒绝跨站请求并返回不缓存响应', async t => {
  const f = visitorFixture(); t.after(f.close); f.seed();
  const url = `https://shop.example/api/tools/site-analysis?tool=50&visitors=${siteA}&from=2026-12-14&to=2026-12-14`;
  const response = await f.route.GET(new Request(url)); assert.equal(response.status, 200); assert.equal((await response.json()).visitors.total, 1); assert.match(response.headers.get('cache-control'), /private, no-store/);
  const guest = await f.route.GET(new Request(url, { headers:{ 'x-user':'0' } })); assert.equal((await guest.json()).authenticated, false);
  const denied = await f.route.GET(new Request(url, { headers:{ 'x-user':'2' } })); assert.equal(denied.status, 404);
  const post = (headers, visitors = [{ day:'2026-12-14', ip:'203.0.113.1' }]) => new Request(url, { method:'POST', headers:{ 'Content-Type':'application/json', ...headers }, body:JSON.stringify({ tool:50, action:'visitors-delete', site:siteA, visitors }) });
  assert.equal((await f.route.POST(post({ origin:'https://evil.example' }))).status, 403);
  assert.equal((await f.route.POST(post({ 'x-user':'0' }))).status, 401);
  assert.equal((await f.route.POST(post({ 'x-user':'2' }))).status, 404);
  assert.equal((await f.route.POST(post({}, []))).status, 400);
  assert.equal((await f.route.POST(post({}))).status, 200);
});

test('统计脚本按页面可见时间累计，隐藏与BFCache暂停不计时，页面切换补报且仅新页面增加PV', () => {
  const tracking = visitorLoader()('lib/site-tracking.ts');
  let now = 100000, interval, id = 0;
  const requests = [], windowEvents = new Map(), documentEvents = new Map(), store = new Map();
  const location = { origin:'https://example.org', hostname:'example.org', pathname:'/', search:'' };
  const document = { title:'首页', visibilityState:'visible', referrer:'', currentScript:{ src:'https://shop.example/s/test', getAttribute:() => null }, addEventListener:(name, callback) => documentEvents.set(name, callback) };
  class Clock extends Date { static now() { return now; } }
  const context = { document, location, Date:Clock, URL, URLSearchParams, navigator:{ platform:'Win32', maxTouchPoints:0 }, crypto:{ randomUUID:() => 'visitor-event-number-' + (++id) }, sessionStorage:{ getItem:key => store.get(key), setItem:(key, value) => store.set(key, value) }, Event:class { constructor(type) { this.type = type; } }, history:{ pushState(_state, _title, path) { location.pathname = path; }, replaceState() {} }, fetch:(_url, options) => { requests.push(JSON.parse(options.body)); return Promise.resolve(); } };
  context.window = { addEventListener:(name, callback) => windowEvents.set(name, callback), dispatchEvent:event => windowEvents.get(event.type)?.(), setInterval:callback => { interval = callback; } };
  vm.runInNewContext(tracking.siteTrackerScript('https://shop.example/s/test', siteA, 'example.org'), context);
  now += 12000; interval(); assert.equal(requests.at(-1).durationSeconds, 12);
  now += 5000; document.visibilityState = 'hidden'; documentEvents.get('visibilitychange')(); assert.equal(requests.at(-1).durationSeconds, 17);
  now += 120000; interval(); assert.equal(requests.at(-1).durationSeconds, 17);
  document.visibilityState = 'visible'; documentEvents.get('visibilitychange')(); now += 4000;
  context.history.pushState({}, '', '/two'); assert.equal(requests.at(-2).durationSeconds, 21); assert.equal(requests.at(-1).page, 'https://example.org/two');
  now += 6000; windowEvents.get('pagehide')(); assert.equal(requests.at(-1).durationSeconds, 6);
  now += 60000; windowEvents.get('pageshow')(); now += 2000; interval(); assert.equal(requests.at(-1).durationSeconds, 8);
  assert.equal(requests.filter(row => row.type !== 'activity').length, 2);
  assert.ok(requests.filter(row => row.type === 'activity').every(row => row.id !== row.session));
});
