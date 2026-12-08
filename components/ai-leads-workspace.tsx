'use client';
/* eslint-disable @next/next/no-img-element -- Official platform raster icons are served locally. */
import { useEffect, useId, useRef, useState, type CSSProperties, type FocusEvent, type FormEvent, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode } from 'react';
import { AdjustmentsHorizontalIcon, ArrowRightIcon, ChartBarIcon, CheckIcon, CircleStackIcon, ClockIcon, DocumentTextIcon, GlobeAltIcon, MagnifyingGlassIcon, MegaphoneIcon, PlusIcon, SparklesIcon, TrashIcon, UserGroupIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { useI18n } from './language-provider';
import { acquisitionDraftError, acquisitionDraftIssues, acquisitionStepAtPosition, acquisitionFields, acquisitionPlatforms, acquisitionQuantities, acquisitionPromptMaxLength, defaultAcquisitionExecution, acquisitionExecutionSummary, summarizeAcquisitionPrompt, type AcquisitionDraft, type AcquisitionExecution, type AcquisitionField, type AcquisitionIssueKey, type AcquisitionPlatform } from '../lib/ai-leads-design';
import { convertProspect, sampleCustomers, sampleProspects, workspaceAgents, workspaceDataMenuOrder, reorderWorkspaceDataMenu, type WorkspaceDataView, type WorkspaceProspect, type WorkspaceView, type StudioTaskInput, type StudioTaskRecord, type WorkspaceTaskStatus } from '../lib/ai-workspace-design';
import { WorkspaceAgentAvatar, WorkspaceIcon, WorkspaceStats } from './ai-workspace-ui';
import { demoLeadAnnotation } from '../lib/ai-lead-management';
import { WorkspaceDataPanel } from './ai-workspace-data';
import { WorkspaceMarketingPanel, WorkspaceSocialPanel, WorkspaceWebsitePanel } from './ai-workspace-studio';
import { AcquisitionFlow } from './ai-acquisition-flow';
import { acquisitionFocusProducts, type AcquisitionFocusProduct } from '../lib/ai-leads-design';

type TaskRecord = { id: number; agent: 'collect'; draft: AcquisitionDraft; time: string; leadCount: number; updatedAt: number };
type UnifiedTask = TaskRecord | StudioTaskRecord;
type DeletedFocus = { product: AcquisitionFocusProduct; index: number; selectedIndex: number };
type SidebarSection = 'agents' | 'data';
type DataMenuItem = { view: WorkspaceDataView; label: string; count: number; icon: ReactNode };
type MenuDrag = { pointerId: number; key: WorkspaceDataView; element: HTMLButtonElement; startX: number; startY: number; offsetX: number; offsetY: number; width: number; height: number; moved: boolean; target: WorkspaceDataView | null };
type MenuDragPreview = { key: WorkspaceDataView; target: WorkspaceDataView | null; left: number; top: number; width: number; height: number };
function isDataView(view: WorkspaceView) { return ['leads', 'customers', 'history', 'campaigns', 'sites', 'operations', 'statistics'].includes(view); }
export function AiLeadsWorkspace({ initialView = 'collect' }: { initialView?: WorkspaceView } = {}) {
  const { locale } = useI18n(), id = useId();
  const tx = (zh: string, en: string) => locale === 'en' ? en : zh;
  const [view, setView] = useState<WorkspaceView>(initialView), [region, setRegion] = useState('all');
  const sidebarSection: SidebarSection = isDataView(view) ? 'data' : 'agents';
  const [sidebarViews, setSidebarViews] = useState<Record<SidebarSection, WorkspaceView>>({
    agents: isDataView(initialView) ? 'collect' : initialView,
    data: isDataView(initialView) ? initialView : 'leads',
  });
  const [dataMenuOrder, setDataMenuOrder] = useState<WorkspaceDataView[]>([...workspaceDataMenuOrder]);
  const [editingDataMenu, setEditingDataMenu] = useState(false), [menuSortMessage, setMenuSortMessage] = useState('');
  const [menuDragPreview, setMenuDragPreview] = useState<MenuDragPreview | null>(null);
  const menuSortSnapshot = useRef<WorkspaceDataView[]>([...workspaceDataMenuOrder]), menuDrag = useRef<MenuDrag | null>(null);
  const menuSortButton = useRef<HTMLButtonElement>(null), dataMenuNav = useRef<HTMLElement>(null), restoreMenuSortFocus = useRef(false);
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
  const [preview, setPreview] = useState<AcquisitionDraft | null>(null), [history, setHistory] = useState<TaskRecord[]>([]);
  const [studioTasks, setStudioTasks] = useState<StudioTaskRecord[]>([]);
  const [selectedTaskId, setSelectedTaskId] = useState<number | string | null>(null);
  const [taskAgent, setTaskAgent] = useState('all'), [taskSearch, setTaskSearch] = useState(''), [taskStatus, setTaskStatus] = useState('all');
  const [run, setRun] = useState<{ draft: AcquisitionDraft; stage: number } | null>(null);
  const acquisitionSequence = useRef(0);
  const [configurationStep, setConfigurationStep] = useState(0);
  const [attempted, setAttempted] = useState(false), [touched, setTouched] = useState<number[]>([]);
  const [leads, setLeads] = useState<WorkspaceProspect[]>(sampleProspects);
  const [customers, setCustomers] = useState<WorkspaceProspect[]>(sampleCustomers);
  function selectView(next: WorkspaceView) {
    cancelMenuDrag();
    const section = isDataView(next) ? 'data' : 'agents';
    setSidebarViews(current => ({ ...current, [section]: next }));
    setView(next); setSelectedTaskId(null);
  }
  function switchSidebar(section: SidebarSection) { if (section !== sidebarSection) { if (editingDataMenu) finishMenuSort(false, false); selectView(sidebarViews[section]); } }
  function navigateSidebar(event: KeyboardEvent<HTMLButtonElement>) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const section: SidebarSection = event.key === 'Home' ? 'agents' : event.key === 'End' ? 'data' : sidebarSection === 'agents' ? 'data' : 'agents';
    switchSidebar(section);
    event.currentTarget.parentElement?.querySelector<HTMLButtonElement>(`[data-sidebar-section="${section}"]`)?.focus();
  }
  useEffect(() => {
    if (editingDataMenu) (dataMenuNav.current?.querySelector<HTMLButtonElement>('[aria-current="page"]') || dataMenuNav.current?.querySelector<HTMLButtonElement>('button'))?.focus();
    else if (restoreMenuSortFocus.current) { menuSortButton.current?.focus(); restoreMenuSortFocus.current = false; }
  }, [editingDataMenu]);
  useEffect(() => { window.scrollTo(0, 0); }, [view, selectedTaskId]);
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
      const next = run.draft, taskId = ++acquisitionSequence.current, capturedAt = new Date().toISOString(), createdAt = new Date().toISOString();
      const label = (zh: string, en: string) => locale === 'en' ? en : zh;
      setPreview(next); setRun(null);
      setHistory(current => [{ id: taskId, agent: 'collect' as const, updatedAt: Date.now(), draft: next, leadCount: Math.min(next.platforms.length, 3), time: new Date().toLocaleString(locale, { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }) }, ...current]);
      // The UI demonstration creates local sample records only, after its final stage.
      setLeads(current => {
        const sequence = current.filter(lead => lead.id.startsWith('preview-')).reduce((max, lead) => Math.max(max, Number(lead.id.split('-')[1]) || 0), 0) + 1;
        const added: WorkspaceProspect[] = acquisitionPlatforms.filter(platform => next.platforms.includes(platform.id)).slice(0, 3).map((platform, index) => ({
          id: 'preview-' + sequence + '-' + platform.id, name: label(`企业线索示例 ${index + 1}`, `Sample business lead ${index + 1}`),
          industry: { zh: summarizeAcquisitionPrompt(next.keyword, 80), en: summarizeAcquisitionPrompt(next.keyword, 80) }, region: { zh: platform.region === 'china' ? '中国国内' : '国际市场', en: platform.region === 'china' ? 'China' : 'International' },
          platform: platform.en, interest: { zh: next.marketing || '业务方向待补充', en: next.marketing || 'Business focus not specified' },
          ...demoLeadAnnotation(platform.en, next.keyword, next.focusProducts), minedAt: capturedAt, createdAt,
          status: 'new', score: 0, email: next.fields.includes('email') ? 'preview-' + sequence + '-' + index + '@example.com' : '', note: '',
          accountId: next.fields.includes('accountId') ? `demo_${platform.id}_${sequence}` : undefined,
          bio: next.fields.includes('bio') ? { zh: '企业主页介绍示例：' + summarizeAcquisitionPrompt(next.keyword, 120), en: 'Sample business profile: ' + summarizeAcquisitionPrompt(next.keyword, 120) } : undefined,
          discovery: { taskId, taskTitle: summarizeAcquisitionPrompt(next.keyword, 64), prompt: next.keyword, fields: [...next.fields], capturedAt, focusProducts: next.focusProducts?.map(product => ({ zh: product.zh, en: product.en })), execution: { ...(next.execution || defaultAcquisitionExecution) } },
        }));
        return [...added, ...current].slice(0, 64);
      });
    }, window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 0 : [500, 850, 850, 650][run.stage]);
    return () => window.clearTimeout(timer);
  }, [run, locale]);
  const visiblePlatforms = acquisitionPlatforms.filter(p => region === 'all' || p.region === region || p.region === 'both');
  const tasks: UnifiedTask[] = [...history, ...studioTasks].sort((a, b) => b.updatedAt - a.updatedAt);
  const selectedTask = tasks.find(record => record.id === selectedTaskId);
  const taskViews = ['history', 'campaigns', 'sites', 'operations'];
  const category = view === 'campaigns' ? 'marketing' : view === 'sites' ? 'website' : view === 'operations' ? 'social' : taskAgent;
  const taskTitle = (record: UnifiedTask) => record.agent === 'collect' ? record.draft.keyword : record.title;
  const taskState = (record: UnifiedTask): WorkspaceTaskStatus => record.agent === 'collect' ? 'completed' : record.status;
  const statusNames: Record<WorkspaceTaskStatus, string> = { draft: tx('草稿', 'Draft'), running: tx('演示中', 'Simulating'), paused: tx('已暂停', 'Paused'), scheduled: tx('排期已保存', 'Schedule saved'), completed: tx('演示完成', 'Demo completed') };
  const agentName = (agent: UnifiedTask['agent']) => { const item = workspaceAgents.find(value => value.key === agent)!; return locale === 'en' ? item.en : item.zh; };
  const visibleTasks = tasks.filter(record => (category === 'all' || record.agent === category) && (taskStatus === 'all' || taskState(record) === taskStatus) && `${taskTitle(record)} ${agentName(record.agent)} ${record.agent === 'collect' ? record.draft.marketing : record.parameters.map(value => value.value).join(' ')}`.toLocaleLowerCase().includes(taskSearch.trim().toLocaleLowerCase()));
  function recordStudioTask(task: StudioTaskInput) {
    const record: StudioTaskRecord = { ...task, parameters: task.parameters.map(value => ({ ...value })), id: `${task.agent}:${task.key}`, time: new Date().toLocaleString(locale, { timeZone: 'Asia/Shanghai' }), updatedAt: Date.now() };
    setStudioTasks(current => [record, ...current.filter(value => value.id !== record.id)]);
  }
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
  function restore(record: TaskRecord) {
    setRun(null);
    setKeyword(record.draft.keyword); setQuantity(record.draft.quantity); setPlatforms([...record.draft.platforms]); setFields([...record.draft.fields]);
    setExecution({ ...(record.draft.execution ?? defaultAcquisitionExecution) });
    const restoredFocus = record.draft.focusProducts ?? (record.draft.marketing ? [{ id: `restored-focus-${record.id}`, zh: record.draft.marketing, en: record.draft.marketing }] : []);
    setFocusProducts(current => [...current, ...restoredFocus.filter(product => !current.some(item => item.id === product.id))]);
    setSelectedFocusIds(restoredFocus.map(product => product.id)); cancelFocus();
    setPreview(record.draft); selectView('collect'); setAttempted(false); setTouched([]);
  }
  const headings = {
    collect: [tx('AI智能线索挖掘', 'AI lead discovery'), tx('从目标市场出发，发现值得建立联系的下一位客户。', 'Start with your market. Discover your next meaningful business connection.')],
    social: [tx('AI新媒体运营', 'AI social media'), tx('从品牌目标到内容表达，让每一次发布都有方向。', 'Connect brand goals, content and your next publishing plan.')],
    marketing: [tx('AI自动化营销', 'AI marketing'), tx('围绕目标客户，组织营销计划与每一次互动。', 'Organize campaigns and conversations around the right customers.')],
    website: [tx('AI智能建站', 'AI website builder'), tx('把企业与产品资料，变成清晰、专业的品牌网站。', 'Turn your business and products into a clear, professional website.')],
    leads: [tx('线索管理', 'Lead management'), tx('汇总来源、筛选价值，让有潜力的线索进入下一步。', 'Connect sources, review relevance and move promising leads forward.')],
    customers: [tx('客户管理', 'Customer management'), tx('统一客户资料与画像，让每一次跟进都有上下文。', 'Keep customer profiles and follow-up in one shared context.')],
    history: [tx('我的AI任务', 'My AI tasks'), tx('汇总四大智能体的任务，按类型查询配置、执行情况与详情。', 'Browse tasks from all four agents by type, settings and execution status.')],
    campaigns: [tx('我的营销', 'My campaigns'), tx('查看营销计划与任务状态，统一管理客户触达安排。', 'Review campaign plans and outreach task status.')],
    sites: [tx('我的建站', 'My websites'), tx('查看建站任务、网站预览与发布方案。', 'Review website tasks, design previews and publishing plans.')],
    operations: [tx('运营记录', 'Content records'), tx('查看内容草稿、生成记录与发布排期。', 'Review content drafts, generated copy and publishing schedules.')],
    statistics: [tx('数据统计', 'Data statistics'), tx('汇总当前会话中的任务、线索与客户数据。', 'Summarize tasks, leads and customers from this session.')],
  };
  const [heading, description] = headings[view];
  const dataMenuItems: DataMenuItem[] = [
    { view: 'leads', label: tx('线索管理', 'Lead management'), count: leads.length, icon: <CircleStackIcon className="ag-icon" aria-hidden="true" /> },
    { view: 'customers', label: tx('客户管理', 'Customer management'), count: customers.length, icon: <UserGroupIcon className="ag-icon" aria-hidden="true" /> },
    { view: 'history', label: tx('我的AI任务', 'My AI tasks'), count: tasks.length, icon: <ClockIcon className="ag-icon" aria-hidden="true" /> },
    { view: 'campaigns', label: tx('我的营销', 'My campaigns'), count: studioTasks.filter(task => task.agent === 'marketing').length, icon: <MegaphoneIcon className="ag-icon" aria-hidden="true" /> },
    { view: 'sites', label: tx('我的建站', 'My websites'), count: studioTasks.filter(task => task.agent === 'website').length, icon: <GlobeAltIcon className="ag-icon" aria-hidden="true" /> },
    { view: 'operations', label: tx('运营记录', 'Content records'), count: studioTasks.filter(task => task.agent === 'social').length, icon: <DocumentTextIcon className="ag-icon" aria-hidden="true" /> },
    { view: 'statistics', label: tx('数据统计', 'Data statistics'), count: tasks.length, icon: <ChartBarIcon className="ag-icon" aria-hidden="true" /> },
  ];
  const sortedDataMenu = dataMenuOrder.map(key => dataMenuItems.find(item => item.view === key)!);
  const draggedMenuItem = dataMenuItems.find(item => item.view === menuDragPreview?.key);
  function cancelMenuDrag() {
    const drag = menuDrag.current; menuDrag.current = null; setMenuDragPreview(null);
    if (drag?.element.hasPointerCapture?.(drag.pointerId)) drag.element.releasePointerCapture(drag.pointerId);
  }
  function startMenuSort() { menuSortSnapshot.current = [...dataMenuOrder]; setEditingDataMenu(true); setMenuSortMessage(tx('已进入排序模式。拖动菜单，或使用方向键调整位置。', 'Sort mode. Drag a menu item or use the arrow keys to move it.')); }
  function finishMenuSort(save: boolean, restoreFocus = true) { cancelMenuDrag(); if (!save) setDataMenuOrder([...menuSortSnapshot.current]); restoreMenuSortFocus.current = restoreFocus; setEditingDataMenu(false); setMenuSortMessage(save ? tx('菜单顺序已更新，在本次页面中保留。', 'Menu order updated for this page session.') : tx('已取消排序，恢复调整前的顺序。', 'Sorting canceled. The previous order is restored.')); }
  function moveMenuItem(source: WorkspaceDataView, target: WorkspaceDataView) {
    const next = reorderWorkspaceDataMenu(dataMenuOrder, source, target); setDataMenuOrder(next);
    const label = dataMenuItems.find(item => item.view === source)!.label;
    setMenuSortMessage(tx(`${label}已移到第${next.indexOf(source) + 1}位，共${next.length}项。`, `${label} moved to position ${next.indexOf(source) + 1} of ${next.length}.`));
  }
  function startMenuDrag(event: PointerEvent<HTMLButtonElement>, key: WorkspaceDataView) {
    if (!editingDataMenu || event.button !== 0 || event.isPrimary === false || menuDrag.current) return;
    const rect = event.currentTarget.getBoundingClientRect();
    menuDrag.current = { pointerId: event.pointerId, key, element: event.currentTarget, startX: event.clientX, startY: event.clientY, offsetX: event.clientX - rect.left, offsetY: event.clientY - rect.top, width: rect.width, height: rect.height, moved: false, target: key };
    event.currentTarget.setPointerCapture(event.pointerId);
  }
  function moveMenuDrag(event: PointerEvent<HTMLButtonElement>) {
    const drag = menuDrag.current; if (!drag || drag.pointerId !== event.pointerId) return;
    if (!drag.moved && Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < 5) return;
    drag.moved = true; event.preventDefault();
    const nav = drag.element.parentElement;
    const target = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLButtonElement>('button[data-data-menu-key]');
    const targetKey = target?.dataset.dataMenuKey as WorkspaceDataView | undefined;
    drag.target = target && nav?.contains(target) && targetKey && dataMenuOrder.includes(targetKey) ? targetKey : null;
    if (nav) { const rect = nav.getBoundingClientRect(); if (event.clientY < rect.top + 24) nav.scrollTop -= 12; else if (event.clientY > rect.bottom - 24) nav.scrollTop += 12; }
    setMenuDragPreview({ key: drag.key, target: drag.target, left: event.clientX - drag.offsetX, top: event.clientY - drag.offsetY, width: drag.width, height: drag.height });
  }
  function endMenuDrag(event: PointerEvent<HTMLButtonElement>, canceled = false) {
    const drag = menuDrag.current; if (!drag || drag.pointerId !== event.pointerId) return;
    if (!canceled && drag.moved) moveMenuDrag(event);
    cancelMenuDrag();
    if (!canceled && drag.moved && drag.target) moveMenuItem(drag.key, drag.target);
    else if (drag.moved) setMenuSortMessage(tx('拖动已取消，菜单顺序保持原样。', 'Drag canceled. Menu order is unchanged.'));
  }
  function menuSortKey(event: KeyboardEvent<HTMLButtonElement>, key: WorkspaceDataView) {
    if (!editingDataMenu) return;
    if (event.key === 'Escape') { event.preventDefault(); if (menuDrag.current) cancelMenuDrag(); else finishMenuSort(false); return; }
    if (menuDrag.current) return;
    const index = dataMenuOrder.indexOf(key), offsets: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -2, ArrowDown: 2 };
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? dataMenuOrder.length - 1 : event.key in offsets ? index + offsets[event.key] : -1;
    if (!(event.key in offsets) && event.key !== 'Home' && event.key !== 'End') return;
    event.preventDefault(); if (next >= 0 && next < dataMenuOrder.length) moveMenuItem(key, dataMenuOrder[next]);
  }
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
        <div className="ag-data-sort-toolbar"><span>{editingDataMenu ? tx('拖动调整位置', 'Drag to reorder') : tx('自定义菜单顺序', 'Arrange your menu')}</span><div>{editingDataMenu ? <><button type="button" onClick={() => { cancelMenuDrag(); setDataMenuOrder([...workspaceDataMenuOrder]); setMenuSortMessage(tx('已恢复默认顺序，点击完成应用。', 'Default order restored. Select Done to apply.')); }}>{tx('恢复默认', 'Reset')}</button><button type="button" onClick={() => finishMenuSort(false)}>{tx('取消', 'Cancel')}</button><button type="button" className="ag-sort-done" onClick={() => finishMenuSort(true)}><CheckIcon aria-hidden="true" />{tx('完成', 'Done')}</button></> : <button type="button" ref={menuSortButton} onClick={startMenuSort}><AdjustmentsHorizontalIcon aria-hidden="true" />{tx('调整顺序', 'Reorder')}</button>}</div></div>
        {editingDataMenu && <p className="ag-data-sort-help" id={`${id}-menu-sort-help`}>{tx('拖动菜单卡片，或聚焦后使用方向键调整；Esc 取消。', 'Drag a card or focus it and use arrow keys. Esc cancels.')}</p>}
        <span className="ag-data-sort-status" role="status" aria-live="polite" aria-atomic="true">{menuSortMessage}</span>
        <nav className="ag-data-nav" ref={dataMenuNav} aria-label={tx('获客数据', 'Lead data')} data-editing={editingDataMenu}>
          {sortedDataMenu.map(item => <button type="button" key={item.view} data-data-menu-key={item.view} data-dragging={menuDragPreview?.key === item.view} data-drop-target={menuDragPreview?.target === item.view && menuDragPreview.key !== item.view} aria-label={item.label} aria-current={view === item.view ? 'page' : undefined} aria-describedby={editingDataMenu ? `${id}-menu-sort-help` : undefined} aria-roledescription={editingDataMenu ? tx('可排序菜单项', 'Sortable menu item') : undefined} onClick={() => { if (!editingDataMenu) selectView(item.view); }} onPointerDown={event => startMenuDrag(event, item.view)} onPointerMove={moveMenuDrag} onPointerUp={event => endMenuDrag(event)} onPointerCancel={event => endMenuDrag(event, true)} onLostPointerCapture={event => endMenuDrag(event, true)} onKeyDown={event => menuSortKey(event, item.view)}>
            {editingDataMenu && <span className="ag-data-menu-grip" aria-hidden="true"><svg viewBox="0 0 10 18" width={10} height={18} fill="currentColor"><circle cx="2" cy="4" r="1.3"/><circle cx="8" cy="4" r="1.3"/><circle cx="2" cy="9" r="1.3"/><circle cx="8" cy="9" r="1.3"/><circle cx="2" cy="14" r="1.3"/><circle cx="8" cy="14" r="1.3"/></svg></span>}
            <span className="ag-data-menu-icon">{item.icon}</span><span className="ag-data-menu-label">{item.label}</span><small>{item.count}</small>
          </button>)}
        </nav>
      </div>
      <div className="ag-sidebar-footer"><a href="/ai-leads"><WorkspaceIcon name="back" />{tx('返回产品介绍', 'Product overview')}</a></div>
    </aside>
    {menuDragPreview && draggedMenuItem && <div className="ag-data-drag-preview" aria-hidden="true" style={{ left: menuDragPreview.left, top: menuDragPreview.top, width: menuDragPreview.width, height: menuDragPreview.height }}><span className="ag-data-menu-icon">{draggedMenuItem.icon}</span><strong>{draggedMenuItem.label}</strong><small>{draggedMenuItem.count}</small></div>}
    <main className="al-workspace-main ag-main" id={`${id}-workspace`} data-workspace-view={view}>
      {view === 'collect' && <AcquisitionFlow draft={draft} preview={preview} stage={run?.stage ?? null} activeStep={configurationStep} locale={locale} onStop={() => setRun(null)} onOpenTasks={() => selectView('history')} issues={stepIssues} flowId={`${id}-flow`} />}
      <div className="ag-workspace-intro"><header className="al-workspace-heading ag-workspace-heading"><div><span className="ag-eyebrow">{sidebarSection === 'data' ? 'PLATFORM DATA' : 'AGENT WORKSPACE'}</span><h1>{heading}</h1>{view !== 'leads' && <p>{description}</p>}</div><span className="ag-badge ag-preview-badge">{tx('交互设计预览', 'Interactive prototype')}</span></header>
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
      {taskViews.includes(view) && !selectedTask && <section className="al-panel al-history" aria-labelledby={`${id}-tasks-title`}>
        <header className="al-panel-header"><span><ClockIcon /><h2 id={`${id}-tasks-title`}>{view === 'history' ? tx('任务记录列表', 'Task records') : heading}</h2></span><div className="al-task-actions"><small>{visibleTasks.length} / {tasks.filter(task => category === 'all' || task.agent === category).length}</small><button type="button" className="al-table-action" onClick={() => selectView(view === 'campaigns' ? 'marketing' : view === 'sites' ? 'website' : view === 'operations' ? 'social' : 'collect')}>{view === 'history' ? tx('创建AI挖掘任务', 'Create AI discovery task') : tx('打开智能体', 'Open agent')}<ArrowRightIcon /></button></div></header>
        <p className="al-history-note">{tx('这里汇总四大智能体的任务配置与执行情况，获得的线索统一进入线索管理。仅本次会话保留，刷新后清空。', 'Task settings and status from all four agents are kept here. Discovered leads go to Lead management. Session only; cleared on reload.')}</p>
        <div className="al-task-filters"><label><MagnifyingGlassIcon aria-hidden="true" /><input aria-label={tx('搜索AI任务', 'Search AI tasks')} maxLength={200} value={taskSearch} onChange={event => setTaskSearch(event.target.value)} placeholder={tx('搜索任务名称、关键词或配置', 'Search task names, keywords or settings')} /></label>
          {view === 'history' && <select name="taskAgent" aria-label={tx('筛选智能体类型', 'Filter agent type')} value={taskAgent} onChange={event => setTaskAgent(event.target.value)}><option value="all">{tx('全部智能体', 'All agents')}</option>{workspaceAgents.map(agent => <option key={agent.key} value={agent.key}>{locale === 'en' ? agent.en : agent.zh}</option>)}</select>}
          <select name="taskStatus" aria-label={tx('筛选任务状态', 'Filter task status')} value={taskStatus} onChange={event => setTaskStatus(event.target.value)}><option value="all">{tx('全部状态', 'All statuses')}</option>{Object.entries(statusNames).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
          <button type="button" className="al-table-action" onClick={() => { setTaskAgent('all'); setTaskStatus('all'); setTaskSearch(''); }}>{tx('重置筛选', 'Reset filters')}</button>
        </div>
        {visibleTasks.length ? <div>{visibleTasks.map(record => <article key={record.id} data-task-id={record.id} data-task-agent={record.agent}><span className="al-history-index">{record.agent === 'collect' ? String(record.id).padStart(2, '0') : <WorkspaceIcon name={record.agent === 'social' ? 'content' : record.agent === 'marketing' ? 'marketing' : 'website'} />}</span><div><h3>{summarizeAcquisitionPrompt(taskTitle(record))}</h3><p>{agentName(record.agent)} · {record.time} · {record.agent === 'collect' ? `${record.draft.platforms.length} ${tx('个平台', 'platforms')} · ${record.draft.quantity} ${tx('条 / 次', 'leads per collection')} · ${acquisitionExecutionSummary(record.draft.execution, locale)}` : record.parameters.slice(0, 2).map(value => value.value).join(' · ')}</p></div><span className="al-mode-badge">{statusNames[taskState(record)]}</span><div className="al-history-actions"><button type="button" className="al-table-action" onClick={() => setSelectedTaskId(record.id)}>{tx('查看详情', 'View details')}</button><button type="button" className="al-table-action" onClick={() => record.agent === 'collect' ? restore(record) : selectView(record.agent)}>{record.agent === 'collect' ? tx('载入策略', 'Load strategy') : tx('打开智能体', 'Open agent')}<ArrowRightIcon /></button></div></article>)}</div> : <div className="al-empty"><ClockIcon /><h3>{tasks.length ? tx('没有匹配的任务', 'No matching tasks') : tx('还没有AI任务', 'No AI tasks yet')}</h3><p>{tx('创建或保存任意智能体任务后，可在这里分类查询并查看详情。', 'Create or save a task in any agent, then browse it here by type and open its details.')}</p></div>}
      </section>}
      {taskViews.includes(view) && selectedTask?.agent === 'collect' && <section className="al-panel al-task-detail" aria-labelledby={`${id}-task-detail-title`}>
        <header className="al-panel-header"><span><ClockIcon /><h2 id={`${id}-task-detail-title`}>{tx('任务详情', 'Task details')}</h2></span><button type="button" className="al-table-action" onClick={() => setSelectedTaskId(null)}>{tx('返回任务记录', 'Back to task records')}</button></header>
        <dl className="al-task-detail-grid">
          <div><dt>{tx('任务编号', 'Task ID')}</dt><dd>#{String(selectedTask.id).padStart(2, '0')}</dd></div>
          <div><dt>{tx('执行状态', 'Execution status')}</dt><dd><span className="al-mode-badge">{tx('演示完成', 'Demo completed')}</span></dd></div>
          <div><dt>{tx('完成时间（北京时间）', 'Completed at (UTC+8)')}</dt><dd>{selectedTask.time}</dd></div>
          <div><dt>{tx('本次线索数量', 'Leads from this run')}</dt><dd>{selectedTask.leadCount} {tx('条演示线索', 'sample leads')}</dd></div>
          <div className="al-task-prompt"><dt>{tx('AI挖掘-关键词配置', 'AI discovery keyword settings')}</dt><dd>{selectedTask.draft.keyword}</dd></div>
          <div><dt>{tx('线索挖掘-来源配置', 'Lead discovery source settings')}</dt><dd className="al-task-tags">{acquisitionPlatforms.filter(platform => selectedTask.draft.platforms.includes(platform.id)).map(platform => <span key={platform.id}><img src={platform.logo} alt="" width={18} height={18} />{locale === 'en' ? platform.en : platform.zh}</span>)}</dd></div>
          <div><dt>{tx('线索挖掘-精度配置', 'Lead precision settings')}</dt><dd className="al-task-tags">{acquisitionFields.filter(field => selectedTask.draft.fields.includes(field.id)).map(field => <span key={field.id}>{locale === 'en' ? field.en : field.zh}</span>)}</dd></div>
          <div><dt>{tx('挖掘筛选条件', 'Discovery filters')}</dt><dd>{selectedTask.draft.focusProducts?.length ? selectedTask.draft.focusProducts.map(product => locale === 'en' ? product.en : product.zh).join(' / ') : selectedTask.draft.marketing || tx('未设置', 'Not specified')}</dd></div>
          <div><dt>{tx('每次采集数量', 'Leads per collection')}</dt><dd>{selectedTask.draft.quantity} {tx('条', 'leads')}</dd></div>
          <div className="al-task-execution"><dt>{tx('执行策略', 'Execution strategy')}</dt><dd>{acquisitionExecutionSummary(selectedTask.draft.execution, locale)}</dd></div>
        </dl>
        <footer className="al-task-detail-actions"><p>{tx('当前为前端执行演示，线索为示例数据；任务和变更仅在本次会话保留。', 'This is a frontend execution demo with sample leads. Tasks and changes last for this session only.')}</p><div><button type="button" className="al-table-action" onClick={() => restore(selectedTask)}>{tx('载入策略', 'Load strategy')}</button><button type="button" className="al-primary" onClick={() => selectView('leads')}>{tx('查看线索管理', 'Open Lead management')}<ArrowRightIcon /></button></div></footer>
      </section>}
      {taskViews.includes(view) && selectedTask && selectedTask.agent !== 'collect' && <section className="al-panel al-task-detail" aria-labelledby={`${id}-studio-task-title`}>
        <header className="al-panel-header"><span><ClockIcon /><h2 id={`${id}-studio-task-title`}>{tx('任务详情', 'Task details')}</h2></span><button type="button" className="al-table-action" onClick={() => setSelectedTaskId(null)}>{tx('返回任务记录', 'Back to task records')}</button></header>
        <dl className="al-task-detail-grid"><div><dt>{tx('任务名称', 'Task name')}</dt><dd>{selectedTask.title}</dd></div><div><dt>{tx('所属智能体', 'Agent')}</dt><dd>{agentName(selectedTask.agent)}</dd></div><div><dt>{tx('任务状态', 'Task status')}</dt><dd>{statusNames[selectedTask.status]}</dd></div><div><dt>{tx('最近更新（北京时间）', 'Updated at (UTC+8)')}</dt><dd>{selectedTask.time}</dd></div>
          {selectedTask.parameters.map((parameter, index) => <div key={index}><dt>{locale === 'en' ? parameter.en : parameter.zh}</dt><dd>{parameter.value || tx('未填写', 'Not specified')}</dd></div>)}
          {selectedTask.output && <div className="al-task-prompt"><dt>{tx('内容与执行资料', 'Content and execution context')}</dt><dd>{selectedTask.output}</dd></div>}
        </dl>
        {selectedTask.websiteHtml && <div className="al-task-site-preview"><h3>{tx('网站设计预览', 'Website design preview')}</h3><iframe title={tx('任务网站预览', 'Task website preview')} sandbox="" srcDoc={selectedTask.websiteHtml} /></div>}
        <footer className="al-task-detail-actions"><p>{tx('任务和内容仅在本次会话保留，未向平台发送消息、发布内容或部署网站。', 'Tasks and content last for this session only. No messages, posts or websites are published.')}</p><button type="button" className="al-primary" onClick={() => selectView(selectedTask.agent)}>{tx('打开智能体', 'Open agent')}<ArrowRightIcon /></button></footer>
      </section>}
      {view === 'statistics' && <div className="al-task-statistics">
        <WorkspaceStats items={[{ label: tx('AI任务总数', 'AI tasks'), value: tasks.length, detail: tx('四大智能体任务汇总', 'Across all four agents') }, { label: tx('线索总数', 'Leads'), value: leads.length, detail: tx('来自线索管理', 'From Lead management') }, { label: tx('客户总数', 'Customers'), value: customers.length, detail: tx('来自客户管理', 'From Customer management') }]} />
        <section className="al-panel"><header className="al-panel-header"><span><ChartBarIcon /><h2>{tx('智能体任务分布', 'Tasks by agent')}</h2></span><small>{tx('本次会话', 'This session')}</small></header><div className="al-agent-stat-grid">{workspaceAgents.map(agent => { const count = tasks.filter(task => task.agent === agent.key).length; return <article key={agent.key}><h3>{agentName(agent.key)}</h3><strong>{count}</strong><meter aria-label={agentName(agent.key)} min={0} max={Math.max(1, tasks.length)} value={count} /><button type="button" className="al-table-action" onClick={() => { selectView('history'); setTaskAgent(agent.key); setTaskStatus('all'); setTaskSearch(''); }}>{tx('查看任务', 'View tasks')}<ArrowRightIcon /></button></article>; })}</div></section>
        <section className="al-panel"><header className="al-panel-header"><span><ClockIcon /><h2>{tx('任务状态汇总', 'Tasks by status')}</h2></span></header><dl className="al-task-status-totals">{Object.entries(statusNames).map(([value, label]) => <div key={value}><dt>{label}</dt><dd>{tasks.filter(task => taskState(task) === value).length}</dd></div>)}</dl><p className="al-history-note">{tx('以上为前端会话记录统计，不包含真实采集量、发送量或经营收益。', 'These totals describe frontend session records, without live collection, message delivery or revenue.')}</p></section>
      </div>}
      <div hidden={view !== 'social'}><WorkspaceSocialPanel onTask={recordStudioTask} /></div>
      <div hidden={view !== 'marketing'}><WorkspaceMarketingPanel customers={customers} onTask={recordStudioTask} /></div>
      <div hidden={view !== 'website'}><WorkspaceWebsitePanel onTask={recordStudioTask} /></div>
      <div hidden={view !== 'leads'}><WorkspaceDataPanel kind="leads" records={leads} onUpdate={updateLead} onConvert={convertToCustomer} onOpenTask={taskId => { selectView('history'); setSelectedTaskId(taskId); }} /></div>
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
