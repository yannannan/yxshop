import assert from 'node:assert/strict';
import test from 'node:test';
import { visitorLoader, visitorFixture, siteA } from './helpers/site-visitor-fixture.mjs';

const globals = { process:{ env:{}, cwd:() => process.cwd() } };
const modules = visitorLoader({}, globals), geo = modules('lib/ip-geolocation.ts');

test('内置真实离线库校验通过，IPv4/IPv6及映射地址统一识别，内网和无效地址保留未知', () => {
  assert.equal(geo.ipGeolocationDatabaseInfo().databaseType, 'DBIP-Country-Lite');
  assert.equal(geo.lookupIpLocation('8.8.8.8').countryCode, 'US');
  assert.equal(geo.lookupIpLocation('114.114.114.114').countryCode, 'CN');
  assert.equal(geo.lookupIpLocation('::ffff:0808:0808').ip, '8.8.8.8');
  assert.equal(geo.lookupIpLocation('::ffff:8.8.8.8').countryCode, 'US');
  assert.match(geo.lookupIpLocation('2001:4860:4860::8888').countryCode, /^[A-Z]{2}$/);
  assert.equal(geo.lookupIpLocation('8.8.8.8'), geo.lookupIpLocation('8.8.8.8'));
  for (const ip of ['',null,'invalid','8.8.8.8:443','127.0.0.1','10.0.0.1','192.168.1.1','100.64.1.1','169.254.1.1','203.0.113.1','224.0.0.1','::','::1','fc00::1','fe80::1','2001:db8::1','ff02::1','8.8.8.8%eth0']) assert.equal(geo.lookupIpLocation(ip), null, String(ip));
  for (const code of ['XX','ZZ','EU','UN','T1','AA','United States','']) assert.equal(geo.normalizeCountryCode(code), '', code);
});

test('只信任配置的IP及国家代理头，未配置国家或无效国家自动回退本地识别', () => {
  const request = new Request('https://shop.example', { headers:{ 'x-real-ip':'8.8.8.8','x-forwarded-for':'114.114.114.114','cf-ipcountry':'JP' } });
  assert.equal(geo.requestIpLocation(request).countryCode, 'US');
  assert.equal(geo.requestClientIp(request), '8.8.8.8');
  assert.equal(geo.requestClientIp(request, 'none'), '');
  const configured = visitorLoader({}, { process:{ env:{ SITE_TRACKING_COUNTRY_HEADER:'cf-ipcountry' }, cwd:() => process.cwd() } })('lib/ip-geolocation.ts');
  assert.equal(configured.requestIpLocation(request).source, 'trusted-proxy');
  assert.equal(configured.requestIpLocation(request).countryCode, 'JP');
  const invalid = new Request('https://shop.example', { headers:{ 'x-real-ip':'8.8.8.8','cf-ipcountry':'XX','x-country-code':'CN' } });
  assert.equal(configured.requestIpLocation(invalid).countryCode, 'US');
  assert.equal(geo.requestIpLocation(new Request('https://shop.example', { headers:{ 'x-forwarded-for':'8.8.8.8' } })), null);
});

test('国家库损坏时查询不阻断访问，只提示一次且检查命令明确失败', () => {
  let warnings = 0;
  const broken = visitorLoader({ 'node:fs':{ readFileSync(path) { return String(path).endsWith('.json') ? '{"sha256":"wrong-checksum"}' : Buffer.from('invalid-database'); } } }, { ...globals, console:{ warn() { warnings++; } } })('lib/ip-geolocation.ts');
  assert.equal(broken.lookupIpLocation('8.8.8.8'), null);
  assert.equal(broken.lookupIpLocation('114.114.114.114'), null);
  assert.equal(warnings, 1);
  assert.throws(() => broken.ipGeolocationDatabaseInfo(), /checksum/);
});

test('新访客采集统一写入离线国家，忽略浏览器声称国家，列表及详情直接复用', async t => {
  const f = visitorFixture(); t.after(f.close);
  const event = { id:'geo-country-event-001', session:'geo-country-session-001', page:'https://example.org/products', referrer:'', medium:'', country:'JP', client:{ ip:'114.114.114.114' } };
  const request = new Request('https://shop.example/s/test', { headers:{ origin:'https://example.org', 'x-real-ip':'8.8.8.8','user-agent':'Mozilla/5.0 Chrome/131.0' } });
  await f.tracking.recordSiteVisit('a'.repeat(64), request, event);
  const row = f.sqlite.prepare('SELECT country_code FROM site_analysis_visits').get(); assert.equal(row.country_code, 'US');
  assert.deepEqual(Array.from((await f.service.dailyVisitors(1, siteA, f.query())).rows[0].countries), ['US']);
  assert.equal((await f.service.visitorDetails(1, siteA, f.query({ day:'2026-12-14', ip:'8.8.8.8' }))).rows[0].country, 'US');
  const statistics = await f.modules('lib/site-management-service.ts').siteStatistics(1, siteA);
  assert.equal(statistics.countries.find(item => item.code === 'US').visits, 1);
  await f.tracking.recordSiteVisit('a'.repeat(64), new Request(request, { headers:{ origin:'https://example.org', 'x-real-ip':'2001:4860:4860::8888','user-agent':'Mozilla/5.0 Chrome/131.0' } }), { ...event, id:'geo-country-event-002' });
  assert.ok(f.sqlite.prepare('SELECT country_code FROM site_analysis_visits WHERE event_id=?').get('geo-country-event-002').country_code);
});

test('历史回填SQL仅填空国家及生成前的已知IP，不覆盖已有国家、内网、无IP或未来记录', async t => {
  const f = visitorFixture(); t.after(f.close);
  const us = f.seed({ ip:'8.8.8.8', country:'' }), cn = f.seed({ ip:'114.114.114.114', country:'' });
  const preserved = [f.seed({ ip:'8.8.8.8', country:'JP' }),f.seed({ ip:'10.0.0.1', country:'' }),f.seed({ ip:'', country:'' }),f.seed({ ip:'8.8.8.8', at:'2026-12-16T00:00:00Z', country:'' }),f.seed({ ip:"8.8.8.8');DROP TABLE users;--", country:'' })];
  const before = f.sqlite.prepare('SELECT * FROM site_analysis_visits ORDER BY event_id').all();
  const { generateVisitorCountrySql, visitorCountryIpQuery } = modules('lib/site-country-backfill.ts');
  let sql = '', reads = 0;
  const result = await generateVisitorCountrySql(async (after, cutoff) => { reads++; return f.sqlite.prepare(visitorCountryIpQuery).all(after, cutoff); }, async chunk => { sql += chunk; }, '2026-12-14T12:00:00.000Z');
  assert.deepEqual(f.sqlite.prepare('SELECT * FROM site_analysis_visits ORDER BY event_id').all(), before);
  assert.equal(result.matchedIps, 2); assert.equal(reads, 2); assert.doesNotMatch(sql, /DROP TABLE users/);
  assert.match(sql, /START TRANSACTION;/); assert.match(sql, /COMMIT;/); assert.match(sql, /WHERE v.country_code='' AND v.created_at<=/);
  f.sqlite.exec('CREATE TEMPORARY TABLE yx_visitor_country_backfill(client_ip TEXT PRIMARY KEY,country_code TEXT)');
  for (const chunk of sql.matchAll(/INSERT INTO yx_visitor_country_backfill[\s\S]*?;/g)) f.sqlite.exec(chunk[0]);
  const update = sql.match(/UPDATE site_analysis_visits[\s\S]*?;/)[0];
  const targets = f.sqlite.prepare(update.replace(/^UPDATE (.*?) SET v.country_code=m.country_code WHERE ([\s\S]*);$/, 'SELECT v.event_id,m.country_code FROM $1 WHERE $2').replace('BINARY c.client_ip', 'c.client_ip COLLATE BINARY')).all();
  for (const row of targets) f.sqlite.prepare('UPDATE site_analysis_visits SET country_code=? WHERE event_id=?').run(row.country_code, row.event_id);
  assert.equal(f.sqlite.prepare('SELECT country_code FROM site_analysis_visits WHERE event_id=?').get(us).country_code, 'US');
  assert.equal(f.sqlite.prepare('SELECT country_code FROM site_analysis_visits WHERE event_id=?').get(cn).country_code, 'CN');
  for (const eventId of preserved) assert.deepEqual(f.sqlite.prepare('SELECT * FROM site_analysis_visits WHERE event_id=?').get(eventId), before.find(row => row.event_id === eventId));
  assert.ok(f.sqlite.prepare('SELECT COUNT(*) AS total FROM users').get().total);
});

test('旧IPv4映射IPv6记录保持原存储标识可读，归属地查询仍规范化为IPv4', async t => {
  const f = visitorFixture(); t.after(f.close);
  f.seed({ ip:'::ffff:808:808', country:'' });
  const details = await f.service.visitorDetails(1, siteA, f.query({ day:'2026-12-14', ip:'::ffff:0808:0808' }));
  assert.equal(details.total, 1);
  assert.equal(geo.lookupIpLocation(details.rows[0].ip).countryCode, 'US');
});
