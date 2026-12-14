import { readFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import { DatabaseSync } from 'node:sqlite';
import ts from 'typescript';

const require = createRequire(import.meta.url), root = new URL('../../', import.meta.url);
export const siteA = '11111111-1111-4111-8111-111111111111', siteB = '22222222-2222-4222-8222-222222222222', siteOther = '33333333-3333-4333-8333-333333333333';
export function visitorLoader(mocks = {}, globals = {}) {
  const cache = new Map();
  function load(name) {
    const file = new URL(name, root); if (cache.has(file.href)) return cache.get(file.href);
    const exports = {}; cache.set(file.href, exports);
    const source = ts.transpileModule(readFileSync(file, 'utf8'), { fileName:file.pathname.replace(/\.mjs$/, '.ts'), compilerOptions:{ module:ts.ModuleKind.CommonJS, target:ts.ScriptTarget.ES2022, jsx:ts.JsxEmit.ReactJSX, esModuleInterop:true } }).outputText;
    vm.runInNewContext(source, { exports, Buffer, Request, Response, URL, URLSearchParams, Intl, Date, AbortController, AbortSignal, crypto:globalThis.crypto, setTimeout, clearTimeout, console:{ error() {} }, process:{ env:{} }, ...globals, require(spec) {
      if (Object.hasOwn(mocks, spec)) return mocks[spec];
      if (spec.startsWith('.') || spec.startsWith('@/')) {
        const base = new URL(spec.startsWith('@/') ? spec.slice(2) : spec, spec.startsWith('@/') ? root : file);
        return load(base.href + (/\.(?:mjs|tsx?)$/.test(base.pathname) ? '' : existsSync(new URL(base.href + '.tsx')) ? '.tsx' : '.ts'));
      }
      return require(spec);
    } }, { filename:file.pathname });
    return exports;
  }
  return load;
}
export function visitorFixture({ activity = true, failDelete = 0 } = {}) {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.function('GREATEST', { varargs:true }, (...values) => values.reduce((max, value) => value > max ? value : max));
  sqlite.exec(`CREATE TABLE users(id INTEGER PRIMARY KEY,phone TEXT,status TEXT);
    CREATE TABLE site_analysis_sites(id TEXT PRIMARY KEY,user_id INT,host TEXT,url TEXT,updated_at TEXT);
    CREATE TABLE site_analysis_integrations(site_id TEXT PRIMARY KEY,user_id INT,script_token TEXT,verified_at TEXT,last_seen_at TEXT,deleted_at TEXT,updated_at TEXT);
    CREATE TABLE site_analysis_visits(site_id TEXT,event_id TEXT,session_key TEXT,channel TEXT,page_path TEXT,country_code TEXT,created_at TEXT,PRIMARY KEY(site_id,event_id));
    CREATE TABLE site_analysis_visit_clients(site_id TEXT,event_id TEXT,client_ip TEXT,device_type TEXT,browser_name TEXT,browser_version TEXT,PRIMARY KEY(site_id,event_id));
    INSERT INTO users VALUES(1,'13800000000','active'),(2,'13900000000','active');`);
  if (activity) sqlite.exec('CREATE TABLE site_analysis_visit_activity(site_id TEXT,event_id TEXT,duration_seconds INT NOT NULL,page_module TEXT,updated_at TEXT,PRIMARY KEY(site_id,event_id));');
  for (const [index, site] of [siteA, siteB, siteOther].entries()) {
    sqlite.prepare('INSERT INTO site_analysis_sites VALUES(?,?,?,?,?)').run(site, index === 2 ? 2 : 1, index === 0 ? 'example.org' : 'other.example.org', 'https://example.org/', '2026-12-14T00:00:00Z');
    sqlite.prepare('INSERT INTO site_analysis_integrations VALUES(?,?,?,?,?,?,?)').run(site, index === 2 ? 2 : 1, String.fromCharCode(97 + index).repeat(64), '2026-12-01T00:00:00Z', '', '', '2026-12-14T00:00:00Z');
  }
  let now = Date.parse('2026-12-14T10:00:00Z'), deletes = 0, sequence = 0, transactionQueue = Promise.resolve();
  const log = [];
  const mysqlDay = "DATE_FORMAT(DATE_ADD(CAST(REPLACE(LEFT(v.created_at,19),'T',' ') AS DATETIME),INTERVAL 8 HOUR),'%Y-%m-%d')";
  function prepare(original) {
    let args = [];
    let sql = original.replaceAll(' FOR UPDATE', '').replaceAll(mysqlDay, "strftime('%Y-%m-%d',v.created_at,'+8 hours')").replaceAll(mysqlDay.replaceAll('v.created_at','created_at'), "strftime('%Y-%m-%d',created_at,'+8 hours')").replaceAll('BINARY v.page_path', 'v.page_path COLLATE BINARY').replaceAll('BINARY page_path', 'page_path COLLATE BINARY')
      .replace(/GROUP_CONCAT\(DISTINCT NULLIF\(v.country_code,''\) ORDER BY v.country_code\)/g, "GROUP_CONCAT(DISTINCT NULLIF(v.country_code,''))")
      .replace(/GROUP_CONCAT\(DISTINCT c\.(device_type|browser_name) ORDER BY c\.\1\)/g, 'GROUP_CONCAT(DISTINCT c.$1)')
      .replace(/^INSERT IGNORE/, 'INSERT OR IGNORE')
      .replace('ON DUPLICATE KEY UPDATE duration_seconds=GREATEST(duration_seconds,VALUES(duration_seconds)),updated_at=VALUES(updated_at)', 'ON CONFLICT(site_id,event_id) DO UPDATE SET duration_seconds=MAX(site_analysis_visit_activity.duration_seconds,excluded.duration_seconds),updated_at=excluded.updated_at');
    function execute(write = false) {
      log.push({ sql:original, args });
      try {
        if (/^DELETE v,c/.test(sql)) {
          if (++deletes === failDelete) throw new Error('Injected delete failure');
          const ids = sqlite.prepare('SELECT v.site_id,v.event_id ' + sql.slice(sql.indexOf('FROM '))).all(...args);
          let changes = 0;
          for (const row of ids) for (const table of [...(sql.startsWith('DELETE v,c,a ') ? ['site_analysis_visit_activity'] : []), 'site_analysis_visit_clients', 'site_analysis_visits']) changes += sqlite.prepare(`DELETE FROM ${table} WHERE site_id=? AND event_id=?`).run(row.site_id, row.event_id).changes;
          return { changes };
        }
        return write ? sqlite.prepare(sql).run(...args) : sqlite.prepare(sql).all(...args);
      } catch (error) { if (/no such table/.test(error.message)) throw Object.assign(new Error(error.message), { code:'ER_NO_SUCH_TABLE' }); throw error; }
    }
    return { bind(...values) { args = values; return this; }, async all() { return { results:execute() }; }, async first() { return execute()[0] || null; }, async run() { return { meta:execute(true) }; } };
  }
  const DB = { prepare, async transaction(work) {
    const before = transactionQueue; let release; transactionQueue = new Promise(resolve => { release = resolve; }); await before;
    sqlite.exec('BEGIN'); try { const result = await work({ prepare }); sqlite.exec('COMMIT'); return result; } catch (error) { sqlite.exec('ROLLBACK'); throw error; } finally { release(); }
  } };
  class Clock extends Date { constructor(...args) { super(...(args.length ? args : [now])); } static now() { return now; } }
  const modules = visitorLoader({ '@/db/mysql-runtime':{ env:{ DB } }, '@/lib/site-analysis-service':{
    siteAnalysisUser:async request => { const id = Number(request.headers.get('x-user') || 1); return id ? { id } : null; },
    siteAnalysisTool:async id => { if (id !== 50) throw new Error('Invalid tool'); return { id }; },
    analysisHeaders:{ 'Cache-Control':'private, no-store' },
    analysisFailure:error => Response.json({ message:error.message }, { status:error.status || 503 }),
  } }, { Date:Clock, process:{ env:{ SITE_TRACKING_COUNTRY_HEADER:'cf-ipcountry' }, cwd:() => process.cwd() } });
  const service = modules('lib/site-visitors.ts'), tracking = modules('lib/site-tracking.ts'), route = modules('app/api/tools/site-analysis/route.ts');
  function seed({ site = siteA, ip = '203.0.113.1', at = '2026-12-14T01:00:00Z', path = '/', country = 'CN', device = 'desktop', browser = 'Chrome', seconds = null, client = true, module = '首页' } = {}) {
    const id = 'visit-' + (++sequence), session = 'session-' + sequence;
    sqlite.prepare('INSERT INTO site_analysis_visits VALUES(?,?,?,?,?,?,?)').run(site, id, session, 'direct', path, country, at);
    if (client) sqlite.prepare('INSERT INTO site_analysis_visit_clients VALUES(?,?,?,?,?,?)').run(site, id, ip, device, browser, '1');
    if (seconds !== null && activity) sqlite.prepare('INSERT INTO site_analysis_visit_activity VALUES(?,?,?,?,?)').run(site, id, seconds, module, at);
    return id;
  }
  const query = values => new URLSearchParams({ from:'2026-12-13', to:'2026-12-14', ...values });
  return { sqlite, log, modules, DB, service, tracking, route, seed, query, advance:ms => { now += ms; }, close:() => sqlite.close() };
}
