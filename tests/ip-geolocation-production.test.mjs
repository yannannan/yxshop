import assert from 'node:assert/strict';
import test from 'node:test';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { existsSync } from 'node:fs';

test('生产构建的访问接口能读取内置离线库，IPv4/IPv6写入国家且不访问真实数据库或网络', { skip:!existsSync(new URL('../dist/server/index.js', import.meta.url)) }, async () => {
  const code = `
import assert from 'node:assert/strict';
import net from 'node:net';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
net.Socket.prototype.connect = () => { throw Error('Network forbidden'); };
net.Server.prototype.listen = () => { throw Error('Listening forbidden'); };
process.env.SITE_TRACKING_IP_HEADER = 'x-real-ip';
delete process.env.SITE_TRACKING_COUNTRY_HEADER;
Object.assign(process.env,{ MYSQL_HOST:'test.invalid', MYSQL_USER:'test', MYSQL_PASSWORD:'test', MYSQL_DATABASE:'test', NODE_ENV:'production' });
const written = [];
async function execute(sql,values=[]) {
  if(sql.includes('FROM site_analysis_integrations i'))return [[{site_id:'11111111-1111-4111-8111-111111111111',user_id:1,host:'example.org',verified_at:'2026-12-01',script_token:'a'.repeat(64)}]];
  if(sql.includes('SELECT id FROM users WHERE id='))return [[{id:1}]];
  if(sql.startsWith('SELECT channel FROM site_analysis_visits'))return [[]];
  if(sql.startsWith('INSERT IGNORE INTO site_analysis_visits')){written.push(values[5]);return [{affectedRows:1}];}
  if(sql.startsWith('INSERT IGNORE INTO site_analysis_visit_clients')||sql.startsWith('UPDATE site_analysis_integrations'))return [{affectedRows:1}];
  throw Error('Unexpected SQL in isolated production test');
}
require('mysql2/promise').createPool = () => ({ execute, async getConnection(){return {execute,async beginTransaction(){},async commit(){},async rollback(){},release(){}};} });
const module = await import('./dist/server/index.js');
const handler = typeof module.default === 'function' ? module.default : module.default.fetch.bind(module.default);
for(const [index,ip] of ['8.8.8.8','114.114.114.114','2001:4860:4860::8888'].entries()) {
  const response = await handler(new Request('https://shop.example/api/site-tracker/'+'a'.repeat(64),{method:'POST',headers:{origin:'https://example.org','x-real-ip':ip,'content-type':'text/plain','user-agent':'Mozilla/5.0 Chrome/131.0'},body:JSON.stringify({id:'production-geo-event-'+index,session:'production-geo-session-1',page:'https://example.org/',referrer:'',medium:'',country:'JP'})}));
  assert.equal(response.status,204,await response.text());
}
assert.equal(written[0],'US');assert.equal(written[1],'CN');assert.match(written[2],/^[A-Z]{2}$/);
console.log('offline production country checks passed');
`;
  const { stdout } = await promisify(execFile)(process.execPath, ['--input-type=module','-e',code], { cwd:new URL('../', import.meta.url), windowsHide:true, timeout:15000, maxBuffer:100000 });
  assert.match(stdout, /offline production country checks passed/);
});
