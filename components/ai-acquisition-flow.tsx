import type { AcquisitionDraft } from '../lib/ai-leads-design';

export function AcquisitionFlow({ draft, preview, stage, activeStep, locale, onStop, resultsId }: {
  draft: AcquisitionDraft; preview: AcquisitionDraft | null; stage: number | null; activeStep: number;
  locale: string; onStop: () => void; resultsId: string;
}) {
  const tx = (zh: string, en: string) => locale === 'en' ? en : zh;
  const complete = stage === null && preview !== null && JSON.stringify(preview) === JSON.stringify({ ...draft, keyword: draft.keyword.trim() });
  const running = stage !== null;
  const ready = [Boolean(draft.keyword.trim()), draft.platforms.length > 0, Boolean(draft.marketing), draft.fields.length > 0];
  const required = [ready[0], ready[1], ready[3]].filter(Boolean).length;
  const progress = complete ? 100 : running ? (stage + 1) * 20 : required / 3 * 100;
  const titles = [tx('目标理解', 'Understand target'), tx('平台检索', 'Platform discovery'), tx('意向分析', 'Relevance analysis'), tx('线索整理', 'Structure leads'), tx('结果预览', 'Review samples')];
  const details = [
    draft.keyword.trim() || tx('填写关键词，定义你的目标客户', 'Enter a keyword to define your target'),
    tx(`已选 ${draft.platforms.length} 个平台 · 每次 ${draft.quantity} 条`, `${draft.platforms.length} platforms · ${draft.quantity} leads per run`),
    draft.marketing || tx('可选：补充行业与合作方向', 'Optional: add an industry or partnership focus'),
    tx(`已选 ${draft.fields.length} 个展示字段`, `${draft.fields.length} data fields selected`),
    complete ? tx('示例已就绪，可查看并分类', 'Samples are ready to review and categorize') : tx('预览后生成最多 3 条示例', 'Preview up to 3 illustrative leads'),
  ];
  const actions = [tx('正在确认关键词与目标条件', 'Checking your keyword and criteria'), tx('正在演示跨平台检索路径', 'Simulating platform discovery'), tx('正在演示业务相关性分析', 'Simulating relevance analysis'), tx('正在整理所选字段与示例线索', 'Organizing fields and sample leads')];
  const status = running ? actions[stage] : complete ? tx('方案预览完成', 'Plan preview complete') : tx(`配置准备 · ${required}/3 项必填已就绪`, `Setup · ${required}/3 required items ready`);
  return <aside className="al-acquisition-flow al-flow-floating" aria-labelledby={resultsId + '-flow'} data-flow-state={running ? 'running' : complete ? 'complete' : 'configuring'}>
    <header className="al-flow-header"><div className="al-flow-brand"><div className="al-flow-core" aria-hidden="true"><i /><b>AI</b></div><div><small>AI WORKFLOW <span className="al-flow-demo" title={tx('流程演示，不连接平台、不调用 AI 模型、不扣积分', 'Simulation only. No platform access, AI model calls or point charges')}>{tx('演示', 'Demo')}</span></small><h2 id={resultsId + '-flow'}>{tx('AI获客执行流程', 'AI prospecting workflow')}</h2></div></div>
      <p className="al-flow-status" role="status" aria-atomic="true">{status}</p>
      {running ? <button type="button" className="al-flow-action" onClick={onStop}>{tx('停止演示', 'Stop demo')}</button> : complete ? <a className="al-flow-action" href={'#' + resultsId}>{tx('查看示例线索', 'View sample leads')}<span aria-hidden="true">↓</span></a> : null}
    </header>
    <ol className="al-flow-steps" tabIndex={0} aria-label={tx('获客流程步骤，可横向滚动查看', 'Prospecting steps; scroll horizontally to view')}>{titles.map((title, index) => {
        const state = complete || running && index < stage ? 'done' : running && index === stage ? 'running' : !running && index === activeStep ? 'active' : !running && ready[index] ? 'ready' : 'pending';
        const detail = running && index === stage ? actions[index] : details[index];
        return <li key={index} data-step-state={state} aria-current={state === 'running' || state === 'active' ? 'step' : undefined}>
          <span className="al-flow-node" aria-hidden="true">{state === 'done' ? '✓' : String(index + 1).padStart(2, '0')}</span>
          <div className="al-flow-step-copy"><div><h3>{title}</h3><span>{state === 'done' ? tx('完成', 'Done') : state === 'running' ? tx('演示中', 'Running') : state === 'active' ? tx('配置中', 'Editing') : state === 'ready' ? tx('已就绪', 'Ready') : tx('待执行', 'Pending')}</span></div><p title={detail}>{detail}</p></div>
        </li>;
      })}</ol>
    <div className="al-flow-progress" role="progressbar" aria-label={running || complete ? tx('演示进度', 'Demo progress') : tx('必填配置准备进度', 'Required setup readiness')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress)} aria-valuetext={status}><span style={{ width: progress + '%' }} /></div>
  </aside>;
}
