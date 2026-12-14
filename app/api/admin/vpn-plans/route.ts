import { env } from '@/db/mysql-runtime';
import { adminDenied, getAdminContext, hasAdminPermission } from '@/lib/admin-auth';
import { parseVpnPlan, VpnPlanError, type VpnPlan } from '@/lib/vpn-plans';

const headers = { 'Cache-Control': 'private, no-store' };
const columns = 'id,slug,name,price_cents,points_price,duration_days,traffic_bytes,device_limit,can_carry,active,description,sort_order,original_price_cents,is_recommended';
function failure(error: unknown) {
  if (error instanceof VpnPlanError) return Response.json({ message: error.message }, { status: error.status, headers });
  const code = (error as { code?: string })?.code;
  if (code === 'ER_DUP_ENTRY') return Response.json({ message: '套餐英文标识已存在，请使用其他标识' }, { status: 409, headers });
  if (code === 'ER_NO_SUCH_TABLE' || code === 'ER_BAD_FIELD_ERROR' || /no such (?:table|column)/i.test(error instanceof Error ? error.message : '')) return Response.json({ message: '请先执行 sql/22_vpn_plan_management_20261214.sql；如未初始化VPN表，请先执行19号共享账户迁移。', code: 'VPN_PLAN_SCHEMA_REQUIRED' }, { status: 503, headers });
  console.error('VPN套餐管理失败', code || 'UNKNOWN');
  return Response.json({ message: 'VPN套餐暂时无法保存或读取，请稍后重试' }, { status: 503, headers });
}

export async function GET(request: Request) {
  const admin = await getAdminContext(request);
  if (!admin || !hasAdminPermission(admin, 'points-vpn')) return adminDenied();
  try {
    const plans = await env.DB.prepare('SELECT ' + columns + ' FROM vpn_plans WHERE is_trial=0 ORDER BY sort_order,id').all<VpnPlan>();
    return Response.json({ plans: plans.results }, { headers });
  } catch (error) { return failure(error); }
}

export async function POST(request: Request) {
  const admin = await getAdminContext(request);
  if (!admin || !hasAdminPermission(admin, 'points-vpn')) return adminDenied();
  try {
    const target = new URL(request.url), origin = request.headers.get('origin');
    let sameOrigin = origin === target.origin;
    if (origin && !sameOrigin) try { const source = new URL(origin); sameOrigin = target.protocol === 'http:' && source.protocol === 'https:' && source.host === target.host && request.headers.get('x-forwarded-proto')?.split(',')[0].trim() === 'https'; } catch { sameOrigin = false; }
    if (!origin || !sameOrigin || request.headers.get('sec-fetch-site') === 'cross-site') throw new VpnPlanError('请从本站管理端提交操作', 403);
    let body: Record<string, unknown>;
    try { body = await request.json(); } catch { throw new VpnPlanError('请求格式不正确'); }
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new VpnPlanError('请求格式不正确');
    if (body.action !== 'save' && body.action !== 'status') throw new VpnPlanError('未知套餐操作');
    const draft = body.action === 'save' ? parseVpnPlan(body) : null;
    const id = draft ? draft.id : body.id;
    if (typeof id !== 'number' || !Number.isSafeInteger(id) || id < (draft ? 0 : 1) || (!draft && typeof body.active !== 'boolean')) throw new VpnPlanError('套餐编号或状态不正确');
    const savedId = await env.DB.transaction(async db => {
      const actor = await db.prepare("SELECT id FROM users WHERE phone=? AND status='active' AND permission_type='10002' FOR UPDATE").bind(admin.admin.username).first<{ id: number }>();
      if (!actor) throw new VpnPlanError('管理身份已变化，请重新登录', 403);
      let plan: VpnPlan | null = null;
      if (id) {
        plan = await db.prepare('SELECT ' + columns + ' FROM vpn_plans WHERE id=? AND is_trial=0 FOR UPDATE').bind(id).first<VpnPlan>();
        if (!plan) throw new VpnPlanError('正式套餐不存在，试用套餐请使用原试用开关管理', 404);
      }
      let target = id;
      if (!draft) {
        await db.prepare('UPDATE vpn_plans SET active=? WHERE id=? AND is_trial=0').bind(Number(body.active), id).run();
      } else {
        if (plan && (Number(plan.duration_days) !== draft.days || Number(plan.traffic_bytes) !== draft.bytes || Number(plan.can_carry) !== draft.carry)) {
          const pending = await db.prepare("SELECT COUNT(*) AS total FROM vpn_orders WHERE plan_id=? AND status='pending'").bind(id).first<{ total: number }>();
          if (Number(pending?.total) > 0) throw new VpnPlanError('该套餐有待核验订单，不能变更天数、流量和继承规则。请先处理待核验订单，或新建套餐后下架旧套餐。', 409);
        }
        const values = [draft.name, draft.price, draft.points, draft.days, draft.bytes, draft.devices, draft.carry, draft.active, draft.description, draft.sort, draft.original, draft.recommended];
        if (plan) await db.prepare('UPDATE vpn_plans SET name=?,price_cents=?,points_price=?,duration_days=?,traffic_bytes=?,device_limit=?,can_carry=?,active=?,description=?,sort_order=?,original_price_cents=?,is_recommended=? WHERE id=? AND is_trial=0').bind(...values, id).run();
        else {
          const result = await db.prepare('INSERT INTO vpn_plans(name,price_cents,points_price,duration_days,traffic_bytes,device_limit,can_carry,active,description,sort_order,original_price_cents,is_recommended,slug,is_trial) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,0)').bind(...values, draft.slug).run();
          target = Number(result.meta.last_row_id);
        }
      }
      await db.prepare('INSERT INTO vpn_audit(actor_id,action,target_type,target_id) VALUES(?,?,?,?)').bind(actor.id, draft ? 'mall.plan.save' : 'mall.plan.status', 'plan', String(target)).run();
      return target;
    });
    return Response.json({ ok: true, id: savedId, message: 'VPN订阅套餐已保存；前台按当前配置展示' }, { headers });
  } catch (error) { return failure(error); }
}
