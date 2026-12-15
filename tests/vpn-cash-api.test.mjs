import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
const require=createRequire(import.meta.url);
function load(file,mocks={}){const exports={};vm.runInNewContext(ts.transpileModule(readFileSync(new URL(file,import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports,Request,Response,URL,Buffer,console:{error(){}},require:name=>name in mocks?mocks[name]:require(name)});return exports;}
const rules=load('../lib/vpn-cash-config.ts');
test('现金配置API独立校验VPN管理权限、同源及请求大小；不经过商城积分服务',async()=>{
 let denied=true,writes=0,transactions=0;
 const db={prepare(){writes++;throw Error('must not read or write');},transaction(){transactions++;throw Error('must not enter');}};
 const route=load('../app/api/admin/vpn-payments/route.ts',{'@/db/mysql-runtime':{env:{DB:db}},'@/lib/vpn-cash-config':rules,'@/lib/admin-auth':{getAdminContext:async()=>denied?null:{admin:{username:'admin'}},hasAdminPermission:()=>true,adminDenied:()=>Response.json({}, {status:403})}});
 const post=(body,origin='http://local')=>route.POST(new Request('http://local/api/admin/vpn-payments',{method:'POST',headers:{origin},body}));
 assert.equal((await route.GET(new Request('http://local/api/admin/vpn-payments?planId=1'))).status,403);assert.equal((await post('{}')).status,403);denied=false;
 assert.equal((await post('{}','https://other.example')).status,403);assert.equal((await post('not-json')).status,400);assert.equal((await post('x'.repeat(3*1024*1024+1))).status,413);assert.equal(transactions,0);assert.equal(writes,0);
});
