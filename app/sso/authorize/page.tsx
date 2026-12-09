import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { authorizeVpn } from '@/lib/sso-service';
export const metadata={title:'宇星账户授权',robots:{index:false,follow:false},referrer:'no-referrer' as const};
export default async function Page({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}) {
  const values=await searchParams,params=new URLSearchParams();
  for(const [key,value] of Object.entries(values))if(typeof value==='string')params.set(key,value);
  let target:string;
  try { target=await authorizeVpn(new Request('https://sso.invalid/sso/authorize?'+params,{headers:await headers()})); }
  catch { return <main><h1>登录授权暂不可用</h1><p>请从 VPN 网站重新发起登录，或联系管理员检查单点登录配置。</p></main>; }
  redirect(target);
}
