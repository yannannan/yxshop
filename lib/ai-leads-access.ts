import { env } from '@/db/mysql-runtime';
import { getVerifiedSessionPhone } from '@/db/setup';

export async function canAccessAiLeads(request: Request): Promise<boolean> {
  const phone = getVerifiedSessionPhone(request);
  if (!phone) return false;
  const user = await env.DB.prepare('SELECT status FROM users WHERE phone=?').bind(phone).first<{ status: string }>();
  return user?.status === 'active';
}
