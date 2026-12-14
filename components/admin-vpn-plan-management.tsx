'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { VpnPlan } from '../lib/vpn-plans';
import './admin-vpn-plans.css';

const money = (value: number) => '¥' + (Number(value) / 100).toFixed(2);
const traffic = (value: number) => (Number(value) / 1073741824).toLocaleString('zh-CN', { maximumFractionDigits: 3 }) + ' GiB';
async function request(body?: object) {
  const response = await fetch('/api/admin/vpn-plans', { method: body ? 'POST' : 'GET', cache: 'no-store', headers: body ? { 'Content-Type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined });
  const data = await response.json() as { message?: string; plans?: VpnPlan[] };
  if (!response.ok) throw new Error(data.message || 'VPN套餐操作失败');
  return data;
}

export function VpnPlanManagement() {
  const [plans, setPlans] = useState<VpnPlan[]>([]), [loading, setLoading] = useState(true), [busy, setBusy] = useState(0);
  const [message, setMessage] = useState(''), [error, setError] = useState('');
  const [editing, setEditing] = useState<VpnPlan | null>(null);
  const load = useCallback(async () => {
    setLoading(true); setError('');
    try { setPlans((await request()).plans || []); }
    catch (e) { setError(e instanceof Error ? e.message : 'VPN套餐读取失败'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { const timer = window.setTimeout(() => void load(), 0); return () => window.clearTimeout(timer); }, [load]);
  async function toggle(plan: VpnPlan) {
    if (busy) return;
    setBusy(plan.id); setError(''); setMessage('');
    try { await request({ action: 'status', id: Number(plan.id), active: !Number(plan.active) }); setMessage('套餐上架状态已更新'); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : '套餐状态更新失败'); }
    finally { setBusy(0); }
  }
  function create() {
    setEditing({ id: 0, slug: '', name: '', price_cents: 0, points_price: 0, duration_days: 31, traffic_bytes: 10737418240, device_limit: 2, can_carry: 0, active: 0, description: '', sort_order: 0, original_price_cents: 0, is_recommended: 0 });
  }
  return <section className="admin-vpn-plans" aria-labelledby="vpn-plans-title">
    <div className="vpn-plan-toolbar"><div><h3 id="vpn-plans-title">VPN订阅套餐</h3><p>与畅游 VPN 共用 vpn_plans 配置，充值积分包继续在“充值套餐”页签管理。</p></div><div><button disabled={loading} onClick={() => void load()}>刷新套餐</button><button disabled={loading || !!error} onClick={create}>新增订阅套餐</button></div></div>
    <p className="admin-points-notice">售价、积分兑换价及展示内容保存后由 VPN 前台读取。改价不改写已有订单金额；有待核验订单时不可修改对应套餐的天数、流量和继承规则。试用套餐使用原试用开关管理。</p>
    {error && <p className="vpn-plan-error" role="alert">{error}</p>}{message && <p className="points-message" role="status">{message}</p>}
    <div className="table-wrap"><table><thead><tr><th>套餐</th><th>现金 / 积分价</th><th>有效期 / 流量</th><th>设备 / 继承</th><th>状态 / 排序</th><th>操作</th></tr></thead><tbody>{plans.map(plan => <tr key={plan.id}>
      <td><b>{plan.name}</b><small>{plan.slug}{Number(plan.is_recommended) === 1 ? ' · 推荐' : ''}</small></td><td>{money(plan.price_cents)}<small>{Number(plan.original_price_cents) > 0 ? '原价 ' + money(plan.original_price_cents) + ' · ' : ''}{Number(plan.points_price) > 0 ? plan.points_price + ' 积分' : '未开启积分兑换'}</small></td>
      <td>{plan.duration_days} 天<small>{traffic(plan.traffic_bytes)}</small></td><td>{Number(plan.device_limit) === 0 ? '无限制' : plan.device_limit + ' 台'}<small>{Number(plan.can_carry) ? '允许流量继承' : '不继承流量'}</small></td><td>{Number(plan.active) ? '已上架' : '已下架'}<small>排序 {plan.sort_order}</small></td>
      <td><button className="text-action" disabled={!!busy} onClick={() => setEditing(plan)}>编辑</button><button className="text-action" disabled={!!busy} onClick={() => void toggle(plan)}>{Number(plan.active) ? '下架' : '上架'}</button></td>
    </tr>)}</tbody></table></div>
    {!plans.length && !error && <p>{loading ? '正在读取VPN套餐…' : '暂无正式订阅套餐，请新增配置。'}</p>}
    {editing && <VpnPlanEditor key={editing.id} initial={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); setMessage('VPN订阅套餐已保存'); void load(); }} />}
  </section>;
}

function VpnPlanEditor({ initial, onClose, onSaved }: { initial: VpnPlan; onClose: () => void; onSaved: () => void }) {
  const [draft, setDraft] = useState(() => ({ name: initial.name, slug: initial.slug, price: (Number(initial.price_cents) / 100).toFixed(2), original: (Number(initial.original_price_cents) / 100).toFixed(2), points: String(initial.points_price), days: String(initial.duration_days), gib: String(Number(initial.traffic_bytes) / 1073741824), devices: String(initial.device_limit), sort: String(initial.sort_order), description: initial.description, carry: !!Number(initial.can_carry), active: !!Number(initial.active), recommended: !!Number(initial.is_recommended) }));
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const dialog = useRef<HTMLElement>(null);
  useEffect(() => { const previous = document.activeElement as HTMLElement | null; dialog.current?.querySelector<HTMLInputElement>('input')?.focus(); return () => previous?.focus(); }, []);
  function field(key: keyof typeof draft, value: string | boolean) { setDraft(current => ({ ...current, [key]: value })); }
  async function save(event: React.FormEvent) {
    event.preventDefault(); if (busy) return; setBusy(true); setError('');
    try {
      await request({ action: 'save', id: Number(initial.id), slug: draft.slug, name: draft.name, priceCents: Math.round(Number(draft.price) * 100), originalPriceCents: Math.round(Number(draft.original) * 100), pointsPrice: Number(draft.points), durationDays: Number(draft.days), trafficGiB: Number(draft.gib), deviceLimit: Number(draft.devices), sortOrder: Number(draft.sort), description: draft.description, canCarry: draft.carry, active: draft.active, recommended: draft.recommended });
      onSaved();
    } catch (e) { setError(e instanceof Error ? e.message : '套餐保存失败'); }
    finally { setBusy(false); }
  }
  return <div className="admin-modal-mask"><section ref={dialog} className="admin-modal vpn-plan-editor" role="dialog" aria-modal="true" aria-labelledby="vpn-plan-editor-title" onKeyDown={event => {
    if (event.key === 'Escape' && !busy) onClose();
    if (event.key === 'Tab') { const controls = Array.from(dialog.current?.querySelectorAll<HTMLElement>('input:not(:disabled),textarea:not(:disabled),button:not(:disabled)') || []); const first = controls[0], last = controls.at(-1); if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); } else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); } }
  }}><h2 id="vpn-plan-editor-title">{initial.id ? '编辑VPN订阅套餐' : '新增VPN订阅套餐'}</h2><form onSubmit={save}><fieldset disabled={busy}>
    <div className="vpn-plan-fields">
      <label>套餐名称<input required maxLength={120} value={draft.name} onChange={e => field('name', e.target.value)} /></label><label>唯一英文标识<input required readOnly={!!initial.id} pattern="[a-z0-9-]{2,64}" value={draft.slug} onChange={e => field('slug', e.target.value)} /><small>创建后保持不变，不能使用 trial。</small></label>
      <label>现金售价（元）<input required type="number" min="0" max="10000000" step="0.01" value={draft.price} onChange={e => field('price', e.target.value)} /></label><label>原价（元，可选）<input required type="number" min="0" max="10000000" step="0.01" value={draft.original} onChange={e => field('original', e.target.value)} /><small>0表示不展示原价；不改变实际售价。</small></label>
      <label>兑换积分<input required type="number" min="0" max="1000000" value={draft.points} onChange={e => field('points', e.target.value)} /><small>0关闭兑换；与现金价格独立配置。</small></label><label>有效天数<input required type="number" min="1" max="1860" value={draft.days} onChange={e => field('days', e.target.value)} /></label>
      <label>总流量（GiB）<input required type="number" min="1" max="100000" step="any" value={draft.gib} onChange={e => field('gib', e.target.value)} /></label><label>设备额度（0为无限制）<input required type="number" min="0" max="50" value={draft.devices} onChange={e => field('devices', e.target.value)} /><small>套餐声明值，当前不强制限制设备并发。</small></label>
      <label>展示排序<input required type="number" min="-1000000" max="1000000" value={draft.sort} onChange={e => field('sort', e.target.value)} /><small>数字越小越靠前。</small></label>
    </div><label className="vpn-plan-description">套餐说明<textarea maxLength={500} rows={3} value={draft.description} onChange={e => field('description', e.target.value)} /></label>
    <div className="vpn-plan-switches"><label><input type="checkbox" checked={draft.carry} onChange={e => field('carry', e.target.checked)} />允许原始流量继承</label><label><input type="checkbox" checked={draft.recommended} onChange={e => field('recommended', e.target.checked)} />前台显示推荐标识</label><label><input type="checkbox" checked={draft.active} onChange={e => field('active', e.target.checked)} />上架套餐</label></div>
    <p className="vpn-plan-hint">流量按套餐总量使用，不按月重置；继承额度不超过下一套餐原始流量，已继承部分不再重复继承。</p>
    {error && <p className="vpn-plan-error" role="alert">{error}</p>}<div className="admin-form-actions"><button className="ghost-button" type="button" onClick={onClose}>取消</button><button type="submit">{busy ? '正在保存…' : '保存套餐配置'}</button></div>
  </fieldset></form></section></div>;
}
