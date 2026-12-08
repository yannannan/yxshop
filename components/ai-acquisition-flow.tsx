import { acquisitionDraftIssues, acquisitionExecutionSummary, summarizeAcquisitionPrompt, type AcquisitionDraft } from '../lib/ai-leads-design';

export function AcquisitionFlow({ draft, preview, stage, activeStep, locale, onStop, onOpenTasks, flowId, issues = [] }: {
  draft: AcquisitionDraft; preview: AcquisitionDraft | null; stage: number | null; activeStep: number;
  locale: string; onStop: () => void; onOpenTasks: () => void; flowId: string; issues?: string[];
}) {
  const tx = (zh: string, en: string) => locale === 'en' ? en : zh;
  const complete = stage === null && preview !== null && JSON.stringify(preview) === JSON.stringify({ ...draft, keyword: draft.keyword.trim() });
  const running = stage !== null;
  const validation = acquisitionDraftIssues(draft);
  const ready = [!validation.keyword && !validation.quantity, !validation.platforms && !validation.marketing, !validation.fields, !validation.execution && !validation.startTime && !validation.endTime];
  const required = ready.filter(Boolean).length;
  const progress = complete ? 100 : running ? (stage + 1) * 25 : (activeStep + 1) * 25;
  const titles = [tx('AI挖掘-关键词配置', 'AI discovery keyword settings'), tx('线索挖掘-来源配置', 'Lead discovery source settings'), tx('线索挖掘-精度配置', 'Lead precision settings'), tx('执行策略', 'Execution strategy')];
  const details = [
    summarizeAcquisitionPrompt(draft.keyword) || tx('填写挖掘提示词，定义你的目标客户', 'Describe your target with a discovery prompt'),
    tx(`已选 ${draft.platforms.length} 个平台 · 每次 ${draft.quantity} 条`, `${draft.platforms.length} platforms · ${draft.quantity} leads per run`),
    tx(`已选 ${draft.fields.length} 个展示字段`, `${draft.fields.length} data fields selected`),
    acquisitionExecutionSummary(draft.execution, locale),
  ];
  const actions = [tx('正在确认提示词与目标条件', 'Checking your prompt and criteria'), tx('正在演示平台检索与筛选配置', 'Simulating platform discovery and filtering'), tx('正在整理线索精度与展示字段', 'Organizing lead precision and data fields'), tx('正在演示方案保存与执行策略', 'Simulating plan saving and execution strategy')];
  const status = running ? actions[stage] : complete ? tx('方案已记录，执行演示完成', 'Plan recorded; execution demo complete') : tx(`当前查看：${titles[activeStep]} · ${required}/4 项必填已就绪`, `Viewing: ${titles[activeStep]} · ${required}/4 required items ready`);
  return <aside className="al-acquisition-flow al-flow-floating" aria-labelledby={flowId} data-flow-state={running ? 'running' : complete ? 'complete' : 'configuring'}>
    <header className="al-flow-header"><h2 id={flowId}>{tx('操作流程进度', 'Operation progress')}</h2>
      <p className="al-flow-status" role="status" aria-atomic="true">{status}</p>
      {running ? <button type="button" className="al-flow-action" onClick={onStop}>{tx('停止演示', 'Stop demo')}</button> : complete ? <button type="button" className="al-flow-action" onClick={onOpenTasks}>{tx('查看任务记录', 'View task records')}<span aria-hidden="true">→</span></button> : null}
    </header>
    <ol className="al-flow-steps" tabIndex={0} aria-label={tx('获客流程步骤，可横向滚动查看', 'Prospecting steps; scroll horizontally to view')}>{titles.map((title, index) => {
        const current = running ? index === stage : index === activeStep;
        const state = !running && issues[index] ? 'invalid' : complete || running && index < stage ? 'done' : running && index === stage ? 'running' : !running && current ? 'active' : !running && ready[index] ? 'ready' : 'pending';
        const detail = issues[index] || (running && index === stage ? actions[index] : details[index]);
        return <li key={index} data-step-state={state} data-has-error={Boolean(issues[index])} aria-current={current ? 'step' : undefined}>
          <span className="al-flow-node" aria-hidden="true">{state === 'done' ? '✓' : String(index + 1).padStart(2, '0')}</span>
          <div className="al-flow-step-copy"><div><h3>{title}</h3><span>{state === 'invalid' ? current ? tx('当前 · 需完善', 'Viewing · Check') : tx('需完善', 'Check input') : state === 'running' ? tx('演示中', 'Running') : current ? tx('当前查看', 'Viewing') : state === 'done' ? tx('完成', 'Done') : state === 'ready' ? tx('已就绪', 'Ready') : tx('待执行', 'Pending')}</span></div><p title={detail}>{detail}</p></div>
        </li>;
      })}</ol>
    <div className="al-flow-progress" role="progressbar" aria-label={running || complete ? tx('演示进度', 'Demo progress') : tx('页面浏览进度', 'Page reading progress')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress)} aria-valuetext={status}><span style={{ width: progress + '%' }} /></div>
  </aside>;
}
