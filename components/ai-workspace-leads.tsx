'use client';
/* eslint-disable @next/next/no-img-element -- Lead avatars and platform artwork use direct image URLs. */
import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { AdjustmentsHorizontalIcon, ArrowRightIcon, CheckCircleIcon, ChevronDownIcon, ChevronLeftIcon, ChevronRightIcon, ClockIcon, EnvelopeIcon, MagnifyingGlassIcon, PhoneIcon, SparklesIcon, Square3Stack3DIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { useI18n } from './language-provider';
import { LeadTagList, LeadTagsEditor } from './ai-lead-tags';
import { WorkspaceDialog } from './ai-workspace-ui';
import { acquisitionFields, acquisitionPlatforms, acquisitionExecutionSummary, summarizeAcquisitionPrompt, type AcquisitionField } from '../lib/ai-leads-design';
import { defaultLeadFilters, filterManagedLeads, leadFieldCoverage, leadFieldState, leadTaskKey, leadTimestamp, managedLeadCounts, type LeadFilters } from '../lib/ai-lead-management';
import type { LocalizedText, ProspectStatus, WorkspaceProspect } from '../lib/ai-workspace-design';

const leadTableColumns = {
  account: { width:230, min:190, max:480, zh:'账号信息', en:'Account information' },
  location: { width:130, min:110, max:320, zh:'国家/地区', en:'Country / region' },
  source: { width:230, min:180, max:520, zh:'来源与挖掘任务', en:'Source and discovery task' },
  bio: { width:220, min:150, max:720, zh:'主页介绍', en:'Profile bio' },
  contacts: { width:220, min:180, max:520, zh:'联系方式', en:'Contact information' },
  tags: { width:160, min:120, max:480, zh:'客户标签', en:'Customer tags' },
  notes: { width:300, min:200, max:880, zh:'AI备注 / 跟进备注', en:'AI note / Follow-up note' },
  time: { width:190, min:175, max:420, zh:'挖掘 / 创建时间', en:'Mined / created at' },
  status: { width:145, min:145, max:280, zh:'线索状态', en:'Lead status' },
  actions: { width:220, min:200, max:400, zh:'操作', en:'Actions' },
} as const;
type LeadColumnKey = keyof typeof leadTableColumns;
type LeadColumnWidths = Partial<Record<LeadColumnKey, number>>;
type ColumnDrag = { key:LeadColumnKey; pointerId:number; startX:number; startWidth:number; widths:LeadColumnWidths; previous:LeadColumnWidths; element:HTMLSpanElement };

export type WorkspaceLeadsProps = { records: WorkspaceProspect[]; onUpdate: (record: WorkspaceProspect) => void; onConvert?: (record: WorkspaceProspect) => void; onOpenTask?: (id: number) => void };
export function WorkspaceLeadsPanel({ records, onUpdate, onConvert, onOpenTask }: WorkspaceLeadsProps) {
  const { locale } = useI18n(), id = useId(), tx = (zh: string, en: string) => locale === 'en' ? en : zh;
  const [filters, setFilters] = useState<LeadFilters>({ ...defaultLeadFilters });
  const [visibleFields, setVisibleFields] = useState<AcquisitionField[]>(acquisitionFields.map(field => field.id));
  const [selectedIds, setSelectedIds] = useState<string[]>([]), [page, setPage] = useState(1), [pageSize, setPageSize] = useState(10);
  const [detailId, setDetailId] = useState<string | null>(null), [detailTab, setDetailTab] = useState('fields'), [note, setNote] = useState(''), [tagDraft, setTagDraft] = useState<LocalizedText[]>([]), [notice, setNotice] = useState('');
  const [columnWidths, setColumnWidths] = useState<LeadColumnWidths>({}), [resizingColumn, setResizingColumn] = useState<LeadColumnKey | null>(null);
  const columnDrag = useRef<ColumnDrag | null>(null);
  const [fieldsOpen, setFieldsOpen] = useState(false), [fieldsPosition, setFieldsPosition] = useState<CSSProperties>({});
  const fieldsTrigger = useRef<HTMLButtonElement | null>(null), fieldsPopup = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!fieldsOpen) return;
    const close = (focus=false) => { setFieldsOpen(false); if (focus && fieldsTrigger.current?.isConnected) fieldsTrigger.current.focus(); };
    const outside = (event:Event) => {
      const target = event.target;
      if (target instanceof Node && !fieldsPopup.current?.contains(target) && !fieldsTrigger.current?.contains(target)) close();
    };
    const key = (event:globalThis.KeyboardEvent) => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(true); } };
    const reposition = (event:Event) => { if (event.type === 'scroll' && event.target instanceof Node && fieldsPopup.current?.contains(event.target)) return; close(); };
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('focusin', outside);
    document.addEventListener('keydown', key, true);
    window.addEventListener('resize', reposition);
    window.addEventListener('scroll', reposition, true);
    fieldsPopup.current?.querySelector<HTMLInputElement>('input:not(:disabled)')?.focus();
    return () => {
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('focusin', outside);
      document.removeEventListener('keydown', key, true);
      window.removeEventListener('resize', reposition);
      window.removeEventListener('scroll', reposition, true);
    };
  }, [fieldsOpen]);
  function toggleFields(event:MouseEvent<HTMLButtonElement>) {
    if (fieldsOpen) { setFieldsOpen(false); return; }
    fieldsTrigger.current = event.currentTarget;
    const rect = event.currentTarget.getBoundingClientRect(), width = Math.min(248, Math.max(0, window.innerWidth - 24)), height = Math.min(310, Math.max(0, window.innerHeight - 24));
    const left = Math.max(12, Math.min(rect.left, window.innerWidth - width - 12));
    const top = rect.bottom + height + 8 < window.innerHeight ? rect.bottom + 6 : Math.max(12, rect.top - height - 6);
    setFieldsPosition({ top, left, width, maxHeight:height }); setFieldsOpen(true);
  }
  const counts = managedLeadCounts(records), filtered = filterManagedLeads(records, filters, locale);
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize)), currentPage = Math.min(page, totalPages);
  const pageRows = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const selected = pageRows.filter(record => selectedIds.includes(record.id)), detail = records.find(record => record.id === detailId);
  const hasEditableSelection = selected.some(record => record.status !== 'converted');
  const statuses: [ProspectStatus, string][] = [['new', tx('待筛选', 'To review')], ['qualified', tx('有效线索', 'Qualified')], ['followup', tx('待跟进', 'Follow-up')], ['converted', tx('已转客户', 'Converted')]];
  const taskOptions = [...new Map(records.map(record => [leadTaskKey(record), record.discovery?.taskId === undefined ? tx('演示样例任务', 'Sample discovery task') : `#${record.discovery.taskId} ${record.discovery.taskTitle}`])).entries()];
  const shown = (field: AcquisitionField) => visibleFields.includes(field);
  const columns = (Object.keys(leadTableColumns) as LeadColumnKey[]).filter(key => key !== 'bio' || shown('bio')).filter(key => key !== 'contacts' || shown('phone') || shown('email'));
  const widthOf = (key:LeadColumnKey) => columnWidths[key] ?? leadTableColumns[key].width;
  const tableWidth = 44 + columns.reduce((total, key) => total + widthOf(key), 0);
  const customWidths = Object.keys(columnWidths).length > 0;
  function measuredWidths(element:HTMLSpanElement) {
    const widths:LeadColumnWidths = { ...columnWidths };
    element.closest('table')?.querySelectorAll<HTMLTableCellElement>('thead th[data-column-key]').forEach(cell => {
      const key = cell.dataset.columnKey as LeadColumnKey, width = cell.getBoundingClientRect().width;
      if (key in leadTableColumns && Number.isFinite(width) && width > 0) widths[key] = Math.round(width);
    });
    return widths;
  }
  function fitWidth(key:LeadColumnKey, value:number) { const column = leadTableColumns[key]; return Math.round(Math.max(column.min, Math.min(column.max, value))); }
  function startColumnResize(event:PointerEvent<HTMLSpanElement>, key:LeadColumnKey) {
    if (event.button !== 0 || event.isPrimary === false || columnDrag.current) return;
    event.preventDefault(); event.currentTarget.focus();
    const widths = measuredWidths(event.currentTarget);
    columnDrag.current = { key, pointerId:event.pointerId, startX:event.clientX, startWidth:widths[key] ?? widthOf(key), widths, previous:{ ...columnWidths }, element:event.currentTarget };
    setColumnWidths(widths); setResizingColumn(key); event.currentTarget.setPointerCapture(event.pointerId);
  }
  function moveColumnResize(event:PointerEvent<HTMLSpanElement>) {
    const drag = columnDrag.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    setColumnWidths({ ...drag.widths, [drag.key]:fitWidth(drag.key, drag.startWidth + event.clientX - drag.startX) });
  }
  function stopColumnResize(canceled:boolean) {
    const drag = columnDrag.current; if (!drag) return;
    columnDrag.current = null; setResizingColumn(null);
    if (canceled) setColumnWidths(drag.previous);
    if (drag.element.hasPointerCapture(drag.pointerId)) drag.element.releasePointerCapture(drag.pointerId);
  }
  function finishColumnResize(event:PointerEvent<HTMLSpanElement>, canceled=false) {
    if (columnDrag.current?.pointerId !== event.pointerId) return;
    if (!canceled) moveColumnResize(event);
    stopColumnResize(canceled);
  }
  function columnResizeKey(event:KeyboardEvent<HTMLSpanElement>, key:LeadColumnKey) {
    if (event.key === 'Escape' && columnDrag.current) { event.preventDefault(); event.stopPropagation(); stopColumnResize(true); return; }
    if (columnDrag.current || !['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return;
    event.preventDefault();
    const widths = measuredWidths(event.currentTarget), current = widths[key] ?? widthOf(key), step = event.shiftKey ? 48 : 16;
    const next = event.key === 'Home' ? leadTableColumns[key].min : event.key === 'End' ? leadTableColumns[key].max : current + (event.key === 'ArrowRight' ? step : -step);
    setColumnWidths({ ...widths, [key]:fitWidth(key, next) });
  }
  function tableHeading(key:LeadColumnKey) {
    const column = leadTableColumns[key];
    const subtitle = key === 'account' ? [tx('名称','Name'), shown('accountId') && tx('账号ID','Account ID')].filter(Boolean).join(' · ') : key === 'source' ? tx('AI策略匹配','AI strategy fit') : key === 'contacts' ? [shown('phone') && tx('手机号','Phone'), shown('email') && tx('邮箱','Email')].filter(Boolean).join(' · ') : key === 'time' ? tx('北京时间 UTC+8','UTC+8') : '';
    return <th key={key} scope="col" data-column-key={key} className={key === 'account' ? 'lm-account-column' : key === 'actions' ? 'lm-actions-column' : undefined}>{key === 'actions' ? <span className="lm-actions-heading"><span className="lm-heading-label">{tx(column.zh,column.en)}</span><button ref={fieldsTrigger} type="button" className="lm-fields-trigger" aria-label={tx('字段展示','Display fields')} aria-haspopup="dialog" aria-expanded={fieldsOpen} aria-controls={id + '-fields'} onClick={toggleFields}>{tx('字段展示','Fields')}<ChevronDownIcon aria-hidden="true" /></button></span> : <span className="lm-heading-label">{tx(column.zh,column.en)}</span>}{subtitle && <small>{subtitle}</small>}<span className="lm-column-resizer" role="separator" tabIndex={0} aria-orientation="vertical" aria-label={tx(`调整${column.zh}列宽`,`Resize ${column.en} column`)} aria-controls={id + '-table'} aria-valuemin={column.min} aria-valuemax={column.max} aria-valuenow={widthOf(key)} aria-valuetext={tx(`${widthOf(key)}像素`,`${widthOf(key)} pixels`)} title={tx('拖动调整列宽；左右方向键微调，双击恢复该列默认宽度。','Drag to resize; use arrow keys to adjust, or double-click to reset this column.')} onPointerDown={event => startColumnResize(event,key)} onPointerMove={moveColumnResize} onPointerUp={event => finishColumnResize(event)} onPointerCancel={event => finishColumnResize(event,true)} onLostPointerCapture={event => finishColumnResize(event,true)} onKeyDown={event => columnResizeKey(event,key)} onDoubleClick={event => { if (!columnDrag.current) setColumnWidths({ ...measuredWidths(event.currentTarget), [key]:column.width }); }} /></th>;
  }
  function filter(patch: Partial<LeadFilters>) { setFilters(current => ({ ...current, ...patch })); setPage(1); setSelectedIds([]); }
  function resetFilters() { setFilters({ ...defaultLeadFilters }); setPage(1); setSelectedIds([]); }
  function fieldText(record: WorkspaceProspect, field: AcquisitionField) { const data = leadFieldState(record, field, locale); return data.value || (data.requested ? tx('未获取', 'Not available') : tx('未勾选', 'Not selected')); }
  function accountName(record: WorkspaceProspect) { return leadFieldState(record, 'name', locale).value || tx('未勾选账号名称', 'Account name not selected'); }
  function time(record: WorkspaceProspect, full = false, field: 'mined' | 'created' = 'mined') { const value = leadTimestamp(record, field); return value ? new Date(value).toLocaleString(locale, { timeZone: 'Asia/Shanghai', ...(full ? { year: 'numeric' as const } : {}), month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }) : tx('未记录', 'Not recorded'); }
  function open(record: WorkspaceProspect) { setDetailId(record.id); setDetailTab('fields'); setNote(record.note); setTagDraft((record.tags || []).map(tag => ({ ...tag }))); }
  function country(record: WorkspaceProspect) { return (locale === 'en' ? record.country?.en : record.country?.zh) || tx('待识别', 'Not identified'); }
  function editedDetail(record: WorkspaceProspect) { return { ...record, note: note.trim(), tags: tagDraft.map(tag => ({ ...tag })) }; }
  function convert(record: WorkspaceProspect) { if (!onConvert || record.status === 'converted') return; onConvert(record); setNotice(tx('已转入客户管理，本次操作仅在当前页面保留。', 'Moved to Customer management for this page session.')); }
  function batch(status: ProspectStatus) { const eligible = selected.filter(record => record.status !== 'converted'); eligible.forEach(record => onUpdate({ ...record, status })); setSelectedIds([]); setNotice(tx(`已更新 ${eligible.length} 条线索状态。`, `Updated ${eligible.length} lead statuses.`)); }
  function avatar(record: WorkspaceProspect) { const data = leadFieldState(record, 'avatar', locale); return <span className="lm-avatar">{data.value ? <img src={data.value} alt={tx('线索头像', 'Lead avatar')} width={38} height={38} /> : <span aria-label={data.requested ? tx('头像未获取，显示名称缩写', 'Avatar unavailable; showing initials') : tx('未勾选头像', 'Avatar not selected')}>{record.name.slice(0, 1).toUpperCase()}</span>}</span>; }
  function platform(record: WorkspaceProspect) { const item = acquisitionPlatforms.find(value => value.en === record.platform || value.zh === record.platform); return <span className="lm-platform">{item && <img src={item.logo} alt="" width={17} height={17} />}{record.platform}</span>; }
  function taskButton(record: WorkspaceProspect) { return record.discovery?.taskId !== undefined ? <button type="button" className="lm-task-link" disabled={!onOpenTask} onClick={() => { setDetailId(null); onOpenTask?.(record.discovery!.taskId!); }}>#{record.discovery.taskId} {summarizeAcquisitionPrompt(record.discovery.taskTitle, 24)}<ArrowRightIcon aria-hidden="true" /></button> : <span className="lm-muted">{tx('演示样例任务', 'Sample discovery task')}</span>; }
  const metrics = [
    { key: 'all' as const, tone: 'blue', title: tx('线索总数', 'All leads'), value: counts.total, hint: tx(`覆盖 ${counts.platforms} 个来源平台`, `Across ${counts.platforms} source platforms`), icon: <Square3Stack3DIcon /> },
    { key: 'priority' as const, tone: 'green', title: tx('高意向线索', 'Priority leads'), value: counts.priority, hint: tx('评分 ≥85 或已标记有效', 'Score ≥85 or marked qualified'), icon: <SparklesIcon /> },
    { key: 'followup' as const, tone: 'amber', title: tx('待跟进线索', 'Follow-up leads'), value: counts.followup, hint: tx('已加入后续沟通队列', 'Ready for the next conversation'), icon: <ClockIcon /> },
    { key: 'contactable' as const, tone: 'violet', title: tx('可联系线索', 'Contactable leads'), value: counts.contactable, hint: tx('已具备手机号或邮箱', 'Phone or email available'), icon: <EnvelopeIcon /> },
  ];
  return <div className="lm-workspace">
    <section className="lm-metrics-panel" aria-labelledby={id + '-metrics'}><header className="lm-metrics-heading"><Square3Stack3DIcon aria-hidden="true" /><h2 id={id + '-metrics'}>{tx('线索统计', 'Lead overview')}</h2></header><div className="lm-metrics" role="group" aria-label={tx('线索统计与快捷筛选', 'Lead metrics and quick filters')}>{metrics.map(metric => <button type="button" className="lm-metric" data-tone={metric.tone} key={metric.key} aria-pressed={filters.segment === metric.key} onClick={() => filter({ segment: metric.key, status: 'all' })}><span className="lm-metric-top"><span>{metric.title}</span><i aria-hidden="true">{metric.icon}</i></span><strong>{metric.value}</strong><small>{metric.hint}</small></button>)}</div></section>
    <section className="lm-panel" aria-labelledby={id + '-pool'}><header className="lm-pool-heading"><div className="lm-panel-title"><span className="lm-panel-icon"><AdjustmentsHorizontalIcon aria-hidden="true" /></span><div><h2 id={id + '-pool'}>{tx('AI线索池', 'AI lead pool')}</h2></div></div></header>
      <div className="lm-filter-conditions" role="group" aria-labelledby={id + '-filters'}>
        <div className="lm-filter-row lm-filter-primary">
          <h3 id={id + '-filters'}>{tx('筛选条件', 'Filters')}</h3>
          <label className="lm-search"><MagnifyingGlassIcon aria-hidden="true" /><input aria-label={tx('搜索线索', 'Search leads')} value={filters.search} maxLength={200} onChange={event => filter({ search: event.target.value })} placeholder={tx('搜索账号、标签、国家、备注或联系方式', 'Search accounts, tags, countries, notes or contacts')} /></label>
          <select aria-label={tx('筛选来源平台', 'Filter source platform')} value={filters.platform} onChange={event => filter({ platform: event.target.value })}><option value="all">{tx('全部来源平台', 'All source platforms')}</option>{[...new Set(records.map(record => record.platform))].map(value => <option value={value} key={value}>{value}</option>)}</select>
          <select aria-label={tx('筛选来源任务', 'Filter source task')} value={filters.task} onChange={event => filter({ task: event.target.value })}><option value="all">{tx('全部挖掘任务', 'All discovery tasks')}</option>{taskOptions.map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select>
        </div>
        <div className="lm-filter-row lm-filter-secondary">
          <select aria-label={tx('筛选客户标签', 'Filter customer tags')} value={filters.tag} onChange={event => filter({ tag: event.target.value })}><option value="all">{tx('全部客户标签', 'All customer tags')}</option>{[...new Map(records.flatMap(record => record.tags || []).map(tag => [tag.zh, tag])).values()].map(tag => <option key={tag.zh} value={tag.zh}>{locale === 'en' ? tag.en : tag.zh}</option>)}</select>
          <select aria-label={tx('筛选线索状态', 'Filter lead status')} value={filters.status} onChange={event => filter({ status: event.target.value as LeadFilters['status'] })}>{[['all', tx('全部线索', 'All leads')], ...statuses].map(([value, label]) => <option key={value} value={value}>{label} ({value === 'all' ? records.length : records.filter(record => record.status === value).length})</option>)}</select>
          <select aria-label={tx('线索排序', 'Sort leads')} value={filters.sort} onChange={event => filter({ sort: event.target.value })}><option value="recent">{tx('挖掘时间优先', 'Most recently mined')}</option><option value="created">{tx('创建时间优先', 'Most recently created')}</option><option value="score">{tx('匹配评分优先', 'Highest match first')}</option><option value="name">{tx('账号名称排序', 'Account name')}</option></select>
          <button type="button" className="lm-text-button" onClick={resetFilters}>{tx('清除筛选', 'Clear filters')}</button>
        </div>
      </div>
      <div className="lm-result-bar"><div className="lm-results-summary">
        <span className="lm-selected-count" role="status">{tx(`已勾选 ${selected.length} 条线索`, `${selected.length} leads selected`)}</span>{filters.segment !== 'all' && <b>{metrics.find(metric => metric.key === filters.segment)?.title}</b>}
      </div><div className="lm-batch-actions" role="group" aria-label={tx('批量操作', 'Bulk actions')}><button type="button" disabled={!hasEditableSelection} onClick={() => batch('qualified')}>{tx('标为有效线索', 'Mark qualified')}</button><button type="button" disabled={!hasEditableSelection} onClick={() => batch('followup')}>{tx('加入待跟进', 'Mark for follow-up')}</button><button type="button" disabled={!onConvert || !hasEditableSelection} onClick={() => { selected.filter(record => record.status !== 'converted').forEach(convert); setSelectedIds([]); }}>{tx('转为客户', 'Convert to customers')}</button><button type="button" disabled={!selected.length} onClick={() => setSelectedIds([])}>{tx('取消选择', 'Clear selection')}</button></div><div className="lm-table-tools"><small>{tx('拖动表头边界调整列宽','Drag header edges to resize columns')}</small><button type="button" className="lm-text-button" disabled={!customWidths} onClick={() => { stopColumnResize(true); setColumnWidths({}); }}>{tx('恢复列宽','Reset widths')}</button></div></div>
      {notice && <p className="lm-notice" role="status"><CheckCircleIcon aria-hidden="true" />{notice}</p>}
        <div className="lm-table-scroll" data-resizing={resizingColumn || undefined} tabIndex={0} aria-label={tx('线索表格，可横向滚动查看全部字段', 'Lead table; scroll horizontally to view all fields')}>
          <table id={id + '-table'} className="lm-table" aria-label={tx('线索列表', 'Lead list')} style={{ minWidth:tableWidth, ...(customWidths ? { width:tableWidth } : {}) }}>
            <colgroup><col style={{ width:44 }} />{columns.map(key => <col key={key} data-column-key={key} style={{ width:widthOf(key) }} />)}</colgroup>
            <thead><tr><th scope="col" className="lm-selection"><input type="checkbox" aria-label={tx('选择当前页全部线索', 'Select all leads on this page')} disabled={!pageRows.length} checked={pageRows.length > 0 && selected.length === pageRows.length} ref={input => { if (input) input.indeterminate = selected.length > 0 && selected.length < pageRows.length; }} onChange={event => setSelectedIds(event.target.checked ? pageRows.map(record => record.id) : [])} /></th>{columns.map(tableHeading)}</tr></thead>
            <tbody>{pageRows.map(record => {
              const coverage = leadFieldCoverage(record), aiNote = (locale === 'en' ? record.aiNote?.en : record.aiNote?.zh) || tx('尚未生成AI备注。', 'No AI note yet.');
              return <tr key={record.id} data-lead-id={record.id} data-selected={selectedIds.includes(record.id)}>
                <td className="lm-selection"><input type="checkbox" aria-label={tx(`选择线索 ${record.name}`, `Select lead ${record.name}`)} checked={selectedIds.includes(record.id)} onChange={() => setSelectedIds(current => current.includes(record.id) ? current.filter(value => value !== record.id) : [...current, record.id])} /></td>
                <th scope="row" className="lm-account-column"><div className="lm-account">{shown('avatar') && avatar(record)}<div><button type="button" className="lm-record-name" onClick={() => open(record)}>{accountName(record)}</button>{shown('accountId') && <small data-lead-field="accountId">ID: {fieldText(record, 'accountId')}</small>}<span>{locale === 'en' ? record.industry.en : record.industry.zh}</span></div></div></th>
                <td><div className="lm-location"><strong>{country(record)}</strong><span>{locale === 'en' ? record.region.en : record.region.zh}</span></div></td>
                <td><div className="lm-source-cell">{platform(record)}{taskButton(record)}<div className="lm-fit-line"><span className="lm-match" title={tx('演示匹配评分，请结合来源资料核验。','Illustrative match score; verify the source details.')} data-tone={record.score >= 85 ? 'high' : 'normal'}><SparklesIcon aria-hidden="true" />AI {record.score > 0 ? `${record.score}%` : tx('待分析', 'Not analyzed')}</span></div><small>{tx(`字段 ${coverage.available}/${coverage.requested} 已获取`, `${coverage.available}/${coverage.requested} fields available`)}</small></div></td>
                {shown('bio') && <td data-lead-field="bio"><p className="lm-cell-preview" title={fieldText(record, 'bio')}>{fieldText(record, 'bio')}</p></td>}
                {(shown('phone') || shown('email')) && <td><div className="lm-contact-cell">{shown('phone') && <span data-lead-field="phone"><PhoneIcon aria-hidden="true" />{fieldText(record, 'phone')}</span>}{shown('email') && <span data-lead-field="email"><EnvelopeIcon aria-hidden="true" />{fieldText(record, 'email')}</span>}</div></td>}
                <td><LeadTagList tags={record.tags || []} max={3} /></td>
                <td><div className="lm-remark-cell"><strong>{tx('AI备注', 'AI note')}</strong><p className="lm-cell-preview" title={aiNote}>{aiNote}</p><strong>{tx('跟进备注', 'Follow-up note')}</strong><p className="lm-cell-preview lm-followup-preview" title={record.note}>{record.note || tx('待填写', 'Not added')}</p></div></td>
                <td><div className="lm-time-cell"><span>{tx('挖掘时间', 'Mined at')}<time dateTime={leadTimestamp(record, 'mined') || undefined}>{time(record, true)}</time></span><span>{tx('创建时间', 'Created at')}<time dateTime={leadTimestamp(record, 'created') || undefined}>{time(record, true, 'created')}</time></span></div></td>
                <td><select className="lm-row-status" aria-label={record.name + tx('的线索状态', ' lead status')} data-status={record.status} value={record.status} disabled={record.status === 'converted'} onChange={event => event.target.value === 'converted' ? convert(record) : onUpdate({ ...record, status: event.target.value as ProspectStatus })}>{statuses.map(([value, label]) => <option key={value} value={value} disabled={value === 'converted' && record.status !== 'converted'}>{label}</option>)}</select></td>
                <td className="lm-actions-column"><div className="lm-row-actions"><button type="button" className="lm-button" onClick={() => open(record)}>{tx('查看详情', 'View details')}</button>{record.status !== 'converted' && <button type="button" className="lm-button lm-button-primary" disabled={!onConvert} onClick={() => convert(record)}>{tx('转为客户', 'Convert')}</button>}</div></td>
              </tr>;
            })}</tbody>
          </table>
        </div>
      {!pageRows.length && <div className="lm-empty"><MagnifyingGlassIcon /><h3>{tx('没有匹配的线索', 'No matching leads')}</h3><p>{tx('调整来源、任务或状态筛选，查看其他线索。', 'Try another platform, task or status filter.')}</p><button type="button" className="lm-button" onClick={resetFilters}>{tx('重置筛选', 'Reset filters')}</button></div>}
      <footer className="lm-pagination"><span>{tx(`共 ${filtered.length} 条`, `${filtered.length} leads`)} · {currentPage}/{totalPages}</span><div><select aria-label={tx('每页线索数量', 'Leads per page')} value={pageSize} onChange={event => { setPageSize(Number(event.target.value)); setPage(1); setSelectedIds([]); }}>{[10, 20, 50].map(value => <option key={value} value={value}>{value} {tx('条/页', 'per page')}</option>)}</select><button type="button" aria-label={tx('上一页线索', 'Previous lead page')} disabled={currentPage === 1} onClick={() => { setPage(currentPage - 1); setSelectedIds([]); }}><ChevronLeftIcon /></button><button type="button" aria-label={tx('下一页线索', 'Next lead page')} disabled={currentPage === totalPages} onClick={() => { setPage(currentPage + 1); setSelectedIds([]); }}><ChevronRightIcon /></button></div></footer>
    </section>
    {fieldsOpen && createPortal(<div ref={fieldsPopup} id={id + '-fields'} className="lm-field-settings" data-fields-popover="true" role="dialog" aria-modal="false" aria-labelledby={id + '-fields-title'} style={fieldsPosition}>
      <header><strong id={id + '-fields-title'}>{tx('字段展示','Display fields')}</strong><button type="button" aria-label={tx('关闭字段展示','Close display fields')} onClick={() => { setFieldsOpen(false); fieldsTrigger.current?.focus(); }}><XMarkIcon aria-hidden="true" /></button></header>
      <div>{acquisitionFields.map(field => <label key={field.id}><input type="checkbox" checked={shown(field.id)} disabled={field.id === 'name'} onChange={() => setVisibleFields(current => current.includes(field.id) ? current.filter(value => value !== field.id) : [...current, field.id])} />{locale === 'en' ? field.en : field.zh}{field.id === 'name' && <small>{tx('固定', 'Required')}</small>}</label>)}</div>
    </div>, document.body)}
    {detail && <WorkspaceDialog title={tx('AI线索详情', 'AI lead details')} onClose={() => setDetailId(null)}><div className="lm-detail-heading">{avatar(detail)}<div><h3>{accountName(detail)}</h3>{platform(detail)}<span className="lm-demo-badge">{tx('示例资料', 'Sample profile')}</span></div></div><div className="lm-detail-tabs" role="group" aria-label={tx('线索详情分类', 'Lead detail sections')}>{[['fields', tx('挖掘信息', 'Discovery data')], ['strategy', tx('匹配与策略', 'Fit and strategy')], ['activity', tx('跟进记录', 'Follow-up')]].map(([value, label]) => <button type="button" key={value} aria-pressed={detailTab === value} onClick={() => setDetailTab(value)}>{label}</button>)}</div>
      {detailTab === 'fields' ? <><dl className="lm-detail-grid">{acquisitionFields.map(field => <div key={field.id} data-field={field.id}><dt>{locale === 'en' ? field.en : field.zh}</dt><dd data-field-state={leadFieldState(detail, field.id, locale).state}>{field.id === 'avatar' ? <>{avatar(detail)}<small>{leadFieldState(detail, 'avatar', locale).value ? tx('已获取', 'Available') : fieldText(detail, 'avatar')}</small></> : fieldText(detail, field.id)}</dd></div>)}<div><dt>{tx('行业与地区', 'Industry and region')}</dt><dd>{locale === 'en' ? detail.industry.en + ' · ' + detail.region.en : detail.industry.zh + ' · ' + detail.region.zh}</dd></div><div><dt>{tx('来源任务', 'Source task')}</dt><dd>{taskButton(detail)}</dd></div><div data-lead-meta="country"><dt>{tx('国家', 'Country')}</dt><dd>{country(detail)}</dd></div><div data-lead-meta="mined"><dt>{tx('挖掘时间（北京时间）', 'Mined at (UTC+8)')}</dt><dd>{time(detail, true)}</dd></div><div data-lead-meta="created"><dt>{tx('创建时间（北京时间）', 'Created at (UTC+8)')}</dt><dd>{time(detail, true, 'created')}</dd></div></dl></> : detailTab === 'strategy' ? <div className="lm-strategy-detail"><span className="lm-demo-badge">{tx('AI匹配分析 · 演示', 'AI fit analysis · Demo')}</span><h4>{detail.score > 0 ? `${detail.score}%` : tx('待分析', 'Not analyzed')}</h4><p>{locale === 'en' ? detail.interest.en : detail.interest.zh}</p><dl><div><dt>{tx('原始挖掘提示词', 'Original discovery prompt')}</dt><dd className="lm-prompt-detail">{detail.discovery?.prompt || tx('未记录', 'Not recorded')}</dd></div><div><dt>{tx('关注产品与筛选条件', 'Products and discovery filters')}</dt><dd>{detail.discovery?.focusProducts?.map(value => locale === 'en' ? value.en : value.zh).join(' / ') || tx('未设置', 'Not specified')}</dd></div><div><dt>{tx('执行策略', 'Execution strategy')}</dt><dd>{detail.discovery ? acquisitionExecutionSummary(detail.discovery.execution, locale) : tx('未记录', 'Not recorded')}</dd></div><div><dt>{tx('勾选的挖掘字段', 'Requested discovery fields')}</dt><dd>{acquisitionFields.filter(field => leadFieldState(detail, field.id).requested).map(field => locale === 'en' ? field.en : field.zh).join(' / ')}</dd></div></dl><small>{tx('评分和意向摘要用于展示分析形式，正式判断需结合来源资料。', 'Scores and intent summaries illustrate the analysis format. Verify the source before making a decision.')}</small></div> : <div className="lm-followup"><ClockIcon /><div><strong>{tx('线索已归集', 'Lead collected')}</strong><p>{time(detail)} · {detail.platform}</p><p>{detail.note || tx('尚未填写跟进备注。', 'No follow-up note yet.')}</p></div></div>}
      <section className="lm-ai-note"><h4>{tx('AI备注', 'AI note')}</h4><p>{(locale === 'en' ? detail.aiNote?.en : detail.aiNote?.zh) || tx('尚未生成AI备注。', 'No AI note yet.')}</p></section>
      <form className="lm-note-form" onSubmit={event => { event.preventDefault(); onUpdate(editedDetail(detail)); setNotice(tx('备注与标签已保存在本次页面中。', 'Note and tags saved for this page session.')); setDetailId(null); }}><LeadTagsEditor tags={tagDraft} onChange={setTagDraft} /><label htmlFor={id + '-note'}>{tx('跟进备注', 'Follow-up note')}</label><textarea id={id + '-note'} maxLength={1000} value={note} onChange={event => setNote(event.target.value)} placeholder={tx('记录需求、合作方向或下一步跟进安排', 'Record requirements, partnership interests or next steps')} /><div>{detail.status !== 'converted' && <button type="button" className="lm-button" disabled={!onConvert} onClick={() => { const updated = editedDetail(detail); onUpdate(updated); convert(updated); setDetailId(null); }}>{tx('转为客户', 'Convert to customer')}</button>}<button type="submit" className="lm-button lm-button-primary">{tx('保存备注与标签', 'Save note and tags')}</button></div></form>
    </WorkspaceDialog>}
  </div>;
}
