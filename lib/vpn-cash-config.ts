// VPN现金收款规则；商城与VPN各保存同一份实现，只访问VPN业务表。
export class CashError extends Error { constructor(message: string, public status = 400) { super(message); } }
export type PaymentDraft = { type: 'wechat' | 'alipay'; imageUrl: string; enabled: boolean };
export interface CashStore {
  all<T>(sql: string, args?: unknown[]): Promise<T[]>;
  run(sql: string, args?: unknown[]): Promise<unknown>;
}
export function parsePaymentDrafts(value: unknown): PaymentDraft[] {
  if (!Array.isArray(value) || value.length !== 2) throw new CashError('请同时提交微信和支付宝收款配置');
  const seen = new Set<string>();
  return value.map(item => {
    if (!item || !['wechat','alipay'].includes(item.type) || seen.has(item.type) || typeof item.enabled !== 'boolean' || typeof item.imageUrl !== 'string') throw new CashError('收款配置格式不正确');
    seen.add(item.type);
    if (item.imageUrl) {
      const match = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(item.imageUrl);
      if (!match || item.imageUrl.length > 1400000) throw new CashError('请上传1MB以内的PNG、JPEG或WebP收款码');
      const bytes = Buffer.from(match[2], 'base64');
      const valid = match[1] === 'png' ? bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])) : match[1] === 'jpeg' ? bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255 : bytes.subarray(0,4).toString() === 'RIFF' && bytes.subarray(8,12).toString() === 'WEBP';
      if (!valid || bytes.length > 1048576 || bytes.toString('base64') !== match[2]) throw new CashError('收款码图片格式或大小不正确');
    }
    if (item.enabled && !item.imageUrl) throw new CashError('请先上传图片再启用支付方式');
    return { type: item.type, enabled: item.enabled, imageUrl: item.imageUrl };
  });
}
export async function readPaymentConfig(db: CashStore, id: number) {
  if (!Number.isSafeInteger(id) || id < 1) throw new CashError('套餐编号无效');
  const [plan] = await db.all<{id:number;name:string;price_cents:number}>('SELECT id,name,price_cents FROM vpn_plans WHERE id=? AND is_trial=0',[id]);
  if (!plan) throw new CashError('正式套餐不存在',404);
  const qrs = await db.all('SELECT type,image_url,enabled FROM vpn_plan_payment_qrs WHERE plan_id=? AND amount_cents=?',[id,plan.price_cents]);
  return { plan, qrs };
}
export async function savePaymentConfig(db: CashStore, phone: string, body: Record<string,unknown>) {
  const id = body.planId, amount = body.amountCents;
  if (typeof id !== 'number' || !Number.isSafeInteger(id) || id < 1 || typeof amount !== 'number' || !Number.isSafeInteger(amount) || amount < 1 || amount > 1000000000) throw new CashError('套餐编号或现金金额无效');
  const drafts = parsePaymentDrafts(body.paymentQrs);
  const [actor] = await db.all<{id:number}>("SELECT id FROM users WHERE phone=? AND status='active' AND permission_type='10002' FOR UPDATE",[phone]);
  if (!actor) throw new CashError('管理权限已变化，请重新登录',403);
  const [plan] = await db.all<{price_cents:number}>('SELECT price_cents FROM vpn_plans WHERE id=? AND is_trial=0 FOR UPDATE',[id]);
  if (!plan) throw new CashError('正式套餐不存在',404);
  if (Number(plan.price_cents) !== amount) throw new CashError('套餐价格已变化，请刷新后重新配置对应金额的收款码',409);
  for (const qr of drafts) {
    const [old] = await db.all('SELECT id FROM vpn_plan_payment_qrs WHERE plan_id=? AND amount_cents=? AND type=? FOR UPDATE',[id,amount,qr.type]);
    if (old) await db.run('UPDATE vpn_plan_payment_qrs SET image_url=?,enabled=? WHERE plan_id=? AND amount_cents=? AND type=?',[qr.imageUrl,Number(qr.enabled),id,amount,qr.type]);
    else await db.run('INSERT INTO vpn_plan_payment_qrs(plan_id,amount_cents,type,image_url,enabled) VALUES(?,?,?,?,?)',[id,amount,qr.type,qr.imageUrl,Number(qr.enabled)]);
  }
  await db.run("INSERT INTO vpn_audit(actor_id,action,target_type,target_id) VALUES(?,'cash.payment.save','plan',?)",[actor.id,String(id)]);
  return id;
}
