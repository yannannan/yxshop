'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { VpnPlan } from '../lib/vpn-plans';
import './admin-vpn-plans.css';
import { VpnCashPaymentEditor } from './vpn-cash-payment-editor';

const money = (value: number) => '¥' + (Number(value) / 100).toFixed(2);
const traffic = (value: number) => (Number(value) / 1073741824).toLocaleString('zh-CN', { maximumFractionDigits: 3 }) + ' GiB';
async function request(body?: object) {
  const response = await fetch('/api/admin/vpn-plans', { method: body ? 'POST' : 'GET', cache: 'no-store', headers: body ? { 'Content-Type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined });
  const data = await response.json() as { ok?: boolean; id?: number; message?: string; plans?: VpnPlan[] };
  if (!response.ok) throw new Error(data.message || 'VPN套餐操作失败');
  if (body ? !data.ok || !Number.isSafeInteger(data.id) : !Array.isArray(data.plans)) throw new Error('服务端返回异常，请刷新套餐确认操作结果');
  return data;
}

export function VpnPlanManagement() {
  const [plans, setPlans] = useState<VpnPlan[]>([]), [loading, setLoading] = useState(true), [busy, setBusy] = useState(0);
  const [message, setMessage] = useState(''), [error, setError] = useState('');
  const [cashPlan, setCashPlan] = useState<VpnPlan | null>(null);
  const [editing, setEditing] = useState<VpnPlan | null>(null);
  const closeEditor = useCallback(() => setEditing(null), []);
  const editorOpener = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    if (!editing && !loading && editorOpener.current) { editorOpener.current.focus(); editorOpener.current = null; }
  }, [editing, loading]);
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
  function create(event: React.MouseEvent<HTMLButtonElement>) {
    editorOpener.current = event.currentTarget;
    setEditing({ id: 0, slug: '', name: '', price_cents: 0, points_price: 0, duration_days: 31, traffic_bytes: 10737418240, device_limit: 2, can_carry: 0, active: 0, description: '', sort_order: 0, original_price_cents: 0, is_recommended: 0 });
  }
  return <section className="admin-vpn-plans" aria-labelledby="vpn-plans-title">
    <div className="vpn-plan-toolbar"><div><h3 id="vpn-plans-title">VPN订阅套餐</h3><p>统一管理订阅套餐的价格、使用权益和展示状态，保存后在畅游 VPN 套餐页展示。</p></div><div><button disabled={loading || !!busy} onClick={() => void load()}>刷新套餐</button><button disabled={loading || !!busy || !!error} onClick={create}>新增订阅套餐</button></div></div>
    <p className="admin-points-notice">人民币售价及展示内容保存后由 VPN 前台读取。改价不改写已有订单金额；有待核验订单时不可修改对应套餐的天数、流量和继承规则。试用套餐使用原试用开关管理。</p>
    {error && <p className="vpn-plan-error" role="alert">{error}</p>}{message && <p className="points-message" role="status">{message}</p>}
    <div className="points-packages vpn-plan-cards" aria-label="VPN订阅套餐列表" aria-busy={loading}>{plans.map(plan => <article className={'points-package vpn-plan-card' + (Number(plan.is_recommended) ? ' featured' : '')} key={plan.id} aria-labelledby={'vpn-plan-name-' + plan.id}>
      <header className="vpn-plan-card-heading"><div><h4 id={'vpn-plan-name-' + plan.id}>{plan.name}</h4><small>{plan.slug}</small></div>{Number(plan.is_recommended) === 1 && <span className="vpn-plan-recommend">推荐</span>}</header>
      <h3>{traffic(plan.traffic_bytes).replace(' GiB', '')}<small>GiB 总流量</small></h3>
      <div className="points-price">{money(plan.price_cents)}<small> / {plan.duration_days} 天</small></div>
      <div className="vpn-plan-original">{Number(plan.original_price_cents) > 0 && <>原价 <del>{money(plan.original_price_cents)}</del></>}</div>
      <dl className="vpn-plan-facts"><div><dt>设备额度</dt><dd>{Number(plan.device_limit) === 0 ? '无限制' : plan.device_limit + ' 台'}</dd></div><div><dt>流量继承</dt><dd>{Number(plan.can_carry) ? '支持' : '不支持'}</dd></div></dl>
      <p className="vpn-plan-card-description">{plan.description || '暂无套餐说明'}</p>
      <div className="vpn-plan-card-status"><span className={Number(plan.active) ? 'is-active' : 'is-inactive'}>{Number(plan.active) ? '已上架' : '已下架'}</span><small>排序 {plan.sort_order}</small></div>
      <button className="points-primary" disabled={loading || !!busy} onClick={event => { editorOpener.current = event.currentTarget; setEditing(plan); }}>编辑 / 配置套餐</button>
      <button className="points-primary" disabled={loading || !!busy} onClick={()=>setCashPlan(plan)}>配置人民币收款码</button>
      <button className="text-action" disabled={loading || !!busy} onClick={() => void toggle(plan)}>{busy === plan.id ? '正在更新…' : Number(plan.active) ? '下架' : '上架'}</button>
    </article>)}</div>
    {!plans.length && !error && <p>{loading ? '正在读取VPN套餐…' : '暂无正式订阅套餐，请新增配置。'}</p>}
    {cashPlan && <VpnCashPaymentEditor plan={cashPlan} endpoint="/api/admin/vpn-payments" onClose={()=>setCashPlan(null)} />}
    {editing && <VpnPlanEditor key={editing.id} initial={editing} onClose={closeEditor} onSaved={() => { setEditing(null); setMessage('VPN订阅套餐已保存'); void load(); }} />}
  </section>;
}

function VpnPlanEditor({ initial, onClose, onSaved }: { initial: VpnPlan; onClose: () => void; onSaved: () => void }) {
  const [draft, setDraft] = useState(() => ({ name: initial.name, slug: initial.slug, price: (Number(initial.price_cents) / 100).toFixed(2), original: (Number(initial.original_price_cents) / 100).toFixed(2), days: String(initial.duration_days), gib: String(Number(initial.traffic_bytes) / 1073741824), devices: String(initial.device_limit), sort: String(initial.sort_order), description: initial.description, carry: !!Number(initial.can_carry), active: !!Number(initial.active), recommended: !!Number(initial.is_recommended) }));
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const dialog = useRef<HTMLElement>(null), saving = useRef(false);
  useEffect(() => {
    const previous = document.activeElement, overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialog.current?.querySelector<HTMLInputElement>('input')?.focus();
    function keydown(event: KeyboardEvent) {
      if (event.key === 'Escape') { event.preventDefault(); if (!saving.current) onClose(); }
      if (event.key === 'Tab') {
        const controls = Array.from(dialog.current?.querySelectorAll<HTMLElement>('input:not(:disabled),textarea:not(:disabled),button:not(:disabled)') || []);
        const first = controls[0], last = controls.at(-1);
        if (!first) { event.preventDefault(); dialog.current?.focus(); }
        else if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
    }
    document.addEventListener('keydown', keydown);
    return () => { document.body.style.overflow = overflow; document.removeEventListener('keydown', keydown); if (previous instanceof HTMLElement && previous.isConnected) previous.focus(); };
  }, [onClose]);
  function field(key: keyof typeof draft, value: string | boolean) { setDraft(current => ({ ...current, [key]: value })); }
  async function save(event: React.FormEvent) {
    event.preventDefault(); if (saving.current) return; saving.current = true; setBusy(true); setError('');
    try {
      await request({ action: 'save', id: Number(initial.id), slug: draft.slug, name: draft.name, priceCents: Math.round(Number(draft.price) * 100), originalPriceCents: Math.round(Number(draft.original) * 100), pointsPrice: 0, durationDays: Number(draft.days), trafficGiB: Number(draft.gib), deviceLimit: Number(draft.devices), sortOrder: Number(draft.sort), description: draft.description, canCarry: draft.carry, active: draft.active, recommended: draft.recommended });
      onSaved();
    } catch (e) { setError(e instanceof Error ? e.message : '套餐保存失败'); }
    finally { saving.current = false; setBusy(false); }
  }
  return <div className="admin-modal-mask points-package-mask"><section ref={dialog} tabIndex={-1} className="admin-modal points-package-dialog vpn-plan-editor" role="dialog" aria-modal="true" aria-labelledby="vpn-plan-editor-title" aria-describedby="vpn-plan-editor-hint">
    <header className="points-package-heading"><div><span>VPN订阅套餐</span><h2 id="vpn-plan-editor-title">{initial.id ? '编辑套餐与使用权益' : '新增套餐与使用权益'}</h2><p id="vpn-plan-editor-hint">填写价格、流量和展示信息，最后统一保存。</p></div><button className="points-package-close" type="button" disabled={busy} onClick={onClose} aria-label="关闭套餐编辑">×</button></header>
    <form className="points-package-form" onSubmit={save} aria-busy={busy}>
      <div className="points-package-body">
        <fieldset className="points-package-fields" disabled={busy}><legend>套餐信息</legend><div className="points-package-grid">
          <label>套餐名称<input required maxLength={120} value={draft.name} onChange={e => field('name', e.target.value)} /></label><label>唯一英文标识<input required readOnly={!!initial.id} pattern="[a-z0-9-]{2,64}" value={draft.slug} onChange={e => field('slug', e.target.value)} /><small>创建后保持不变，不能使用 trial。</small></label>
          <label className="points-package-wide">套餐说明<textarea maxLength={500} rows={2} value={draft.description} onChange={e => field('description', e.target.value)} /></label>
        </div></fieldset>
        <fieldset className="points-package-fields" disabled={busy}><legend>价格与展示</legend><div className="points-package-grid">
          <label>现金售价（元）<input required type="number" min="0.01" max="10000000" step="0.01" value={draft.price} onChange={e => field('price', e.target.value)} /></label><label>原价（元，可选）<input required type="number" min="0" max="10000000" step="0.01" value={draft.original} onChange={e => field('original', e.target.value)} /><small>0表示不展示原价；不改变实际售价。</small></label>
          <label>展示排序<input required type="number" min="-1000000" max="1000000" value={draft.sort} onChange={e => field('sort', e.target.value)} /><small>数字越小越靠前。</small></label>
        </div></fieldset>
        <fieldset className="points-package-fields" disabled={busy}><legend>使用权益</legend><div className="points-package-grid">
          <label>有效天数<input required type="number" min="1" max="1860" value={draft.days} onChange={e => field('days', e.target.value)} /></label><label>总流量（GiB）<input required type="number" min="1" max="100000" step="any" value={draft.gib} onChange={e => field('gib', e.target.value)} /></label>
          <label>设备额度（0为无限制）<input required type="number" min="0" max="50" value={draft.devices} onChange={e => field('devices', e.target.value)} /><small>套餐声明值，当前不强制限制设备并发。</small></label>
        </div><div className="vpn-plan-switches"><label><input type="checkbox" checked={draft.carry} onChange={e => field('carry', e.target.checked)} />允许原始流量继承</label><label><input type="checkbox" checked={draft.recommended} onChange={e => field('recommended', e.target.checked)} />前台显示推荐标识</label><label><input type="checkbox" checked={draft.active} onChange={e => field('active', e.target.checked)} />上架套餐</label></div></fieldset>
        <p className="vpn-plan-hint">流量按套餐总量使用，不按月重置；继承额度不超过下一套餐原始流量，已继承部分不再重复继承。有待核验订单时，请先处理订单，再修改天数、流量或继承规则。</p>
      </div>
      <footer className="points-package-footer">{error && <p className="points-package-error" role="alert">{error}</p>}<div><p>套餐信息、使用权益和展示设置将一起保存。<small>关闭将放弃本次未保存的修改。</small></p><div className="points-package-footer-actions"><button className="points-package-cancel" type="button" disabled={busy} onClick={onClose}>取消</button><button className="points-package-save" type="submit" disabled={busy}>{busy ? '正在保存…' : '保存全部配置'}</button></div></div></footer>
    </form>
  </section></div>;
}
