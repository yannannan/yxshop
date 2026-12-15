export type VpnPlan = {
  id: number; slug: string; name: string; price_cents: number; points_price: number;
  duration_days: number; traffic_bytes: number; device_limit: number; can_carry: number;
  active: number; description: string; sort_order: number;
  original_price_cents: number; is_recommended: number;
};

export class VpnPlanError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}

function integer(value: unknown, min: number, max: number, label: string) {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < min || value > max) throw new VpnPlanError(label + '不正确');
  return value;
}

export function parseVpnPlan(body: Record<string, unknown>) {
  const id = integer(body.id, 0, Number.MAX_SAFE_INTEGER, '套餐编号');
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const slug = typeof body.slug === 'string' ? body.slug.trim() : '';
  const description = typeof body.description === 'string' ? body.description.trim() : '';
  if (!name || name.length > 120 || description.length > 500 || (!id && (!/^[a-z0-9-]{2,64}$/.test(slug) || slug === 'trial'))) throw new VpnPlanError('请填写有效的套餐名称、英文标识及500字以内说明');
  const price = integer(body.priceCents, 1, 1000000000, '现金售价');
  const original = integer(body.originalPriceCents, 0, 1000000000, '原价');
  if (original > 0 && original < price) throw new VpnPlanError('原价不能低于现金售价；不展示原价时填写0');
  if (body.pointsPrice !== undefined && body.pointsPrice !== 0) throw new VpnPlanError('VPN已停止积分兑换，请使用人民币价格');
  const points = 0;
  const days = integer(body.durationDays, 1, 1860, '有效天数');
  const devices = integer(body.deviceLimit, 0, 50, '设备额度');
  const sort = integer(body.sortOrder, -1000000, 1000000, '排序');
  const traffic = body.trafficGiB;
  if (typeof traffic !== 'number' || !Number.isFinite(traffic) || traffic < 1 || traffic > 100000) throw new VpnPlanError('流量需在1至100000 GiB之间');
  const bytes = Math.round(traffic * 1073741824);
  if (!Number.isSafeInteger(bytes)) throw new VpnPlanError('流量额度不正确');
  if ([body.canCarry, body.active, body.recommended].some(value => typeof value !== 'boolean')) throw new VpnPlanError('上架、推荐及流量继承开关不正确');
  return { id, name, slug, description, price, original, points, days, devices, sort, bytes, carry: Number(body.canCarry), active: Number(body.active), recommended: Number(body.recommended) };
}
