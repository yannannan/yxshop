import { exchangeVpn } from '@/lib/sso-service';
export const runtime='nodejs';
export async function POST(request:Request) {
  try { return await exchangeVpn(request); }
  catch { return Response.json({error:'sso_unavailable'},{status:503,headers:{'Cache-Control':'no-store'}}); }
}
