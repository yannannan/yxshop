import { env } from '@/db/mysql-runtime';
import { adminDenied,getAdminContext,hasAdminPermission } from '@/lib/admin-auth';
import { CashError,readPaymentConfig,savePaymentConfig,type CashStore } from '@/lib/vpn-cash-config';
const headers={'Cache-Control':'private, no-store'};
const store=(db:Pick<typeof env.DB,'prepare'>):CashStore=>({all:async<T>(s:string,a:unknown[]=[]) => (await db.prepare(s).bind(...a).all<T>()).results,run:(s,a=[])=>db.prepare(s).bind(...a).run()});
function failure(e:unknown){if(e instanceof CashError)return Response.json({message:e.message},{status:e.status,headers});const code=(e as {code?:string})?.code;console.error('VPN cash config',code||'UNKNOWN');return Response.json({message:code==='ER_NO_SUCH_TABLE'?'请先执行 sql/24_vpn_cash_checkout_20261215.sql':'VPN收款配置暂不可用'},{status:503,headers});}
export async function GET(req:Request){const admin=await getAdminContext(req);if(!admin||!hasAdminPermission(admin,'points-vpn'))return adminDenied();try{return Response.json(await readPaymentConfig(store(env.DB),Number(new URL(req.url).searchParams.get('planId'))),{headers});}catch(e){return failure(e);}}
export async function POST(req:Request){const admin=await getAdminContext(req);if(!admin||!hasAdminPermission(admin,'points-vpn'))return adminDenied();try{
 const target=new URL(req.url),origin=req.headers.get('origin');let valid=origin===target.origin;
 if(origin&&!valid)try{const source=new URL(origin);valid=target.protocol==='http:'&&source.protocol==='https:'&&source.host===target.host&&req.headers.get('x-forwarded-proto')?.split(',')[0].trim()==='https';}catch{valid=false;}
 if(!valid||req.headers.get('sec-fetch-site')==='cross-site')throw new CashError('请从本站管理端提交',403);
 const text=await req.text();if(Buffer.byteLength(text)>3*1024*1024)throw new CashError('收款图片总大小过大',413);let body;try{body=JSON.parse(text);}catch{throw new CashError('JSON格式错误');}if(!body||Array.isArray(body)||typeof body!=='object')throw new CashError('请求格式错误');
 const id=await env.DB.transaction(db=>savePaymentConfig(store(db),admin.admin.username,body));return Response.json({ok:true,id},{headers});
}catch(e){return failure(e);}}
