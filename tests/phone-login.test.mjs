import assert from 'node:assert/strict';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { createHmac } from 'node:crypto';
import { visitorLoader } from './helpers/site-visitor-fixture.mjs';

function fixture({ failInsert = false, failDelete = false, smsFailure = false, production = false, pointsFailure = false } = {}) {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(`CREATE TABLE users(id INTEGER PRIMARY KEY AUTOINCREMENT,phone TEXT UNIQUE,email TEXT,status TEXT,permission_type TEXT,permission_type_name TEXT,created_at TEXT);
    CREATE TABLE yxshop_login_verification_codes(phone TEXT PRIMARY KEY,code_hash TEXT,expires_at TEXT,sent_at TEXT,channel TEXT);`);
  const points = [], messages = []; let queue = Promise.resolve();
  const DB = { prepare(original) {
    let values = [];
    const sql = original.replaceAll(' FOR UPDATE','').replace('ON DUPLICATE KEY UPDATE','ON CONFLICT(phone) DO UPDATE SET').replace(/VALUES\(([a-z_]+)\)/g,'excluded.$1');
    return { bind(...args) { values = args; return this; }, async first() { return sqlite.prepare(sql).get(...values) || null; }, async run() {
      if (failInsert && sql.startsWith('INSERT INTO users') || failDelete && sql.startsWith('DELETE FROM yxshop_login')) throw Error('private database detail');
      const result = sqlite.prepare(sql).run(...values); return { meta:{ changes:result.changes, last_row_id:result.lastInsertRowid } };
    } };
  }, async transaction(work) {
    const before = queue; let release; queue = new Promise(resolve => { release = resolve; }); await before;
    sqlite.exec('BEGIN'); try { const result = await work(DB); sqlite.exec('COMMIT'); return result; } catch (error) { sqlite.exec('ROLLBACK'); throw error; } finally { release(); }
  } };
  const hash = (phone, code) => createHmac('sha256','test-code-secret').update(phone + ':' + code).digest('hex');
  const modules = visitorLoader({ '@/db/mysql-runtime':{ env:{ DB } }, '../../../../db/setup':{ ensureDatabase:async () => {}, createMallSession:phone => phone + '.' + hash(phone,'session') }, '../../../../lib/points-service':{ async pointsBalance(id) { points.push(id); if (pointsFailure) throw Error('private points detail'); return 100; } } }, {
    process:{ env:{ AUTH_CODE_SECRET:'test-code-secret', NODE_ENV:production ? 'production' : 'development' } },
    async fetch(_url, options) { messages.push(JSON.parse(options.body)); if (smsFailure) throw Error('SMS unavailable'); return Response.json({ code:0 }); },
  });
  const send = modules('app/api/auth/send-code/route.ts'), verify = modules('app/api/auth/verify/route.ts');
  const request = (kind, body) => new Request('https://shop.example/api/auth/' + kind, { method:'POST', headers:{ 'content-type':'application/json' }, body:typeof body === 'string' ? body : JSON.stringify(body) });
  return { sqlite, points, messages,
    send:body => send.POST(request('send-code',body)), verify:body => verify.POST(request('verify',body)),
    seedUser(phone = '13800000000', email = 'existing@example.com', status = 'active') { sqlite.prepare('INSERT INTO users(phone,email,status,permission_type,permission_type_name,created_at) VALUES(?,?,?,?,?,?)').run(phone,email,status,'10001','普通用户',new Date().toISOString()); },
    seedCode(phone = '13800000000', code = '123456', expires = new Date(Date.now() + 300000).toISOString()) { sqlite.prepare('INSERT OR REPLACE INTO yxshop_login_verification_codes VALUES(?,?,?,?,?)').run(phone,hash(phone,code),expires,new Date().toISOString(),'sms'); },
    close:() => sqlite.close(),
  };
}

test('仅发送验证码即返回是否注册，不要求邮箱、不创建用户、不泄露已注册邮箱', async t => {
  for (const registered of [true,false]) {
    const f = fixture(); t.after(f.close); if (registered) f.seedUser();
    const response = await f.send({ phone:'13800000000' }), data = await response.json();
    assert.equal(response.status,200); assert.equal(data.registered,registered); assert.equal(data.ok,true); assert.equal('email' in data,false);
    assert.equal(f.messages.length,1); assert.equal(f.sqlite.prepare('SELECT COUNT(*) AS total FROM users').get().total, registered ? 1 : 0);
    assert.match(response.headers.get('cache-control'),/private, no-store/); assert.equal(f.points.length,0);
    assert.equal((await f.send({ phone:'13800000000' })).status,429);
  }
});

test('首次注册要求有效邮箱，填错后原验证码仍可重试，成功才保存邮箱并消费验证码', async t => {
  const f = fixture(); t.after(f.close); f.seedCode();
  for (const email of [undefined,'','invalid','a@@example.com','a'.repeat(255)+'@example.com']) {
    const response = await f.verify({ phone:'13800000000', code:'123456', email });
    assert.equal(response.status,400); assert.equal((await response.json()).registrationRequired,true);
    assert.ok(f.sqlite.prepare('SELECT * FROM yxshop_login_verification_codes').get()); assert.equal(f.sqlite.prepare('SELECT COUNT(*) AS total FROM users').get().total,0);
  }
  const response = await f.verify({ phone:'13800000000', code:'123456', email:'  new@example.com  ', permission_type:'10002' });
  assert.equal(response.status,200); const data = await response.json(); assert.equal(data.email,'new@example.com'); assert.equal(data.permissionType,'10001');
  assert.match(response.headers.get('set-cookie'),/mall_session=.*HttpOnly/); assert.match(response.headers.get('cache-control'),/no-store/);
  assert.equal(f.sqlite.prepare('SELECT email FROM users').get().email,'new@example.com'); assert.equal(f.points.length,1);
  assert.equal((await f.verify({ phone:'13800000000', code:'123456', email:'other@example.com' })).status,400);
});

test('已注册手机号只需验证码，提交邮箱也不会覆盖原邮箱，停用用户不能登录', async t => {
  for (const email of [undefined,'','wrong','overwrite@example.com']) {
    const f = fixture(); t.after(f.close); f.seedUser(); f.seedCode();
    const response = await f.verify({ phone:'13800000000', code:'123456', email, registered:false });
    assert.equal(response.status,200); assert.equal((await response.json()).email,'existing@example.com'); assert.equal(f.sqlite.prepare('SELECT email FROM users').get().email,'existing@example.com');
  }
  const f = fixture(); t.after(f.close); f.seedUser('13800000000','disabled@example.com','disabled'); f.seedCode();
  assert.equal((await f.verify({ phone:'13800000000', code:'123456' })).status,403); assert.equal(f.points.length,0);
});

test('注册及验证码消费在同一事务中失败回滚，并发请求同一验证码仅一个登录成功', async t => {
  for (const failure of [{ failInsert:true },{ failDelete:true }]) {
    const f = fixture(failure); t.after(f.close); f.seedCode();
    const response = await f.verify({ phone:'13800000000', code:'123456', email:'new@example.com' });
    assert.equal(response.status,503); assert.doesNotMatch(await response.text(),/private database detail/); assert.equal(response.headers.get('set-cookie'),null);
    assert.equal(f.sqlite.prepare('SELECT COUNT(*) AS total FROM users').get().total,0); assert.ok(f.sqlite.prepare('SELECT * FROM yxshop_login_verification_codes').get()); assert.equal(f.points.length,0);
  }
  const f = fixture(); t.after(f.close); f.seedCode();
  const responses = await Promise.all([f.verify({ phone:'13800000000',code:'123456',email:'new@example.com' }),f.verify({ phone:'13800000000',code:'123456',email:'new@example.com' })]);
  assert.deepEqual(responses.map(row => row.status).sort(),[200,400]); assert.equal(f.sqlite.prepare('SELECT COUNT(*) AS total FROM users').get().total,1); assert.equal(f.points.length,1);
});

test('无效请求、错误或过期验证码不能注册；短信生产失败不回退演示码；积分故障不阻断登录', async t => {
  const f = fixture(); t.after(f.close);
  for (const body of ['not-json','null','[]',{}, { phone:13800000000 }, { phone:'13800000000',code:123456 }]) assert.equal((await f.verify(body)).status,400);
  for (const body of ['null','[]',{}, { phone:13800000000 }]) assert.equal((await f.send(body)).status,400);
  f.seedCode('13800000000','123456',new Date(Date.now()-1000).toISOString()); assert.equal((await f.verify({ phone:'13800000000',code:'123456',email:'new@example.com' })).status,400);
  const production = fixture({ production:true,smsFailure:true }); t.after(production.close);
  const response = await production.send({ phone:'13800000000' }); assert.equal(response.status,503); assert.equal('demoCode' in await response.json(),false); assert.equal(production.sqlite.prepare('SELECT COUNT(*) AS total FROM yxshop_login_verification_codes').get().total,0);
  const failedPoints = fixture({ pointsFailure:true }); t.after(failedPoints.close); failedPoints.seedUser(); failedPoints.seedCode();
  assert.equal((await failedPoints.verify({ phone:'13800000000',code:'123456' })).status,200);
});
