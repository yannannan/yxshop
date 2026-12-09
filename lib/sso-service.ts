import { env } from '@/db/mysql-runtime';
import { getVerifiedSessionPhone } from '@/db/setup';
import { randomToken, digest, challenge, equal, checkedOrigin } from './sso-crypto.mjs';

function config() {
  const client=process.env.SSO_VPN_CLIENT_ID||'yxstar-vpn';
  const secret=process.env.SSO_VPN_CLIENT_SECRET||'';
  const redirect=process.env.SSO_VPN_REDIRECT_URI||'';
  if(secret.length<32)throw Error('SSO client is not configured');
  const url=new URL(redirect);checkedOrigin(url.origin);
  if(url.pathname!=='/api/auth/sso/callback'||url.search||url.hash||url.username||url.password)throw Error('Invalid SSO callback');
  return {client,secret,redirect};
}
export async function authorizeVpn(request:Request):Promise<string> {
  const c=config(),params=new URL(request.url).searchParams;
  const state=params.get('state')||'',pkce=params.get('code_challenge')||'';
  if(params.get('client_id')!==c.client||params.get('redirect_uri')!==c.redirect||params.get('code_challenge_method')!=='S256'||!/^[\w-]{43}$/.test(state)||!/^[\w-]{43}$/.test(pkce))throw Error('Invalid SSO request');
  let phone:string|null=null;
  try { phone=getVerifiedSessionPhone(request); } catch { /* malformed cookies are unauthenticated */ }
  const user=phone?await env.DB.prepare("SELECT id FROM users WHERE phone=? AND status='active'").bind(phone).first<{id:number}>():null;
  if(!user)return '/?returnTo='+encodeURIComponent('/sso/authorize?'+params.toString());
  const code=randomToken(),now=new Date();
  await env.DB.prepare('INSERT INTO yxshop_sso_codes(code_hash,user_id,client_id,redirect_uri,code_challenge,expires_at,created_at) VALUES(?,?,?,?,?,?,?)')
    .bind(digest(code),user.id,c.client,c.redirect,pkce,new Date(now.getTime()+90000).toISOString(),now.toISOString()).run();
  const target=new URL(c.redirect);target.searchParams.set('code',code);target.searchParams.set('state',state);return target.href;
}
export async function exchangeVpn(request:Request) {
  const c=config();
  const secret=request.headers.get('x-sso-client-secret')||'';
  if(!equal(secret,c.secret))return Response.json({error:'invalid_client'},{status:401});
  if(!request.headers.get('content-type')?.startsWith('application/json'))return Response.json({error:'invalid_request'},{status:415});
  const text=await request.text();if(Buffer.byteLength(text)>4096)return Response.json({error:'invalid_request'},{status:413});
  const body=JSON.parse(text) as Record<string,unknown>;
  if(!body||body.client_id!==c.client||body.redirect_uri!==c.redirect||typeof body.code!=='string'||!/^[\w-]{43}$/.test(body.code)||typeof body.code_verifier!=='string'||!/^[\w-]{43}$/.test(body.code_verifier))return Response.json({error:'invalid_grant'},{status:400});
  const code=body.code,verifier=body.code_verifier;
  const user=await env.DB.transaction(async db=>{
    const record=await db.prepare('SELECT * FROM yxshop_sso_codes WHERE code_hash=? FOR UPDATE').bind(digest(code)).first<{user_id:number;client_id:string;redirect_uri:string;code_challenge:string;expires_at:string;consumed_at:string|null}>();
    if(!record||record.consumed_at||Date.parse(record.expires_at)<=Date.now()||record.client_id!==c.client||record.redirect_uri!==c.redirect||!equal(challenge(verifier),record.code_challenge))return null;
    const current=await db.prepare("SELECT id,phone,email,permission_type FROM users WHERE id=? AND status='active'").bind(record.user_id).first();
    if(!current)return null;
    await db.prepare('UPDATE yxshop_sso_codes SET consumed_at=? WHERE code_hash=? AND consumed_at IS NULL').bind(new Date().toISOString(),digest(code)).expectChanges(1).run();
    return current;
  });
  return Response.json(user?{user}:{error:'invalid_grant'},{status:user?200:400,headers:{'Cache-Control':'no-store','Referrer-Policy':'no-referrer'}});
}
