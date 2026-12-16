import { env } from '@/db/mysql-runtime';
import { createMallSession, ensureDatabase } from '../../../../db/setup';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { pointsBalance } from '../../../../lib/points-service';

const headers = { 'Cache-Control':'private, no-store' };
const json = (data: object, status = 200) => Response.json(data, { status, headers });
type LoginUser = { id:number; email:string; status:string; permission_type:string; permission_type_name:string };
class LoginError extends Error {
  constructor(message:string, public status = 400, public registrationRequired = false) { super(message); }
}

function hashCode(phone: string, code: string) {
  const secret = process.env.AUTH_CODE_SECRET || process.env.MYSQL_PASSWORD || '';
  return createHmac('sha256', secret).update(`${phone}:${code}`).digest('hex');
}

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return json({ message:'请求格式不正确' }, 400); }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return json({ message:'请求格式不正确' }, 400);
  const { phone, code } = body;
  if (typeof phone !== 'string' || !/^1\d{10}$/.test(phone)) return json({ message:'手机号格式不正确' }, 400);
  if (typeof code !== 'string' || !/^\d{6}$/.test(code)) return json({ message:'请输入 6 位验证码' }, 400);
  try {
    await ensureDatabase();
    const user = await env.DB.transaction(async db => {
      // Invalid registration details keep the code usable; success consumes it once.
      const verification = await db.prepare('SELECT code_hash,expires_at FROM yxshop_login_verification_codes WHERE phone=? FOR UPDATE').bind(phone).first<{ code_hash:string; expires_at:string }>();
      const expected = verification?.code_hash || '', actual = hashCode(phone, code), expires = Date.parse(verification?.expires_at || '');
      if (!/^[a-f0-9]{64}$/.test(expected) || !Number.isFinite(expires) || expires <= Date.now() || !timingSafeEqual(Buffer.from(expected), Buffer.from(actual))) throw new LoginError('验证码不正确或已过期，请重新获取');
      let existing = await db.prepare('SELECT id,email,status,permission_type,permission_type_name FROM users WHERE phone=? FOR UPDATE').bind(phone).first<LoginUser>();
      if (existing && existing.status !== 'active') throw new LoginError('账号已被停用', 403);
      if (!existing) {
        const email = typeof body.email === 'string' ? body.email.trim() : '';
        if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new LoginError('首次注册请填写正确的邮箱', 400, true);
        const result = await db.prepare('INSERT INTO users (phone,email,status,permission_type,permission_type_name,created_at) VALUES (?,?,?,?,?,?)').bind(phone, email, 'active', '10001', '普通用户', new Date().toISOString()).run();
        existing = { id:Number(result.meta.last_row_id), email, status:'active', permission_type:'10001', permission_type_name:'普通用户' };
      }
      const consumed = await db.prepare('DELETE FROM yxshop_login_verification_codes WHERE phone=? AND code_hash=?').bind(phone, expected).run();
      if (consumed.meta.changes !== 1) throw new LoginError('验证码不正确或已过期，请重新获取');
      return existing;
    });
    try { await pointsBalance(Number(user.id)); }
    catch (error) { console.error('登录积分初始化失败，将在首次使用积分时重试', (error as { code?:string })?.code || 'unavailable'); }
    return new Response(JSON.stringify({ ok:true, phone, email:user.email, permissionType:user.permission_type, permissionTypeName:user.permission_type_name }), {
      headers:{ ...headers, 'content-type':'application/json', 'set-cookie':`mall_session=${encodeURIComponent(createMallSession(phone))}; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000` },
    });
  } catch (error) {
    if (error instanceof LoginError) return json({ message:error.message, ...(error.registrationRequired ? { registrationRequired:true } : {}) }, error.status);
    console.error('手机号登录失败', (error as { code?:string })?.code || 'unavailable');
    return json({ message:'登录暂不可用，请稍后重试' }, 503);
  }
}
