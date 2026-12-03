'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { builtInToolEntry, readToolPlans, toolBillingLabels, toolPlanKey, toolPlanLabel, toolChargeLabels, toolPagePath, toolPlanPrice, type ToolBillingCycle, type ToolChargeType } from '../lib/tool-services';
import { ToolPaymentConfig } from './admin-tool-payment';
import { ToolPointsEditor } from './tool-points-editor';
import { ToolStatistics } from './admin-tool-statistics';
import { SoftwarePublishing } from './admin-software-publishing';
import { useSiteStyle } from './site-style-context';
import { toolLogoSource } from '../lib/tool-logos';

type Row = Record<string, string | number | null>;
type Form = { id?: number; name: string; slug: string; description: string; detail: string; logo: string; techLogo: string; entryUrl: string; chargeType: ToolChargeType; price: string; pointsCost: string; plans: { cycle: ToolBillingCycle; price: string; key?: string; name?: string }[]; seoTitle: string; seoDescription: string; status: string };
export type ToolDraft = Partial<Pick<Form, 'name' | 'description' | 'detail' | 'logo' | 'price'>>;
const emptyForm = (): Form => ({ name: '', slug: '', description: '', detail: '', logo: '', techLogo: '', entryUrl: '', chargeType: 'pending', price: '0', pointsCost: '10', plans: [{ key: 'standard-times', name: '', cycle: 'times', price: '' }], seoTitle: '', seoDescription: '', status: 'inactive' });
const value = (input: unknown) => String(input ?? '');

export function ToolManagement({ autoCreate = false, initialDraft, onCreateClose }: { autoCreate?: boolean; initialDraft?: ToolDraft; onCreateClose: () => void }) {
  const { style, techToolLogos } = useSiteStyle();
  const [tools, setTools] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');
  const [form, setForm] = useState<Form | null>(() => autoCreate ? { ...emptyForm(), ...initialDraft, plans: [{ cycle: 'times', price: initialDraft?.price || '' }] } : null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [keyword, setKeyword] = useState('');
  const [savedPlans, setSavedPlans] = useState('');
  const [formMessage, setFormMessage] = useState('');
  const [pricingId, setPricingId] = useState(0);
  const [pricingModule, setPricingModule] = useState('');
  const [tab, setTab] = useState<'tools' | 'statistics'>('tools');
  const [sorts, setSorts] = useState<Record<string, string>>({});
  const [sorting, setSorting] = useState(false);
  const [sortingReady, setSortingReady] = useState(true);
  const [softwareId, setSoftwareId] = useState(0);
  const [savedTechLogo, setSavedTechLogo] = useState('');
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/admin/tool-entries', { cache: 'no-store' });
      const result = await response.json() as { tools?: Row[]; message?: string; sortingReady?: boolean };
      if (!response.ok) { setNotice(result.message || '工具读取失败'); return; }
      setTools(result.tools || []);
      setSorts({}); setSortingReady(result.sortingReady !== false);
    } catch { setNotice('无法读取工具列表，请稍后重试'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { const timer = window.setTimeout(() => void load(), 0); return () => window.clearTimeout(timer); }, [load]);
  function close() { setSavedTechLogo(''); setForm(null); setError(''); setFormMessage(''); onCreateClose(); }
  function edit(tool: Row) {
    setSavedTechLogo(techToolLogos?.[value(tool.tool_slug)] || '');
    setError(''); setFormMessage('');
    const plans = readToolPlans(tool.tool_plans_json, Number(tool.price), value(tool.billing_cycle)).map(plan => ({ ...plan, price: String(plan.price) }));
    setSavedPlans(JSON.stringify(plans));
    setForm({ id: Number(tool.id), name: value(tool.name), slug: value(tool.tool_slug), description: value(tool.description), detail: value(tool.detail), logo: value(tool.cover_image), techLogo: techToolLogos?.[value(tool.tool_slug)] || '', entryUrl: builtInToolEntry(value(tool.tool_slug)) || value(tool.tool_url), chargeType: (value(tool.tool_charge_type) || 'pending') as ToolChargeType, price: value(tool.price || 0), pointsCost: value(tool.tool_points_cost || 10), plans: plans.length ? plans : [{ cycle: 'times', price: '' }], seoTitle: value(tool.seo_title), seoDescription: value(tool.seo_description), status: value(tool.status) });
  }
  async function save(keepOpen = false) {
    if (!form || saving) return;
    setSaving(true); setError('');
    try {
      const response = await fetch('/api/admin/tools', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'save', ...form }) });
      const result = await response.json().catch(() => null) as { message?: string; id?: number } | null;
      if (!response.ok || !result || typeof result !== 'object') { setError(result?.message || (response.ok ? '服务端返回异常，请稍后重试' : `保存失败（HTTP ${response.status}）`)); return; }
      if (style === 'tech' && result.id && form.techLogo !== savedTechLogo) {
        const logoResponse = await fetch('/api/admin/tool-logos', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ slug: form.slug, logo: form.techLogo }) });
        if (!logoResponse.ok) { const failure = await logoResponse.json() as { message?: string }; setForm({ ...form, id: result.id }); setError(failure.message || '工具已保存，科技版Logo保存失败，请重试。'); return; }
        setSavedTechLogo(form.techLogo);
        window.dispatchEvent(new Event('yx-site-settings-changed'));
      }
      if (keepOpen && result.id) { setForm({ ...form, id: result.id }); setSavedPlans(JSON.stringify(form.plans)); setFormMessage('工具与套餐已保存，可在下方配置微信 / 支付宝收款码。'); }
      else close();
      setNotice('工具已保存。可在编辑面板中配置各套餐的支付二维码。'); await load();
    } catch { setError('无法连接服务器，请稍后重试'); }
    finally { setSaving(false); }
  }
  async function upload(file?: File) {
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) { setError('Logo 支持 JPG、PNG、WebP 图片'); return; }
    if (file.size > 5 * 1024 * 1024) { setError('Logo 不能超过 5MB'); return; }
    setUploading(true); setError('');
    try {
      const body = new FormData(); body.set('file', file);
      const response = await fetch('/api/product-images', { method: 'POST', body });
      const result = await response.json() as { url?: string; message?: string };
      if (!response.ok || !result.url) { setError(result.message || 'Logo 上传失败'); return; }
      setForm(current => current ? { ...current, [style === 'tech' ? 'techLogo' : 'logo']: result.url! } : current);
    } catch { setError('Logo 上传失败，请稍后重试'); }
    finally { setUploading(false); }
  }
  async function changeStatus(tool: Row) {
    try {
      const entryOnly = tool.module_key === 'handprint' || tool.preview_entry === 1;
      const response = await fetch(entryOnly ? '/api/admin/tool-entries' : '/api/admin/tools', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(entryOnly ? { action: 'visibility', slug: value(tool.tool_slug), enabled: !tool.entry_enabled } : { action: 'status', id: Number(tool.id), status: tool.status === 'active' ? 'inactive' : 'active' }) });
      const result = await response.json() as { message?: string };
      if (!response.ok) { setNotice(result.message || '操作失败'); return; }
      await load();
    } catch { setNotice('状态更新失败，请稍后重试'); }
  }
  const ordered = [...tools].sort((a, b) => Number(sorts[value(a.tool_slug)] ?? a.entry_sort) - Number(sorts[value(b.tool_slug)] ?? b.entry_sort) || value(a.tool_slug).localeCompare(value(b.tool_slug)));
  const visible = ordered.filter(tool => `${value(tool.name)} ${value(tool.description)} ${value(tool.tool_slug)}`.toLowerCase().includes(keyword.trim().toLowerCase()));
  function move(slug: string, direction: number) { const next = [...ordered], index = next.findIndex(row => row.tool_slug === slug), target = index + direction; if (index < 0 || target < 0 || target >= next.length) return; [next[index], next[target]] = [next[target], next[index]]; setSorts(Object.fromEntries(next.map((row, i) => [value(row.tool_slug), String(i * 10)]))); }
  async function saveSort() {
    if (sorting) return; setSorting(true);
    try { const response = await fetch('/api/admin/tool-entries', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'sort', entries: ordered.map(row => ({ slug: value(row.tool_slug), sort: sorts[value(row.tool_slug)] === '' ? null : Number(sorts[value(row.tool_slug)] ?? row.entry_sort) })) }) }); const result = await response.json() as { message?: string }; if (!response.ok) throw Error(result.message || '排序保存失败'); await load(); setNotice('工具顺序已保存，前台工具列表同步生效'); }
    catch (reason) { setNotice((reason as Error).message); } finally { setSorting(false); }
  }
  return <div className="tool-management">
    {notice && <div className="admin-message" role="status">{notice}</div>}
    <div className="panel-title"><div><h2>工具服务</h2><p>维护工具入口、展示顺序、积分配置与使用统计</p></div>{tab === 'tools' && <div className="panel-title-actions"><button className="refresh-list-button" type="button" onClick={() => void load()} disabled={loading}>↻ 刷新列表</button><button type="button" onClick={() => { setError(''); setSavedTechLogo(''); setForm(emptyForm()); }}>＋ 添加工具</button></div>}</div>
    <div className="order-tabs tool-admin-tabs" role="tablist" aria-label="工具服务管理"><button type="button" role="tab" id="tools-list-tab" className={tab === 'tools' ? 'active' : ''} aria-selected={tab === 'tools'} aria-controls="tools-list-panel" onClick={() => setTab('tools')}>工具管理 <span>{tools.length}</span></button><button type="button" role="tab" id="tools-stats-tab" className={tab === 'statistics' ? 'active' : ''} aria-selected={tab === 'statistics'} aria-controls="tools-stats-panel" onClick={() => setTab('statistics')}>使用统计</button></div>
    <section id="tools-list-panel" role="tabpanel" aria-labelledby="tools-list-tab" hidden={tab !== 'tools'}>
    <div className="product-filter tool-admin-filter"><b>筛选条件</b><input aria-label="查找工具" value={keyword} onChange={event => setKeyword(event.target.value)} placeholder="工具名称、描述、页面标识" /><small>共 {visible.length} 个工具</small><button type="button" disabled={sorting || loading || !Object.keys(sorts).length || !sortingReady} onClick={() => void saveSort()}>{sorting ? '正在保存…' : '保存排序'}</button></div>
    {!sortingReady && <p className="tool-stat-notes">执行15号增量SQL后可保存排序和目录入口状态。工具使用仍可继续。</p>}
    <div className="table-wrap tool-admin-table-wrap"><table className="tool-admin-table"><colgroup><col className="tool-col-sort" /><col className="tool-col-name" /><col className="tool-col-page" /><col className="tool-col-pricing" /><col className="tool-col-entry" /><col className="tool-col-status" /><col className="tool-col-actions" /></colgroup><thead><tr><th>排序</th><th>工具</th><th>独立页面</th><th>收费方式 / 套餐</th><th>入口配置</th><th>状态</th><th>操作</th></tr></thead><tbody>{visible.map(tool => <tr key={value(tool.tool_slug)}>
      <td><div className="tool-sort-control"><input aria-label={`${value(tool.name)}排序`} type="number" min="0" max="1000000" step="1" disabled={sorting || !sortingReady} value={sorts[value(tool.tool_slug)] ?? value(tool.entry_sort)} onChange={event => setSorts(previous => ({ ...previous, [value(tool.tool_slug)]: event.target.value }))} /><div><button type="button" aria-label={`上移${value(tool.name)}`} disabled={sorting || !sortingReady || Boolean(keyword.trim()) || ordered[0] === tool} onClick={() => move(value(tool.tool_slug), -1)}>↑</button><button type="button" aria-label={`下移${value(tool.name)}`} disabled={sorting || !sortingReady || Boolean(keyword.trim()) || ordered.at(-1) === tool} onClick={() => move(value(tool.tool_slug), 1)}>↓</button></div></div></td>
      <td><div className="admin-product-cell"><Image unoptimized src={toolLogoSource({ slug: value(tool.tool_slug), name: value(tool.name), logo: value(tool.cover_image) }, style, techToolLogos)} alt="" width={44} height={44} /><div><b title={value(tool.name)}>{value(tool.name)}</b>{tool.module_key === 'handprint' && <small className="tool-module-label">文件在线签名子功能</small>}{tool.preview_entry === 1 && <small className="tool-module-label">内置界面预览</small>}<small title={value(tool.description)}>{value(tool.description)}</small></div></div></td>
      <td><Link className="tool-page-link" title={toolPagePath(value(tool.tool_slug))} href={toolPagePath(value(tool.tool_slug))} target="_blank">{toolPagePath(value(tool.tool_slug))}</Link></td>
      <td>{tool.preview_entry === 1 ? '免费预览' : toolChargeLabels[value(tool.tool_charge_type) as ToolChargeType] || '收费待确认'}{tool.preview_entry === 1 && <small>尚未接入采集与扣费</small>}{tool.tool_charge_type === 'points' && <small>{value(tool.tool_points_cost)} 积分 / 次</small>}{tool.tool_charge_type === 'paid' && readToolPlans(tool.tool_plans_json, Number(tool.price), value(tool.billing_cycle)).map(plan => <small key={toolPlanKey(plan)}>{toolPlanLabel(plan)} · {toolPlanPrice(plan)}</small>)}</td>
      <td>{builtInToolEntry(value(tool.tool_slug)) ? '内置功能' : tool.tool_url ? '已配置' : '待配置'}</td>
      <td><span className={`status ${tool.status === 'active' ? 'active' : 'inactive'}`}>{tool.preview_entry === 1 ? tool.entry_enabled ? '目录已显示' : '目录已隐藏' : tool.module_key === 'handprint' && tool.owner_status !== 'active' ? '主工具已停用' : tool.status === 'active' ? '已启用' : '已停用'}</span></td>
      <td><div className="tool-admin-actions">{tool.preview_entry === 1 ? <Link className="text-action" href="/ai-leads" target="_blank">宣传页预览</Link> : tool.module_key === 'handprint' ? <button className="text-action" onClick={() => { const owner = tools.find(row => row.tool_slug === 'document-signature'); if (owner) edit(owner); }}>所属工具配置</button> : <button className="text-action" onClick={() => edit(tool)}>编辑 / 收款配置</button>}
        {tool.tool_slug === 'c-drive-cleaner' && <button className="text-action" onClick={() => setSoftwareId(Number(tool.id))}>软件发布</button>}{tool.preview_entry !== 1 && <button className="text-action" onClick={() => { setPricingModule(value(tool.module_key)); setPricingId(Number(tool.id)); }}>积分配置</button>}<button className="text-action" disabled={tool.preview_entry === 1 && !sortingReady} onClick={() => void changeStatus(tool)}>{tool.preview_entry === 1 ? tool.entry_enabled ? '隐藏目录' : '显示目录' : tool.module_key === 'handprint' ? tool.entry_enabled ? '停用入口' : '启用入口' : tool.status === 'active' ? '停用' : '启用'}</button></div></td>
    </tr>)}</tbody></table>{!loading && !visible.length && <p className="tool-directory-empty">暂无工具，请添加或执行初始化 SQL。</p>}</div>
    </section>
    {tab === 'statistics' && <section id="tools-stats-panel" role="tabpanel" aria-labelledby="tools-stats-tab"><ToolStatistics /></section>}
    {pricingId > 0 && <ToolPointsEditor id={pricingId} moduleKey={pricingModule} onClose={() => setPricingId(0)} onSaved={() => { setNotice('积分配置已保存'); void load(); }} />}
    {softwareId > 0 && <SoftwarePublishing id={softwareId} onClose={() => setSoftwareId(0)} />}
    {form && <div className="admin-modal-mask"><section className="admin-modal tool-editor-modal product-editor-modal" role="dialog" aria-modal="true" aria-labelledby="tool-editor-title"><div className="editor-head"><div><span className="section-kicker">TOOL SERVICE</span><b id="tool-editor-title">{form.id ? '编辑工具' : '添加工具'}</b></div><button className="modal-close" disabled={saving || uploading} onClick={close} aria-label="关闭工具编辑">×</button></div>
      <div className="tool-editor-section"><h3>入口展示</h3><div className="tool-editor-grid">
        <label>工具名称<input autoFocus value={form.name} onChange={event => setForm({ ...form, name: event.target.value })} /></label>
        <label>工具 Logo<div className="tool-logo-upload"><Image unoptimized src={toolLogoSource({ slug: form.slug, name: form.name, logo: form.logo }, style, { ...techToolLogos, [form.slug]: form.techLogo })} alt="Logo 预览" width={52} height={52} /><input type="file" accept="image/png,image/jpeg,image/webp" disabled={uploading} onChange={event => void upload(event.target.files?.[0])} /></div><small>当前编辑{style === 'tech' ? '科技版' : '经典版'}Logo，前后台同步；两个版本的Logo分别保存。</small></label><button type="button" className="text-action" disabled={uploading || saving} onClick={() => setForm({ ...form, [style === 'tech' ? 'techLogo' : 'logo']: '' })}>恢复默认Logo</button>
        <label className="wide-field">工具描述<textarea value={form.description} onChange={event => setForm({ ...form, description: event.target.value })} placeholder="工具列表中的简短介绍" /></label>
        <label className="wide-field">工具入口链接<input value={builtInToolEntry(form.slug) || form.entryUrl} readOnly={Boolean(builtInToolEntry(form.slug))} onChange={event => setForm({ ...form, entryUrl: event.target.value })} placeholder="https://… 或 /站内工具路径，可暂时留空" /></label>{builtInToolEntry(form.slug) && <p className="tool-editor-hint wide-field">此工具已有独立操作页面，无需填写外部入口。免费、积分、会员和按次价格在下面单独配置。</p>}
        <label>展示状态<select value={form.status} onChange={event => setForm({ ...form, status: event.target.value })}><option value="inactive">暂不展示</option><option value="active">启用展示</option></select></label>
      </div></div>
      <div className="tool-editor-section"><h3>收费与收款</h3><div className="tool-editor-grid"><label>收费方式<select value={form.chargeType} onChange={event => setForm({ ...form, chargeType: event.target.value as ToolChargeType })}><option value="pending">待确认</option><option value="free">免费</option><option value="paid">收费</option><option value="points">按积分（全工具通用）</option></select></label></div>{form.chargeType === 'points' && <div className="tool-editor-grid"><label>会员 / 套餐分类<input value="通用积分" readOnly /></label><label>套餐周期<select value="points" disabled><option value="points">按积分</option></select></label><label>每次成功处理消耗积分<input type="number" min="1" max="1000000" step="1" value={form.pointsCost} onChange={event => setForm({ ...form, pointsCost: event.target.value })} /></label><p className="tool-editor-hint">所有积分工具共用账户余额。成功处理才扣积分，失败和预览不扣；已有本工具会员和次数优先使用。充值套餐及收款码请在“积分管理”配置。内置印章、视频、站长分析和图片处理已接通；外部工具需服务端接入成功回调后开放，不能只填写普通网页链接。</p></div>}{form.chargeType === 'paid' && <><div className="tool-plan-editor">{form.plans.map((plan, index) => <div className="tool-plan-row" key={index}><label>会员 / 套餐分类<input value={plan.name || ''} maxLength={40} placeholder="例如：基础会员、专业会员、单次制作" onChange={event => setForm({ ...form, plans: form.plans.map((item, i) => i === index ? { ...item, name: event.target.value } : item) })} /></label><label>套餐周期<select value={plan.cycle} onChange={event => event.target.value === 'points' ? setForm({ ...form, chargeType: 'points' }) : setForm({ ...form, plans: form.plans.map((item, i) => i === index ? { ...item, cycle: event.target.value as ToolBillingCycle } : item) })}><option value="points">按积分（通用账户）</option>{Object.entries(toolBillingLabels).map(([cycle, label]) => <option key={cycle} value={cycle}>{label}</option>)}</select></label><label>价格（元）<input type="number" min="0.01" step="0.01" value={plan.price} onChange={event => setForm({ ...form, plans: form.plans.map((item, i) => i === index ? { ...item, price: event.target.value } : item) })} /></label><button type="button" disabled={form.plans.length <= 1} onClick={() => setForm({ ...form, plans: form.plans.filter((_, i) => i !== index) })}>移除</button></div>)}<button type="button" disabled={form.plans.length >= 24} onClick={() => { setForm({ ...form, plans: [...form.plans, { key: crypto.randomUUID(), name: '', cycle: 'month', price: '' }] }); }}>＋ 添加会员 / 按次套餐</button></div><p className="tool-editor-hint">每个工具的会员及按次权益独立。同一周期可按会员分类分别定价；分类名称 + 周期不能重复。按次成功处理才扣一次，打开页面和失败不扣次；内置印章、视频、站长分析和图片处理已接入扣次，其他工具需接入成功处理回调。包月 / 包年按北京时间自然月 / 年，从每笔支付核验起生效，不自动续费。</p><button type="button" disabled={saving || uploading} onClick={() => void save(true)}>{saving ? '正在保存…' : '保存并配置收款码'}</button>{formMessage && <p role="status" className="tool-payment-message">{formMessage}</p>}{form.id ? <ToolPaymentConfig id={form.id} plans={form.plans.map(plan => ({ ...plan, price: Number(plan.price) }))} disabled={saving || savedPlans !== JSON.stringify(form.plans)} /> : <p className="tool-editor-hint">保存工具与套餐后，可直接在本面板上传支付二维码。</p>}</>}</div>
      <div className="tool-editor-section"><h3>独立页面与搜索展示</h3><div className="tool-editor-grid"><label className="wide-field">页面标识<input value={form.slug} readOnly={Boolean(form.id && form.slug)} onChange={event => setForm({ ...form, slug: event.target.value })} placeholder="例如 c-drive-cleaner" /><small>独立地址：{toolPagePath(form.slug || 'your-tool')}，保存后固定。</small></label><label className="wide-field">工具详细介绍<textarea value={form.detail} onChange={event => setForm({ ...form, detail: event.target.value })} placeholder="独立页面展示的功能说明和使用方式" /></label><label className="wide-field">SEO 标题（可选）<input value={form.seoTitle} onChange={event => setForm({ ...form, seoTitle: event.target.value })} placeholder="留空时使用工具名称" /></label><label className="wide-field">SEO 描述（可选）<textarea value={form.seoDescription} onChange={event => setForm({ ...form, seoDescription: event.target.value })} placeholder="留空时使用工具描述" /></label></div></div>
      {error && <div className="product-editor-error" role="alert">{error}</div>}<div className="admin-form-actions"><button className="ghost-button" disabled={saving || uploading} onClick={close}>取消</button><button disabled={saving || uploading} onClick={() => void save()}>{saving ? '正在保存…' : uploading ? '正在上传…' : '保存工具'}</button></div>
    </section></div>}
  </div>;
}
