'use client';
import { useEffect, useId, useRef, useState, type ReactNode, type MouseEvent } from 'react';
import { ArrowPathIcon, ClockIcon, DocumentDuplicateIcon, GlobeAltIcon, UsersIcon } from '@heroicons/react/24/outline';
import { useI18n } from './language-provider';
import { IpGeolocationAttribution } from './ip-geolocation-attribution';
import { siteAnalysisRequest as api } from '../lib/site-analysis-client';
import { visitorDay, visitorTime, type VisitorPage, type VisitorDetailPage, type VisitorGroup } from '../lib/site-visitor-types';

const devices: Record<string, string> = { desktop:'PC端', mobile:'手机端', ipad:'iPad', tablet:'其他平板', unknown:'未识别终端' };
const keyOf = (row: VisitorGroup) => `${row.day}:${row.ip}`;
function openDatePicker(event: MouseEvent<HTMLInputElement>) {
  try { event.currentTarget.showPicker?.(); } catch { /* Keep native date entry available when showPicker is unsupported. */ }
}
function VisitorDialog({ title, children, onClose, busy = false }: { title:string; children:ReactNode; onClose:()=>void; busy?:boolean }) {
  const { t } = useI18n(), ref = useRef<HTMLDialogElement>(null), titleId = useId();
  useEffect(() => {
    const node = ref.current, previous = document.activeElement;
    node?.showModal();
    return () => { node?.close(); if (previous instanceof HTMLElement && previous.isConnected) previous.focus(); };
  }, []);
  return <dialog ref={ref} className="seo-visitor-dialog" aria-labelledby={titleId} onCancel={event => { event.preventDefault(); if (!busy) onClose(); }} onClick={event => {
    if (event.target !== event.currentTarget || busy) return;
    const rect = event.currentTarget.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) onClose();
  }}><header><h2 id={titleId}>{title}</h2><button type="button" disabled={busy} aria-label={t('关闭')} onClick={onClose}>×</button></header><div className="seo-visitor-dialog-body">{children}</div></dialog>;
}
function VisitorDetails({ siteId, toolId, group, onClose }: { siteId:string; toolId:number; group:VisitorGroup; onClose:()=>void }) {
  const { t, locale } = useI18n(), [page, setPage] = useState(1), [data, setData] = useState<VisitorDetailPage | null>(null), [loading, setLoading] = useState(true), [error, setError] = useState('');
  const country = (code: string) => { if (!code) return t('未识别国家'); try { return new Intl.DisplayNames([locale], { type:'region' }).of(code) || code; } catch { return code; } };
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setLoading(true); setError('');
      try {
        const query = new URLSearchParams({ tool:String(toolId), visitor:siteId, day:group.day, ip:group.ip, page:String(page) });
        const result = await api<{ details?:VisitorDetailPage }>('?' + query, { signal:controller.signal });
        if (!result.details) throw new Error('请登录后查看访客记录');
        if (!controller.signal.aborted) setData(result.details);
      } catch (cause) { if (!controller.signal.aborted) { setData(null); setError((cause as Error).message); } }
      finally { if (!controller.signal.aborted) setLoading(false); }
    }
    void load(); return () => controller.abort();
  }, [siteId, toolId, group.day, group.ip, page]);
  return <VisitorDialog title={t('访客访问详情')} onClose={onClose}><p className="seo-visitor-detail-meta">{data?.customerId} · {group.day} · {group.ip}</p>{error && <p className="seo-alert" role="alert">{t(error)}</p>}<div className="seo-table-wrap seo-daily-visitor-table"><table><thead><tr>{['访问IP地址','国家','访问终端','浏览器名称','访问页面模块','页面路径','停留时间(秒)','访问时间'].map(label => <th scope="col" key={label}>{t(label)}</th>)}</tr></thead><tbody>{!loading && data?.rows.map(row => <tr key={row.id}><td>{row.ip}</td><td>{country(row.country)}</td><td>{t(devices[row.device] || devices.unknown)}</td><td>{row.browser === 'Unknown' ? t('未识别浏览器') : row.browser}</td><td>{row.module || t('未识别模块')}</td><td className="seo-visitor-path">{row.path}</td><td>{row.durationSeconds === null ? t('未采集') : row.durationSeconds.toLocaleString(locale)}</td><td>{visitorTime(row.at)}</td></tr>)}{(loading || !data?.rows.length) && <tr><td colSpan={8} className="seo-visitor-empty">{t(loading ? '正在读取访客记录…' : error ? '访客记录读取失败' : '暂无访问明细')}</td></tr>}</tbody></table></div><div className="seo-visitor-pagination"><span>{t('共')} {data?.total || 0} {t('条记录')}</span><button type="button" disabled={loading || page <= 1} onClick={() => setPage(page - 1)}>{t('上一页')}</button><span>{page} / {Math.max(1, Math.ceil((data?.total || 0) / 20))}</span><button type="button" disabled={loading || page >= Math.ceil((data?.total || 0) / 20)} onClick={() => setPage(page + 1)}>{t('下一页')}</button></div><IpGeolocationAttribution /></VisitorDialog>;
}

export function SiteVisitorList({ siteId, toolId, context }: { siteId:string; toolId:number; context?:ReactNode }) {
  const { t, locale } = useI18n();
  const initial = () => ({ from:visitorDay(Date.now() - 29 * 86400000), to:visitorDay(), q:'' });
  const [draft, setDraft] = useState(initial), [filters, setFilters] = useState(initial), [page, setPage] = useState(1), [pageSize, setPageSize] = useState(20), [revision, setRevision] = useState(0);
  const [data, setData] = useState<VisitorPage | null>(null), [loading, setLoading] = useState(true), [error, setError] = useState(''), [notice, setNotice] = useState('');
  const [selected, setSelected] = useState<string[]>([]), [confirm, setConfirm] = useState<VisitorGroup[] | null>(null), [busy, setBusy] = useState(false), [detail, setDetail] = useState<VisitorGroup | null>(null);
  const country = (code: string) => { try { return new Intl.DisplayNames([locale], { type:'region' }).of(code) || code; } catch { return code; } };
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setLoading(true); setError('');
      try {
        const query = new URLSearchParams({ tool:String(toolId), visitors:siteId, ...filters, page:String(page), pageSize:String(pageSize) });
        const result = await api<{ visitors?:VisitorPage }>('?' + query, { signal:controller.signal });
        if (!result.visitors) throw new Error('请登录后查看访客记录');
        if (!controller.signal.aborted) { setData(result.visitors); if (page > Math.max(1, Math.ceil(result.visitors.total / pageSize))) setPage(Math.max(1, Math.ceil(result.visitors.total / pageSize))); }
      } catch (cause) { if (!controller.signal.aborted) { setData(null); setError((cause as Error).message); } }
      finally { if (!controller.signal.aborted) setLoading(false); }
    }
    void load(); return () => controller.abort();
  }, [siteId, toolId, filters, page, pageSize, revision]);
  const rows = loading ? [] : data?.rows || [], checked = rows.filter(row => selected.includes(keyOf(row)));
  const summary = loading || error ? undefined : data?.summary;
  const metrics = [
    { label:'独立访客（IP）', value:summary?.uniqueIps, Icon:UsersIcon, tone:'blue', hint:'当前筛选范围内，同一IP跨天只计一次。' },
    { label:'页面浏览量（PV）', value:summary?.pageviews, Icon:DocumentDuplicateIcon, tone:'teal', hint:'当前筛选访客的页面访问总次数。' },
    { label:'访客国家/地区', value:summary?.countries, Icon:GlobeAltIcon, tone:'violet', hint:'已识别的国家和地区数量。' },
    { label:'平均停留（秒）', value:summary?.averageDurationSeconds, Icon:ClockIcon, tone:'amber', hint:'按已采集停留时长的页面访问计算平均值。' },
  ];
  async function remove() {
    if (busy || !confirm?.length) return;
    setBusy(true); setError('');
    try {
      const result = await api<{ deletedVisitors:number; deletedVisits:number }>('', { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify({ tool:toolId, action:'visitors-delete', site:siteId, visitors:confirm }) });
      setConfirm(null); setSelected([]); setNotice(`${t('已删除访客记录')} ${result.deletedVisitors} · ${t('访问明细')} ${result.deletedVisits}`); setRevision(value => value + 1);
    } catch (cause) { setError((cause as Error).message); }
    finally { setBusy(false); }
  }
  return <div className="seo-visitor-page">
    <section className="seo-card seo-visitor-overview" aria-label={t('访客统计')} aria-busy={loading}>
      <header><div><h1>{t('访客统计')}</h1><p>{filters.from} — {filters.to} · UTC+8</p></div>{context}<button type="button" disabled={loading || busy} onClick={() => { setSelected([]); setRevision(value => value + 1); }}><ArrowPathIcon aria-hidden="true" />{t('刷新记录')}</button></header>
      <dl className="seo-visitor-summary">{metrics.map(({ label, value, Icon, tone, hint }) => <div key={label} className={`seo-visitor-metric ${tone}`} title={t(hint)}><dt>{t(label)}<Icon aria-hidden="true" /></dt><dd>{value === undefined || value === null ? '—' : value.toLocaleString(locale, { maximumFractionDigits:1 })}</dd></div>)}</dl>
    </section>
    <section className="seo-card seo-module-panel seo-visitor-records-panel"><div className="seo-section-title"><h2>{t('访客列表')}</h2></div><div className="seo-daily-visitors">
    <form className="seo-visitor-list-filters" onSubmit={event => { event.preventDefault(); setSelected([]); setNotice(''); setPage(1); setFilters({ ...draft }); setRevision(value => value + 1); }}>
      <label><span>{t('开始日期')}</span><input aria-label={t('访客开始日期')} type="date" required value={draft.from} max={draft.to} disabled={busy} onClick={openDatePicker} onChange={event => setDraft({ ...draft, from:event.target.value })} /></label>
      <label><span>{t('结束日期')}</span><input aria-label={t('访客结束日期')} type="date" required value={draft.to} min={draft.from} disabled={busy} onClick={openDatePicker} onChange={event => setDraft({ ...draft, to:event.target.value })} /></label>
      <label><span>{t('搜索IP地址')}</span><input aria-label={t('搜索IP地址')} type="search" maxLength={45} value={draft.q} disabled={busy} onChange={event => setDraft({ ...draft, q:event.target.value })} placeholder={t('输入IP地址或IP片段')} /></label>
      <button type="submit" disabled={busy}>{t('查询')}</button><button type="button" disabled={busy} onClick={() => { const next = initial(); setDraft(next); setFilters(next); setSelected([]); setPage(1); setNotice(''); }}>{t('重置')}</button>
    </form>
    <div className="seo-visitor-list-toolbar"><span role="status">{t('已勾选')} {checked.length} {t('条记录')} · {t('共')} {data?.total || 0} {t('条记录')}</span><button type="button" className="seo-visitor-delete" disabled={loading || busy || !checked.length} onClick={() => { setError(''); setConfirm(checked.map(row => ({ day:row.day, ip:row.ip }))); }}>{t('批量删除')}</button><button type="button" disabled={loading || busy} onClick={() => { setSelected([]); setRevision(value => value + 1); }}>{t('刷新')}</button></div>
    {error && <p className="seo-alert" role="alert">{t(error)}</p>}{notice && <p className="seo-visitor-notice" role="status">{notice}</p>}
    {data?.activityReady === false && <p className="seo-inline-note">{t('停留时长尚未初始化，请管理员执行21号增量SQL；历史未采集时长不会补造。')}</p>}
    <div className="seo-table-wrap seo-daily-visitor-table"><table><thead><tr><th scope="col"><input type="checkbox" aria-label={t('全选当前页访客')} disabled={loading || busy || !rows.length} checked={Boolean(rows.length && checked.length === rows.length)} ref={node => { if (node) node.indeterminate = checked.length > 0 && checked.length < rows.length; }} onChange={event => setSelected(event.target.checked ? rows.map(keyOf) : [])} /></th>{['客户编号','统计日期','IP地址','国家','访问终端','浏览器名称','停留时间(秒)','访问时间','访问页面数','操作'].map(label => <th scope="col" key={label}>{t(label)}</th>)}</tr></thead><tbody>{rows.map(row => <tr key={keyOf(row)}><td><input type="checkbox" aria-label={`${t('选择访客')} ${row.customerId} ${row.day}`} disabled={busy} checked={selected.includes(keyOf(row))} onChange={() => setSelected(values => values.includes(keyOf(row)) ? values.filter(value => value !== keyOf(row)) : [...values, keyOf(row)])} /></td><td><strong>{row.customerId}</strong></td><td>{new Intl.DateTimeFormat(locale, { year:'numeric', month:'long', day:'numeric', timeZone:'Asia/Shanghai' }).format(new Date(row.day + 'T00:00:00+08:00'))}</td><td>{row.ip}</td><td>{row.countries.map(country).join(' / ') || t('未识别国家')}</td><td>{row.devices.map(value => t(devices[value] || devices.unknown)).join(' / ')}</td><td>{row.browsers.map(value => value === 'Unknown' ? t('未识别浏览器') : value).join(' / ')}</td><td title={row.measuredVisits < row.visits ? t('部分访问尚未采集停留时长') : undefined}>{row.durationSeconds === null ? t('未采集') : row.durationSeconds.toLocaleString(locale)}</td><td title={`${t('首次访问')} ${visitorTime(row.firstAt)}`}>{visitorTime(row.lastAt)}</td><td>{row.pages.toLocaleString(locale)}</td><td><button type="button" disabled={busy} onClick={() => setDetail({ day:row.day, ip:row.ip })}>{t('详情')}</button></td></tr>)}{!rows.length && <tr><td colSpan={11} className="seo-visitor-empty">{t(loading ? '正在读取访客记录…' : error ? '访客记录读取失败' : '暂无访客记录')}</td></tr>}</tbody></table></div>
    <div className="seo-visitor-pagination"><select aria-label={t('每页访客数量')} value={pageSize} disabled={busy} onChange={event => { setPageSize(Number(event.target.value)); setPage(1); setSelected([]); }}>{[20,50,100].map(value => <option key={value} value={value}>{value} / {t('页')}</option>)}</select><button type="button" disabled={loading || busy || page <= 1} onClick={() => { setPage(page - 1); setSelected([]); }}>{t('上一页')}</button><span>{page} / {Math.max(1, Math.ceil((data?.total || 0) / pageSize))}</span><button type="button" disabled={loading || busy || page >= Math.ceil((data?.total || 0) / pageSize)} onClick={() => { setPage(page + 1); setSelected([]); }}>{t('下一页')}</button></div>
    {detail && <VisitorDetails key={keyOf(detail)} siteId={siteId} toolId={toolId} group={detail} onClose={() => setDetail(null)} />}
    {confirm && <VisitorDialog title={t('删除访客及访问明细')} busy={busy} onClose={() => setConfirm(null)}><p>{t('将删除所选每日访客的全部页面访问和停留明细，无法恢复。')}</p><p>{t('已勾选')} {confirm.length} {t('条记录')}</p>{error && <p className="seo-alert" role="alert">{t(error)}</p>}<div className="seo-visitor-dialog-actions"><button type="button" disabled={busy} onClick={() => setConfirm(null)}>{t('取消')}</button><button type="button" className="seo-visitor-delete" disabled={busy} onClick={() => void remove()}>{t(busy ? '正在删除…' : '确认删除')}</button></div></VisitorDialog>}
    <IpGeolocationAttribution />
    </div></section>
  </div>;
}
