'use client';
/* eslint-disable @next/next/no-img-element -- Official platform raster icons are served locally. */
import { useEffect, useId, useRef, useState, type CSSProperties, type FocusEvent, type FormEvent, type KeyboardEvent, type MouseEvent } from 'react';
import { AdjustmentsHorizontalIcon, ArrowRightIcon, CheckIcon, CircleStackIcon, ClockIcon, MagnifyingGlassIcon, PlusIcon, SparklesIcon, TrashIcon, UserGroupIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { useI18n } from './language-provider';
import { acquisitionDraftError, acquisitionDraftIssues, acquisitionStepAtPosition, acquisitionFields, acquisitionPlatforms, acquisitionQuantities, acquisitionPromptMaxLength, defaultAcquisitionExecution, acquisitionExecutionSummary, summarizeAcquisitionPrompt, type AcquisitionDraft, type AcquisitionExecution, type AcquisitionField, type AcquisitionIssueKey, type AcquisitionPlatform } from '../lib/ai-leads-design';
import { convertProspect, sampleCustomers, sampleProspects, workspaceAgents, type WorkspaceProspect, type WorkspaceView } from '../lib/ai-workspace-design';
import { WorkspaceAgentAvatar, WorkspaceIcon } from './ai-workspace-ui';
import { WorkspaceDataPanel } from './ai-workspace-data';
import { WorkspaceMarketingPanel, WorkspaceSocialPanel, WorkspaceWebsitePanel } from './ai-workspace-studio';
import { AcquisitionFlow } from './ai-acquisition-flow';
import { acquisitionFocusProducts, type AcquisitionFocusProduct } from '../lib/ai-leads-design';

type PreviewRecord = { id: number; draft: AcquisitionDraft; time: string };
type DeletedFocus = { product: AcquisitionFocusProduct; index: number; selectedIndex: number };
type SidebarSection = 'agents' | 'data';
function isDataView(view: WorkspaceView) { return view === 'leads' || view === 'customers' || view === 'history'; }
export function AiLeadsWorkspace({ initialView = 'collect' }: { initialView?: WorkspaceView } = {}) {
  const { locale } = useI18n(), id = useId();
  const tx = (zh: string, en: string) => locale === 'en' ? en : zh;
  const [view, setView] = useState<WorkspaceView>(initialView), [region, setRegion] = useState('all');
  const sidebarSection: SidebarSection = isDataView(view) ? 'data' : 'agents';
  const [sidebarViews, setSidebarViews] = useState<Record<SidebarSection, WorkspaceView>>({
    agents: isDataView(initialView) ? 'collect' : initialView,
    data: isDataView(initialView) ? initialView : 'leads',
  });
  const [keyword, setKeyword] = useState(''), [quantity, setQuantity] = useState(20);
  const [platforms, setPlatforms] = useState<AcquisitionPlatform[]>(['douyin', 'facebook', 'alibaba']);
  const [fields, setFields] = useState<AcquisitionField[]>(['avatar', 'name']);
  const [execution, setExecution] = useState<AcquisitionExecution>({ ...defaultAcquisitionExecution });
  const [focusProducts, setFocusProducts] = useState<AcquisitionFocusProduct[]>(acquisitionFocusProducts);
  const [selectedFocusIds, setSelectedFocusIds] = useState<string[]>([]);
  const [addingFocus, setAddingFocus] = useState(false), [newFocusName, setNewFocusName] = useState(''), [focusError, setFocusError] = useState('');
  const [managingFocus, setManagingFocus] = useState(false), [deletedFocus, setDeletedFocus] = useState<DeletedFocus | null>(null);
  const focusInput = useRef<HTMLInputElement>(null), focusDialog = useRef<HTMLDialogElement>(null), focusAddButton = useRef<HTMLButtonElement>(null);
  const focusManageButton = useRef<HTMLButtonElement>(null), focusSequence = useRef(0);
  const [preview, setPreview] = useState<AcquisitionDraft | null>(null), [history, setHistory] = useState<PreviewRecord[]>([]);
  const [run, setRun] = useState<{ draft: AcquisitionDraft; stage: number } | null>(null);
  const [configurationStep, setConfigurationStep] = useState(0);
  const [profile, setProfile] = useState<string | null>(null);
  const [attempted, setAttempted] = useState(false), [touched, setTouched] = useState<number[]>([]);
  const [statuses, setStatuses] = useState<Record<string, string>>({});
  const [leads, setLeads] = useState<WorkspaceProspect[]>(sampleProspects);
  const [customers, setCustomers] = useState<WorkspaceProspect[]>(sampleCustomers);
  function selectView(next: WorkspaceView) {
    const section = isDataView(next) ? 'data' : 'agents';
    setSidebarViews(current => ({ ...current, [section]: next }));
    setView(next); setProfile(null);
  }
  function switchSidebar(section: SidebarSection) { if (section !== sidebarSection) selectView(sidebarViews[section]); }
  function navigateSidebar(event: KeyboardEvent<HTMLButtonElement>) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const section: SidebarSection = event.key === 'Home' ? 'agents' : event.key === 'End' ? 'data' : sidebarSection === 'agents' ? 'data' : 'agents';
    switchSidebar(section);
    event.currentTarget.parentElement?.querySelector<HTMLButtonElement>(`[data-sidebar-section="${section}"]`)?.focus();
  }
  useEffect(() => { window.scrollTo(0, 0); }, [view]);
  const selectedFocusProducts = selectedFocusIds.map(key => focusProducts.find(product => product.id === key)).filter((product): product is AcquisitionFocusProduct => Boolean(product));
  const draft: AcquisitionDraft = { keyword, quantity, platforms, fields, execution, focusProducts: selectedFocusProducts, marketing: selectedFocusProducts.map(product => locale === 'en' ? product.en : product.zh).join(' / ') };
  useEffect(() => {
    if (!addingFocus && !managingFocus) return;
    const dialog = focusDialog.current, trigger = managingFocus ? focusManageButton.current : focusAddButton.current;
    dialog?.showModal();
    if (addingFocus) focusInput.current?.focus();
    return () => { dialog?.close(); trigger?.focus(); };
  }, [addingFocus, managingFocus]);
  useEffect(() => {
    if (view !== 'collect') return;
    const main = document.getElementById(`${id}-workspace`);
    const header = document.querySelector('.unified-topbar');
    const flow = main?.querySelector('.al-acquisition-flow');
    if (!main || !flow) return;
    function measure() {
      const top = header?.getBoundingClientRect().height || 82;
      main!.style.setProperty('--al-flow-top', `${top}px`);
      main!.style.setProperty('--al-flow-clearance', `${top + flow!.getBoundingClientRect().height + 20}px`);
    }
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    if (header) observer?.observe(header);
    observer?.observe(flow);
    measure(); window.addEventListener('resize', measure);
    return () => { observer?.disconnect(); window.removeEventListener('resize', measure); main.style.removeProperty('--al-flow-top'); main.style.removeProperty('--al-flow-clearance'); };
  }, [id, view]);
  useEffect(() => {
    if (view !== 'collect') return;
    const track = document.getElementById(`${id}-workspace`)?.querySelector<HTMLOListElement>('.al-flow-steps');
    const active = track?.querySelector<HTMLElement>('[aria-current="step"]');
    if (!track || !active || track.scrollWidth <= track.clientWidth) return;
    const trackRect = track.getBoundingClientRect(), activeRect = active.getBoundingClientRect();
    track.scrollTo({ left: track.scrollLeft + activeRect.left - trackRect.left - (track.clientWidth - activeRect.width) / 2, behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }, [id, view, configurationStep, run]);
  useEffect(() => {
    if (view !== 'collect' || run) return;
    const main = document.getElementById(`${id}-workspace`);
    if (!main) return;
    let frame = 0;
    function sync() {
      frame = 0;
      const flow = main!.querySelector('.al-flow-floating');
      const flowBottom = flow?.getBoundingClientRect().bottom || 82;
      const readingLine = Math.min(flowBottom + Math.max(48, Math.min(120, (window.innerHeight - flowBottom) * .2)), window.innerHeight - 48);
      const sections = Array.from(main!.querySelectorAll<HTMLElement>('[data-acquisition-section]')).map(section => ({ step: Number(section.dataset.acquisitionSection), top: section.getBoundingClientRect().top }));
      const atBottom = window.scrollY > 0 && Math.ceil(window.scrollY + window.innerHeight) >= document.documentElement.scrollHeight - 4;
      const step = atBottom && sections.some(section => section.step === 3 && section.top < window.innerHeight) ? 3 : acquisitionStepAtPosition(sections, readingLine);
      setConfigurationStep(step);
      if (step > 0) setTouched(current => {
        const next = [...new Set([...current, ...Array.from({ length: step }, (_, index) => index)])];
        return next.length === current.length ? current : next;
      });
    }
    function schedule() { if (!frame) frame = window.requestAnimationFrame(sync); }
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(schedule);
    observer?.observe(main);
    window.addEventListener('scroll', schedule, { passive: true }); window.addEventListener('resize', schedule); schedule();
    return () => { window.cancelAnimationFrame(frame); observer?.disconnect(); window.removeEventListener('scroll', schedule); window.removeEventListener('resize', schedule); };
  }, [id, view, run]);
  useEffect(() => {
    if (!run) return;
    const timer = window.setTimeout(() => {
      if (run.stage < 3) { setRun({ ...run, stage: run.stage + 1 }); return; }
      const next = run.draft;
      const label = (zh: string, en: string) => locale === 'en' ? en : zh;
      setPreview(next); setProfile(null); setStatuses({}); setRun(null);
      setHistory(current => [{ id: (current[0]?.id || 0) + 1, draft: next, time: new Date().toLocaleTimeString(locale, { timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit' }) }, ...current].slice(0, 20));
      // The UI demonstration creates local sample records only, after its final stage.
      setLeads(current => {
        const sequence = current.filter(lead => lead.id.startsWith('preview-')).reduce((max, lead) => Math.max(max, Number(lead.id.split('-')[1]) || 0), 0) + 1;
        const added: WorkspaceProspect[] = acquisitionPlatforms.filter(platform => next.platforms.includes(platform.id)).slice(0, 3).map((platform, index) => ({
          id: 'preview-' + sequence + '-' + platform.id, name: label(`企业线索示例 ${index + 1}`, `Sample business lead ${index + 1}`),
          industry: { zh: summarizeAcquisitionPrompt(next.keyword, 80), en: summarizeAcquisitionPrompt(next.keyword, 80) }, region: { zh: platform.region === 'china' ? '中国国内' : '国际市场', en: platform.region === 'china' ? 'China' : 'International' },
          platform: platform.en, interest: { zh: next.marketing || '业务方向待补充', en: next.marketing || 'Business focus not specified' },
          status: 'new', score: 0, email: next.fields.includes('email') ? 'preview-' + sequence + '-' + index + '@example.com' : '', note: '',
        }));
        return [...added, ...current].slice(0, 64);
      });
    }, window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 0 : [500, 850, 850, 650][run.stage]);
    return () => window.clearTimeout(timer);
  }, [run, locale]);
  const visiblePlatforms = acquisitionPlatforms.filter(p => region === 'all' || p.region === region || p.region === 'both');
  const samplePlatforms = preview ? acquisitionPlatforms.filter(p => preview.platforms.includes(p.id)).slice(0, 3) : [];
  const selectedProfile = samplePlatforms.find(p => p.id === profile);
  const statusNames = [['new', tx('待分类', 'Uncategorized')], ['qualified', tx('意向客户', 'Potential customer')], ['followup', tx('待跟进', 'To follow up')]];
  const issues = acquisitionDraftIssues(draft);
  const issueStep: Record<AcquisitionIssueKey, number> = { keyword: 0, quantity: 0, platforms: 1, marketing: 1, fields: 2, execution: 3, startTime: 3, endTime: 3 };
  function touch(step: number) { setTouched(current => current.includes(step) ? current : [...current, step]); }
  function openTimePicker(event: MouseEvent<HTMLInputElement>) {
    try { event.currentTarget.showPicker?.(); }
    catch { /* Keep native input available when the browser cannot open a picker programmatically. */ }
  }
  function leaveSection(step: number, event: FocusEvent<HTMLElement>) { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) touch(step); }
  function issueMessage(key: AcquisitionIssueKey) {
    if (!issues[key] || !attempted && !touched.includes(issueStep[key])) return '';
    if (key === 'keyword') return issues[key] === 'required' ? tx('请先输入 AI 挖掘关键提示词。', 'Enter an AI discovery prompt first.') : tx('AI 挖掘关键提示词最多 30,000 字，请缩短后重试。', 'Keep your AI discovery prompt within 30,000 characters.');
    if (key === 'quantity') return tx('请选择有效的采集数量：10、20、50、100 或 200 条。', 'Choose a valid quantity: 10, 20, 50, 100 or 200 leads.');
    if (key === 'platforms') return issues[key] === 'required' ? tx('请至少选择一个平台。', 'Select at least one platform.') : tx('平台选择无效，请重新选择。', 'Invalid platform selection. Select your platforms again.');
    if (key === 'fields') return issues[key] === 'required' ? tx('请至少选择一个展示字段。', 'Select at least one data field.') : tx('展示字段无效，请重新选择。', 'Invalid data fields. Select your fields again.');
    if (key === 'execution') return tx('请选择有效的执行策略。', 'Choose a valid execution strategy.');
    if (key === 'startTime') return tx('请选择有效的开始时间。', 'Choose a valid start time.');
    if (key === 'endTime') return execution.startTime === execution.endTime && execution.endTime ? tx('结束时间不能与开始时间相同。', 'The end time must differ from the start time.') : tx('请选择有效的结束时间。', 'Choose a valid end time.');
    return tx('已选关注名称总长度不能超过500字，请减少选择。', 'Keep selected product names within 500 characters in total.');
  }
  const messages = { keyword: issueMessage('keyword'), quantity: issueMessage('quantity'), platforms: issueMessage('platforms'), marketing: issueMessage('marketing'), fields: issueMessage('fields'), execution: issueMessage('execution'), startTime: issueMessage('startTime'), endTime: issueMessage('endTime') };
  const stepIssues = [messages.keyword || messages.quantity, messages.platforms || messages.marketing, messages.fields, messages.execution || messages.startTime || messages.endTime];
  const promptGuidance = tx('AI将根据您的提示词和您勾选的平台及挖掘参数组合进行挖掘线索数据。', 'AI will discover lead data using your prompt together with the platforms and discovery parameters you select.');
  function togglePlatform(value: AcquisitionPlatform) { touch(1); setPlatforms(current => current.includes(value) ? current.filter(p => p !== value) : [...current, value]); }
  function selectFocus(value: string) {
    if (!focusProducts.some(product => product.id === value)) return;
    touch(1); setSelectedFocusIds(current => current.includes(value) ? current : [...current, value]);
  }
  function saveFocus() {
    const name = newFocusName.trim();
    if (!name || name.length > 60) { setFocusError(tx('请输入1至60字的关注名称。', 'Enter a product name of 1–60 characters.')); focusInput.current?.focus(); return; }
    const existing = focusProducts.find(product => [product.zh, product.en].some(value => value.toLocaleLowerCase() === name.toLocaleLowerCase()));
    let nextId = '';
    if (!existing) {
      do { nextId = `custom-focus-${++focusSequence.current}`; }
      while (focusProducts.some(product => product.id === nextId) || history.some(record => record.draft.focusProducts?.some(product => product.id === nextId)));
    }
    const product = existing || { id: nextId, zh: name, en: name };
    if (!existing) setFocusProducts(current => [...current, product]);
    setSelectedFocusIds(current => current.includes(product.id) ? current : [...current, product.id]);
    touch(1); setAddingFocus(false); setNewFocusName(''); setFocusError('');
  }
  function cancelFocus() { setAddingFocus(false); setManagingFocus(false); setDeletedFocus(null); setNewFocusName(''); setFocusError(''); }
  function deleteFocus(product: AcquisitionFocusProduct) {
    setDeletedFocus({ product, index: focusProducts.findIndex(item => item.id === product.id), selectedIndex: selectedFocusIds.indexOf(product.id) });
    setFocusProducts(current => current.filter(item => item.id !== product.id));
    setSelectedFocusIds(current => current.filter(value => value !== product.id)); touch(1);
  }
  function undoDeleteFocus() {
    if (!deletedFocus) return;
    const { product, index, selectedIndex } = deletedFocus;
    setFocusProducts(current => current.some(item => item.id === product.id) ? current : [...current.slice(0, index), product, ...current.slice(index)]);
    if (selectedIndex >= 0) setSelectedFocusIds(current => current.includes(product.id) ? current : [...current.slice(0, selectedIndex), product.id, ...current.slice(selectedIndex)]);
    setDeletedFocus(null);
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    if (run) return;
    const invalid = acquisitionDraftError(draft);
    setAttempted(true);
    if (invalid) {
      setConfigurationStep(issueStep[invalid]);
      const input = event.currentTarget?.querySelector<HTMLElement>(`[name="${invalid}"]`);
      input?.focus({ preventScroll: true });
      input?.closest('[data-acquisition-section]')?.scrollIntoView({ block: 'start', behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      return;
    }
    const next = { ...draft, keyword: keyword.trim(), platforms: [...platforms], fields: [...fields], execution: { ...execution } };
    setRun({ draft: next, stage: 0 });
  }
  function restore(record: PreviewRecord) {
    setRun(null);
    setKeyword(record.draft.keyword); setQuantity(record.draft.quantity); setPlatforms([...record.draft.platforms]); setFields([...record.draft.fields]);
    setExecution({ ...(record.draft.execution ?? defaultAcquisitionExecution) });
    const restoredFocus = record.draft.focusProducts ?? (record.draft.marketing ? [{ id: `restored-focus-${record.id}`, zh: record.draft.marketing, en: record.draft.marketing }] : []);
    setFocusProducts(current => [...current, ...restoredFocus.filter(product => !current.some(item => item.id === product.id))]);
    setSelectedFocusIds(restoredFocus.map(product => product.id)); cancelFocus();
    setPreview(record.draft); setStatuses({}); selectView('collect'); setAttempted(false); setTouched([]);
  }
  function sampleValue(field: AcquisitionField, index: number) {
    if (field === 'name') return tx(`企业线索示例 ${index + 1}`, `Sample business lead ${index + 1}`);
    if (field === 'accountId') return `demo_account_0${index + 1}`;
    if (field === 'phone') return tx('待接入', 'Not connected');
    if (field === 'email') return 'contact@example.com';
    if (field === 'bio') return preview?.marketing || tx('企业主页介绍示例', 'Sample business profile');
    return '';
  }
  const headings = {
    collect: [tx('AI智能线索挖掘', 'AI lead discovery'), tx('从目标市场出发，发现值得建立联系的下一位客户。', 'Start with your market. Discover your next meaningful business connection.')],
    social: [tx('AI新媒体运营', 'AI social media'), tx('从品牌目标到内容表达，让每一次发布都有方向。', 'Connect brand goals, content and your next publishing plan.')],
    marketing: [tx('AI自动化营销', 'AI marketing'), tx('围绕目标客户，组织营销计划与每一次互动。', 'Organize campaigns and conversations around the right customers.')],
    website: [tx('AI智能建站', 'AI website builder'), tx('把企业与产品资料，变成清晰、专业的品牌网站。', 'Turn your business and products into a clear, professional website.')],
    leads: [tx('线索管理', 'Lead management'), tx('汇总来源、筛选价值，让有潜力的线索进入下一步。', 'Connect sources, review relevance and move promising leads forward.')],
    customers: [tx('客户管理', 'Customer management'), tx('统一客户资料与画像，让每一次跟进都有上下文。', 'Keep customer profiles and follow-up in one shared context.')],
    history: [tx('我的任务策略', 'My task strategies'), tx('查看挖掘任务配置、执行策略与时间段，载入后可继续调整。', 'Review your discovery criteria, execution strategy and time window, then load a plan to continue editing.')],
  };
  const [heading, description] = headings[view];
  function updateLead(record: WorkspaceProspect) { setLeads(current => current.map(value => value.id === record.id ? record : value)); }
  function updateCustomer(record: WorkspaceProspect) { setCustomers(current => current.map(value => value.id === record.id ? record : value)); }
  function convertToCustomer(record: WorkspaceProspect) { setCustomers(current => convertProspect(current, record)); updateLead({ ...record, status: 'converted' }); }
  return <div className="al-site al-workspace-shell al-agent-workspace">
    <aside className="ag-sidebar"><a href="/ai-leads" className="ag-workspace-brand"><span className="ag-brand-icon"><WorkspaceIcon name="sparkles" /></span><span><strong>{tx('AI智能获客', 'AI lead generation')}</strong><small>YUXING INTELLIGENCE</small></span></a>
      <div className="ag-sidebar-tabs" role="tablist" aria-label={tx('获客工作区', 'Prospecting workspace')}>
        {(['agents', 'data'] as const).map(section => <button key={section} type="button" role="tab" id={`${id}-sidebar-${section}-tab`} aria-controls={`${id}-sidebar-${section}-panel`} aria-selected={sidebarSection === section} tabIndex={sidebarSection === section ? 0 : -1} data-sidebar-section={section} onClick={() => switchSidebar(section)} onKeyDown={navigateSidebar}>{section === 'agents' ? tx('AI智能获客', 'AI prospecting') : tx('AI获客数据', 'AI lead data')}</button>)}
      </div>
      <div className="ag-sidebar-panel" role="tabpanel" id={`${id}-sidebar-agents-panel`} aria-labelledby={`${id}-sidebar-agents-tab`} hidden={sidebarSection !== 'agents'}>
      <nav aria-label={tx('智能体选择', 'AI agents')} className="ag-agent-nav"><div className="ag-nav-heading"><span>{tx('我的智能团队', 'MY AI TEAM')}</span><small>{tx('4 位专属助手', '4 specialist agents')}</small></div>
        <div className="ag-agent-list">{workspaceAgents.map(agent => {
          const selected = view === agent.key;
          return <button className="ag-agent-card" type="button" key={agent.key} aria-label={locale === 'en' ? agent.en : agent.zh} aria-describedby={`${id}-agent-${agent.key}`} aria-current={selected ? 'page' : undefined} onClick={() => selectView(agent.key)}>
            <span className="ag-agent-profile"><span className="ag-agent-card-copy"><small>{locale === 'en' ? agent.roleEn : agent.roleZh}</small><strong>{locale === 'en' ? agent.en : agent.zh}</strong><span className="ag-agent-description" id={`${id}-agent-${agent.key}`}>{locale === 'en' ? agent.detailEn : agent.detailZh}</span></span><span className="ag-agent-portrait"><WorkspaceAgentAvatar name={agent.avatar} /></span></span>
            <span className="ag-agent-card-bottom"><span className="ag-agent-skills">{(locale === 'en' ? agent.skillsEn : agent.skillsZh).map(skill => <span key={skill}>{skill}</span>)}</span><span className="ag-agent-select" aria-hidden="true"><WorkspaceIcon name={selected ? 'check' : 'arrow'} /></span></span>
          </button>;
        })}</div>
      </nav></div>
      <div className="ag-sidebar-panel" role="tabpanel" id={`${id}-sidebar-data-panel`} aria-labelledby={`${id}-sidebar-data-tab`} hidden={sidebarSection !== 'data'}>
        <nav className="ag-data-nav" aria-label={tx('获客数据', 'Lead data')}>
          <button type="button" aria-label={tx('线索管理', 'Lead management')} aria-current={view === 'leads' ? 'page' : undefined} onClick={() => selectView('leads')}><span className="ag-data-menu-icon"><CircleStackIcon className="ag-icon" aria-hidden="true" /></span><span className="ag-data-menu-label">{tx('线索管理', 'Lead management')}</span><small>{leads.length}</small></button>
          <button type="button" aria-label={tx('客户管理', 'Customer management')} aria-current={view === 'customers' ? 'page' : undefined} onClick={() => selectView('customers')}><span className="ag-data-menu-icon"><UserGroupIcon className="ag-icon" aria-hidden="true" /></span><span className="ag-data-menu-label">{tx('客户管理', 'Customer management')}</span><small>{customers.length}</small></button>
          <button type="button" aria-label={tx('我的任务策略', 'My task strategies')} aria-current={view === 'history' ? 'page' : undefined} onClick={() => selectView('history')}><span className="ag-data-menu-icon"><ClockIcon className="ag-icon" aria-hidden="true" /></span><span className="ag-data-menu-label">{tx('我的任务策略', 'My task strategies')}</span><small>{history.length}</small></button>
        </nav>
      </div>
      <div className="ag-sidebar-footer"><a href="/ai-leads"><WorkspaceIcon name="back" />{tx('返回产品介绍', 'Product overview')}</a></div>
    </aside>
    <main className="al-workspace-main ag-main" id={`${id}-workspace`} data-workspace-view={view}>
      {view === 'collect' && <AcquisitionFlow draft={draft} preview={preview} stage={run?.stage ?? null} activeStep={configurationStep} locale={locale} onStop={() => setRun(null)} issues={stepIssues} resultsId={`${id}-results`} />}
      <div className="ag-workspace-intro"><header className="al-workspace-heading ag-workspace-heading"><div><span className="ag-eyebrow">{sidebarSection === 'data' ? 'PLATFORM DATA' : 'AGENT WORKSPACE'}</span><h1>{heading}</h1><p>{description}</p></div><span className="ag-badge ag-preview-badge">{tx('交互设计预览', 'Interactive prototype')}</span></header>
      </div>
      {view === 'collect' && <div className="al-conditions-layout"><form className="al-panel al-conditions" noValidate onSubmit={submit} aria-busy={Boolean(run)} aria-labelledby={`${id}-conditions`}>
        <header className="al-panel-header"><span><AdjustmentsHorizontalIcon /><h2 id={`${id}-conditions`}>{tx('创建AI挖掘任务', 'Create AI discovery task')}</h2></span></header>
        <div className="al-conditions-body"><fieldset className="al-config-inputs" disabled={Boolean(run)}><div className="al-search-row al-prompt-section" data-acquisition-section="0" onFocusCapture={() => setConfigurationStep(0)} onBlurCapture={event => leaveSection(0, event)}>
          <label className="al-prompt-title" htmlFor={`${id}-keyword`}><span className="al-ai-search-icon" aria-hidden="true"><MagnifyingGlassIcon /><SparklesIcon /></span><span>{tx('AI挖掘关键提示词', 'AI Discovery Prompt')}</span></label>
          <div className="al-prompt-entry-row">
            <div className="al-prompt-input">
              <textarea className="al-prompt-textarea" id={`${id}-keyword`} name="keyword" rows={7} required maxLength={acquisitionPromptMaxLength} value={keyword} onChange={e => setKeyword(e.target.value)} placeholder={`${tx('请输入你希望让AI挖掘线索时的关键提示词和对AI下单的指令。', 'Enter the key prompts and instructions you want AI to follow when discovering leads.')}\n${promptGuidance}`} aria-describedby={`${id}-prompt-count${messages.keyword ? ` ${id}-keyword-feedback` : ''}`} aria-invalid={Boolean(messages.keyword)} />
              <div className="al-prompt-toolbar">{messages.keyword && <p className="al-prompt-explainer al-section-feedback" id={`${id}-keyword-feedback`} data-tone="error" title={messages.keyword} tabIndex={0}>{messages.keyword}</p>}<span className="al-prompt-count" id={`${id}-prompt-count`} data-over-limit={keyword.length > acquisitionPromptMaxLength}>{keyword.length.toLocaleString(locale)} / {acquisitionPromptMaxLength.toLocaleString(locale)} {tx('字', 'characters')}</span></div>
            </div>
            <div className="al-prompt-quantity-block"><label className="al-prompt-quantity" htmlFor={`${id}-quantity`}><span>{tx('每次采集数量', 'Leads per collection')}</span><select id={`${id}-quantity`} name="quantity" aria-invalid={Boolean(messages.quantity)} aria-describedby={messages.quantity ? `${id}-quantity-feedback` : undefined} value={quantity} onChange={e => setQuantity(Number(e.target.value))}>{acquisitionQuantities.map(n => <option key={n} value={n}>{n}{tx(' 条', ' leads')}</option>)}</select></label>{messages.quantity && <p id={`${id}-quantity-feedback`} className="al-section-feedback" data-tone="error">{messages.quantity}</p>}</div>
          </div>
        </div>
        <fieldset className="al-fieldset" data-acquisition-section="1" data-invalid={Boolean(messages.platforms)} aria-describedby={messages.platforms ? `${id}-platforms-feedback` : undefined} onFocusCapture={() => setConfigurationStep(1)} onBlurCapture={event => leaveSection(1, event)}><legend><b>02</b>{tx('线索挖掘-来源配置', 'Lead discovery source settings')}</legend><div className="al-platform-controls"><div className="al-segment" role="group" aria-label={tx('筛选平台区域', 'Filter platform region')}>{[['all', tx('全部', 'All')], ['china', tx('国内', 'China')], ['global', tx('海外', 'International')]].map(([value, label]) => <button type="button" key={value} aria-pressed={region === value} onClick={() => setRegion(value)}>{label}</button>)}</div><div className="al-platform-actions"><span className="al-platform-selection-count" role="status">{tx('已选', 'Selected')} <strong>{platforms.length}</strong></span><button type="button" className="al-platform-clear" onClick={() => { touch(1); setPlatforms([]); }}><TrashIcon aria-hidden="true" />{tx('清空选择', 'Clear selection')}</button></div></div>
        <div className="al-platform-options">{visiblePlatforms.map(p => <label className={platforms.includes(p.id) ? 'is-checked' : ''} key={p.id}><input type="checkbox" name="platforms" value={p.id} checked={platforms.includes(p.id)} onChange={() => togglePlatform(p.id)} /><span className="al-platform-mark" style={{ '--al-platform': p.color } as CSSProperties}><img src={p.logo} alt="" width={24} height={24} /></span><span>{locale === 'en' ? p.en : p.zh}</span></label>)}</div>{messages.platforms && <p id={`${id}-platforms-feedback`} className="al-section-feedback" data-tone="error">{messages.platforms}</p>}</fieldset>
        <fieldset className="al-fieldset al-focus-products" data-acquisition-section="1" data-invalid={Boolean(messages.marketing)} aria-describedby={messages.marketing ? `${id}-marketing-feedback` : undefined} onFocusCapture={() => setConfigurationStep(1)} onBlurCapture={event => leaveSection(1, event)}>
          <legend>{tx('挖掘筛选条件', 'Discovery filters')}</legend>
          <div className="al-focus-controls"><select id={`${id}-focus-select`} name="focusProduct" aria-label={tx('我的关注产品', 'My products of interest')} value="" onChange={event => selectFocus(event.target.value)}><option value="">{tx('选择我的关注产品', 'Select a product of interest')}</option>{focusProducts.map(product => <option key={product.id} value={product.id} disabled={selectedFocusIds.includes(product.id)}>{locale === 'en' ? product.en : product.zh}</option>)}</select><button ref={focusAddButton} type="button" className="al-focus-add" aria-haspopup="dialog" aria-expanded={addingFocus} aria-controls={`${id}-focus-dialog`} onClick={() => { setAddingFocus(true); setFocusError(''); }}><PlusIcon aria-hidden="true" />{tx('添加我的关注', 'Add an interest')}</button><button ref={focusManageButton} type="button" className="al-focus-manage" aria-haspopup="dialog" aria-expanded={managingFocus} aria-controls={`${id}-focus-dialog`} onClick={() => { setManagingFocus(true); setDeletedFocus(null); }}><TrashIcon aria-hidden="true" />{tx('管理／删除关注', 'Manage / delete interests')}</button></div>
          {selectedFocusProducts.length > 0 && <div className="al-focus-selection" role="group" aria-label={tx('已选关注产品', 'Selected products of interest')}>{selectedFocusProducts.map(product => <label className="al-focus-chip" key={product.id}><input type="checkbox" name="focusProducts" value={product.id} checked onChange={() => { touch(1); setSelectedFocusIds(current => current.filter(value => value !== product.id)); }} /><span>{locale === 'en' ? product.en : product.zh}</span></label>)}</div>}
          {messages.marketing && <p id={`${id}-marketing-feedback`} className="al-section-feedback" data-tone="error" role="alert">{messages.marketing}</p>}
        </fieldset>
        <fieldset className="al-fieldset" data-acquisition-section="2" data-invalid={Boolean(messages.fields)} aria-describedby={messages.fields ? `${id}-fields-feedback` : undefined} onFocusCapture={() => setConfigurationStep(2)} onBlurCapture={event => leaveSection(2, event)}><legend><b>03</b>{tx('线索挖掘-精度配置', 'Lead precision settings')}</legend><p>{tx('选择希望在线索中展示的信息，默认包含头像与账号名称。', 'Choose the information to display. Avatar and account name are selected by default.')}</p><div className="al-data-options">{acquisitionFields.map(field => <label key={field.id}><input type="checkbox" name="fields" value={field.id} checked={fields.includes(field.id)} onChange={() => { touch(2); setFields(current => current.includes(field.id) ? current.filter(f => f !== field.id) : [...current, field.id]); }} />{locale === 'en' ? field.en : field.zh}</label>)}</div>{messages.fields && <p id={`${id}-fields-feedback`} className="al-section-feedback" data-tone="error">{messages.fields}</p>}</fieldset>
        <fieldset className="al-fieldset al-execution-settings" data-acquisition-section="3" data-invalid={Boolean(messages.execution || messages.startTime || messages.endTime)} onFocusCapture={() => setConfigurationStep(3)} onBlurCapture={event => leaveSection(3, event)}><legend><b>04</b>{tx('执行策略', 'Execution strategy')}</legend>
          <div className="al-execution-modes" role="radiogroup" aria-label={tx('执行策略', 'Execution strategy')} aria-invalid={Boolean(messages.execution)} aria-describedby={messages.execution ? `${id}-execution-feedback` : undefined}>{(['immediate', 'daily'] as const).map(mode => <label key={mode} className="al-execution-option" data-selected={execution.mode === mode}><input type="radio" name="execution" value={mode} checked={execution.mode === mode} onChange={() => { touch(3); setExecution(current => ({ ...current, mode })); }} /><span><strong>{mode === 'immediate' ? tx('立即执行', 'Run immediately') : tx('每天执行', 'Run daily')}</strong><small>{mode === 'immediate' ? tx('保存方案后立即开始', 'Start after saving the plan') : tx('按每天设定的时间段执行', 'Use a daily execution window')}</small></span>{mode === 'immediate' ? <SparklesIcon /> : <ClockIcon />}</label>)}</div>
          {messages.execution && <p className="al-section-feedback" id={`${id}-execution-feedback`} data-tone="error">{messages.execution}</p>}
          {execution.mode === 'daily' && <div className="al-execution-window"><strong className="al-execution-window-title">{tx('执行时间段', 'Execution time window')}</strong><label htmlFor={`${id}-startTime`}><span>{tx('开始时间', 'Start time')}</span><input id={`${id}-startTime`} name="startTime" type="time" step={60} required onClick={openTimePicker} value={execution.startTime} onChange={event => setExecution(current => ({ ...current, startTime: event.target.value }))} aria-invalid={Boolean(messages.startTime)} aria-describedby={messages.startTime ? `${id}-startTime-feedback` : `${id}-execution-timezone`} />{messages.startTime && <span className="al-section-feedback" id={`${id}-startTime-feedback`} data-tone="error">{messages.startTime}</span>}</label><span className="al-execution-until" aria-hidden="true">—</span><label htmlFor={`${id}-endTime`}><span>{tx('结束时间', 'End time')}</span><input id={`${id}-endTime`} name="endTime" type="time" step={60} required onClick={openTimePicker} value={execution.endTime} onChange={event => setExecution(current => ({ ...current, endTime: event.target.value }))} aria-invalid={Boolean(messages.endTime)} aria-describedby={messages.endTime ? `${id}-endTime-feedback` : `${id}-execution-timezone`} />{messages.endTime && <span className="al-section-feedback" id={`${id}-endTime-feedback`} data-tone="error">{messages.endTime}</span>}</label><p id={`${id}-execution-timezone`}>{tx('时间按北京时间（UTC+8）配置；跨夜时间段的结束时间计入次日。', 'Times use Beijing time (UTC+8). Overnight windows end on the following day.')}</p></div>}
          <p className="al-execution-summary"><ClockIcon /><span>{acquisitionExecutionSummary(execution, locale)}</span></p>
        </fieldset>
        </fieldset></div>
        <footer className="al-conditions-footer"><span><CheckIcon />{tx('本次为执行演示，不扣积分；后台定时执行尚未接入。', 'Execution demo only. No points used; background scheduling is not connected.')}</span><button className="al-primary" type="submit" disabled={Boolean(run)}><SparklesIcon />{run ? tx('正在演示流程…', 'Running demo…') : tx('保存并执行方案', 'Save and execute plan')}<ArrowRightIcon /></button></footer>
      </form></div>}
      {view === 'collect' && <section className="al-panel al-results" aria-labelledby={`${id}-results`}><header className="al-panel-header"><span><UserGroupIcon /><h2 id={`${id}-results`}>{tx('线索结果预览', 'Sample lead preview')}</h2></span><small>{preview ? `${samplePlatforms.length} ${tx('条示例', 'sample leads')}` : tx('等待预览', 'Awaiting preview')}</small></header>
        {!preview ? <div className="al-empty"><MagnifyingGlassIcon /><h3>{tx('先定义目标，再发现机会。', 'Define your target. Explore the possibilities.')}</h3><p>{tx('在获客工作台输入关键词并预览方案，这里将展示示例线索。', 'Enter a keyword in the workspace and preview a plan to see sample leads here.')}</p></div> : <><p className="al-result-caption" role="status">{tx('以下为最近一次已完成的方案预览，最多3条结构示例；修改条件后需重新预览。不代表真实采集结果或所选采集数量。', 'Below is the last completed preview, with up to 3 illustrative rows. Preview again after changing criteria. These are not real collection results or the requested collection volume.')}</p><div className="al-table-scroll"><table><thead><tr>{preview.fields.map(field => <th key={field}>{locale === 'en' ? acquisitionFields.find(f => f.id === field)!.en : acquisitionFields.find(f => f.id === field)!.zh}</th>)}<th>{tx('来源平台', 'Platform')}</th><th>{tx('线索分类', 'Category')}</th><th>{tx('操作', 'Action')}</th></tr></thead><tbody>{samplePlatforms.map((p, index) => <tr key={p.id}>{preview.fields.map(field => <td key={field}>{field === 'avatar' ? <span className="al-sample-avatar" aria-label={tx('示例头像', 'Sample avatar')}>0{index + 1}</span> : sampleValue(field, index)}</td>)}<td><span className="al-table-platform"><i style={{ color: p.color }}>{p.mark}</i>{locale === 'en' ? p.en : p.zh}</span></td><td><select aria-label={`${locale === 'en' ? p.en : p.zh} ${tx('线索分类', 'lead category')}`} value={statuses[p.id] || 'new'} onChange={e => setStatuses(current => ({ ...current, [p.id]: e.target.value }))}>{statusNames.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></td><td><button className="al-table-action" type="button" onClick={() => setProfile(p.id)}>{tx('查看画像', 'View profile')}<ArrowRightIcon /></button></td></tr>)}</tbody></table></div></>}
      </section>}
      {view === 'collect' && preview && selectedProfile && <section className="al-panel al-profile" aria-labelledby={`${id}-profile`}><header className="al-panel-header"><span><SparklesIcon /><h2 id={`${id}-profile`}>{tx('客户画像示例', 'Sample customer profile')}</h2></span><button className="al-icon-button" type="button" aria-label={tx('关闭客户画像', 'Close customer profile')} onClick={() => setProfile(null)}><XMarkIcon /></button></header><div className="al-profile-body"><div><span className="al-mode-badge">{tx('演示资料', 'Sample data')}</span><h3>{tx('渠道合作型客户', 'Channel partnership prospect')}</h3><p>{tx('用于展示客户画像的组织方式，不是真实用户信息。', 'An example of a customer profile structure, not a real person or business.')}</p></div><dl><div><dt>{tx('挖掘提示词', 'Discovery prompt')}</dt><dd className="al-prompt-detail">{preview.keyword}</dd></div><div><dt>{tx('来源平台', 'Source platform')}</dt><dd>{locale === 'en' ? selectedProfile.en : selectedProfile.zh}</dd></div><div><dt>{tx('业务方向', 'Business focus')}</dt><dd>{preview.marketing || tx('尚未补充', 'Not specified')}</dd></div>{preview.fields.filter(f => f !== 'avatar').map(field => <div key={field}><dt>{locale === 'en' ? acquisitionFields.find(f => f.id === field)!.en : acquisitionFields.find(f => f.id === field)!.zh}</dt><dd>{sampleValue(field, samplePlatforms.findIndex(p => p.id === profile))}</dd></div>)}</dl></div></section>}
      {view === 'history' && <section className="al-panel al-history"><header className="al-panel-header"><span><ClockIcon /><h2>{tx('任务策略列表', 'Task strategy list')}</h2></span><div className="al-task-actions"><small>{history.length} / 20</small><button type="button" className="al-table-action" onClick={() => selectView('collect')}>{tx('创建AI挖掘任务', 'Create AI discovery task')}<ArrowRightIcon /></button></div></header><p className="al-history-note">{tx('这里记录已完成的方案配置、执行策略及时间段，方便恢复。仅本次会话保留，刷新后清空。', 'Completed plans keep their criteria, execution strategy and time window for restoration. Session only; cleared on reload.')}</p>{history.length ? <div>{history.map(record => <article key={record.id}><span className="al-history-index">{String(record.id).padStart(2, '0')}</span><div><h3>{summarizeAcquisitionPrompt(record.draft.keyword)}</h3><p>{record.time} · {record.draft.platforms.length} {tx('个平台', 'platforms')} · {record.draft.quantity} {tx('条 / 次', 'leads per collection')} · {acquisitionExecutionSummary(record.draft.execution, locale)}</p></div><span className="al-mode-badge">{tx('方案演示', 'Plan preview')}</span><button type="button" className="al-table-action" onClick={() => restore(record)}>{tx('载入策略', 'Load strategy')}<ArrowRightIcon /></button></article>)}</div> : <div className="al-empty"><ClockIcon /><h3>{tx('还没有任务策略', 'No task strategies yet')}</h3><p>{tx('在创建AI挖掘任务中完成配置并点击“保存并执行方案”，策略会记录在这里。', 'Configure an AI discovery task and select “Save and execute plan” to add its strategy here.')}</p></div>}</section>}
      <div hidden={view !== 'social'}><WorkspaceSocialPanel /></div>
      <div hidden={view !== 'marketing'}><WorkspaceMarketingPanel customers={customers} /></div>
      <div hidden={view !== 'website'}><WorkspaceWebsitePanel /></div>
      <div hidden={view !== 'leads'}><WorkspaceDataPanel kind="leads" records={leads} onUpdate={updateLead} onConvert={convertToCustomer} /></div>
      <div hidden={view !== 'customers'}><WorkspaceDataPanel kind="customers" records={customers} onUpdate={updateCustomer} /></div>
      {(addingFocus || managingFocus) && <dialog ref={focusDialog} id={`${id}-focus-dialog`} className="al-focus-dialog" aria-labelledby={`${id}-focus-title`} onCancel={cancelFocus} onClick={event => {
        if (event.target !== event.currentTarget) return;
        const rect = event.currentTarget.getBoundingClientRect();
        if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) cancelFocus();
      }}>
        <header><h2 id={`${id}-focus-title`}>{managingFocus ? tx('管理我的关注', 'Manage my interests') : tx('添加我的关注', 'Add an interest')}</h2><button type="button" className="al-focus-close" aria-label={managingFocus ? tx('关闭关注管理', 'Close interest management') : tx('关闭添加关注', 'Close add interest')} onClick={cancelFocus}><XMarkIcon aria-hidden="true" /></button></header>
        <div className="al-focus-dialog-body">{managingFocus ? <><ul className="al-focus-manage-list" aria-label={tx('我的关注列表', 'My interests')}>{focusProducts.map(product => { const name = locale === 'en' ? product.en : product.zh; return <li key={product.id}><span>{name}</span><button type="button" className="al-focus-delete" aria-label={tx(`删除关注 ${name}`, `Delete interest ${name}`)} onClick={() => deleteFocus(product)}><TrashIcon aria-hidden="true" />{tx('删除', 'Delete')}</button></li>; })}</ul>{focusProducts.length === 0 && <p className="al-focus-empty">{tx('暂无关注产品', 'No products of interest')}</p>}{deletedFocus && <div className="al-focus-undo" role="status"><span>{tx(`已删除：${deletedFocus.product.zh}`, `Deleted: ${deletedFocus.product.en}`)}</span><button type="button" onClick={undoDeleteFocus}>{tx('撤销', 'Undo')}</button></div>}<div className="al-focus-dialog-actions"><button type="button" className="al-focus-cancel" onClick={cancelFocus}>{tx('完成', 'Done')}</button></div></> : <><label htmlFor={`${id}-focus-name`}>{tx('关注名称', 'Product name')}<input ref={focusInput} id={`${id}-focus-name`} name="focusName" value={newFocusName} maxLength={60} onChange={event => { setNewFocusName(event.target.value); setFocusError(''); }} onKeyDown={event => { if (event.nativeEvent.isComposing) return; if (event.key === 'Enter') { event.preventDefault(); saveFocus(); } else if (event.key === 'Escape') { event.preventDefault(); cancelFocus(); } }} aria-invalid={Boolean(focusError)} aria-describedby={focusError ? `${id}-focus-feedback` : undefined} placeholder={tx('输入关注的产品或行业名称', 'Enter a product or industry name')} /></label>{focusError && <p id={`${id}-focus-feedback`} className="al-section-feedback" data-tone="error" role="alert">{focusError}</p>}
          <div className="al-focus-dialog-actions"><button type="button" className="al-focus-cancel" onClick={cancelFocus}>{tx('取消', 'Cancel')}</button><button type="button" className="al-focus-save" onClick={saveFocus}><CheckIcon aria-hidden="true" />{tx('保存关注', 'Save interest')}</button></div></>}
        </div>
      </dialog>}
    </main>
  </div>;
}
