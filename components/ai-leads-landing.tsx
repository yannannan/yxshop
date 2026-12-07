'use client';
/* eslint-disable @next/next/no-img-element -- Real screenshots and brand assets ship locally. */
import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { useI18n } from './language-provider';
import { acquisitionPlatforms } from '../lib/ai-leads-design';
import { aiLeadsWorkspacePath } from '../lib/ai-leads-navigation';
import { AccountSignInDialog } from './account-sign-in-dialog';
import { useSiteStyle } from './site-style-context';
import { previewHref } from '../lib/site-style';

function WorkspaceImage({ name, alt, priority = false, carousel = false }: { name: string; alt: string; priority?: boolean; carousel?: boolean }) {
  const { locale } = useI18n();
  const base = '/media/ai-leads/workspace/' + name + '-' + (locale === 'en' ? 'en' : 'zh');
  const revision = '?v=20261203';
  return <img className="al-workspace-capture" src={base + '.webp' + revision} srcSet={base + '-small.webp' + revision + ' 720w, ' + base + '.webp' + revision + ' 1030w'}
    sizes="(max-width:720px) calc(100vw - 48px), (max-width:1100px) 80vw, 50vw" width={1030} height={630}
    alt={alt} loading={priority || carousel ? 'eager' : 'lazy'} decoding="async" fetchPriority={priority ? 'high' : carousel ? 'low' : undefined} />;
}

export function AiLeadsLanding({ loginTarget }: { loginTarget?: string } = {}) {
  const { locale } = useI18n();
  const { preview } = useSiteStyle();
  const workspaceHref = (path: string) => previewHref(path, preview, 'https://workspace.invalid');
  const [region, setRegion] = useState('all'), [slide, setSlide] = useState(0);
  const [playing, setPlaying] = useState(true), [hovered, setHovered] = useState(false), [focused, setFocused] = useState(false);
  const tx = (zh: string, en: string) => locale === 'en' ? en : zh;
  const [signInTarget, setSignInTarget] = useState<string | null>(aiLeadsWorkspacePath(loginTarget) || null);
  const [accessError, setAccessError] = useState(''), [checking, setChecking] = useState(false);
  const accessRequest = useRef<AbortController | null>(null);
  useEffect(() => () => { accessRequest.current?.abort(); }, []);
  async function openWorkspace(event: MouseEvent<HTMLAnchorElement>) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (accessRequest.current) return;
    const target = aiLeadsWorkspacePath(event.currentTarget.getAttribute('href')) || '/ai-leads/workspace';
    const controller = new AbortController(); accessRequest.current = controller;
    setChecking(true); setAccessError('');
    try {
      const response = await fetch('/api/auth/session', { cache: 'no-store', credentials: 'same-origin', signal: controller.signal });
      if (!response.ok) throw new Error();
      const session = await response.json() as { authenticated?: boolean };
      if (session.authenticated === true) window.location.assign(target);
      else if (session.authenticated === false) setSignInTarget(target);
      else throw new Error();
    } catch {
      if (!controller.signal.aborted) setAccessError(tx('登录状态读取失败，请再次点击重试。', 'Could not check your sign-in status. Please try again.'));
    } finally { accessRequest.current = null; if (!controller.signal.aborted) setChecking(false); }
  }
  const scenes = [
    { image: 'prospecting', label: tx('线索挖掘', 'Prospecting'), title: tx('AI自动挖掘客户线索', 'AI-powered lead discovery'), detail: tx('关键词、市场与平台条件，集中配置你的获客方向。', 'Define keywords, markets and platforms in one prospecting workspace.') },
    { image: 'social', label: tx('新媒体运营', 'Social media'), title: tx('AI自动新媒体运营', 'AI social media operations'), detail: tx('从选题、内容到发布排期，统一规划品牌账号运营。', 'Coordinate ideas, content and publishing plans for your brand accounts.') },
    { image: 'marketing', label: tx('自动化营销', 'Marketing'), title: tx('AI自动化营销编排', 'AI marketing orchestration'), detail: tx('围绕客户与目标，规划Email、社媒互动和后续触达。', 'Plan email campaigns, social conversations and customer follow-up.') },
    { image: 'website', label: tx('智能建站', 'Websites'), title: tx('AI智能建站', 'AI website builder'), detail: tx('从企业资料到多语言品牌网站，让流量有清晰的承接入口。', 'Turn business context into multilingual brand sites and conversion pages.') },
    { image: 'customers', label: tx('客户画像', 'Profiles'), title: tx('完整客户画像与统一管理', 'Customer profiles in one shared view'), detail: tx('连接客户资料、来源、意向与跟进记录，让协作有据可循。', 'Connect customer context, sources, interests and follow-up history.') },
  ];
  const agents = [
    { key: 'collect', avatar: 'market-advisor', title: tx('AI自动线索挖掘', 'AI lead discovery'), description: tx('从行业关键词发现目标客户，分析相关性，归集有价值的线索。', 'Discover relevant prospects from industry keywords and organize qualified leads.'), points: tx('关键词检索 · 精度筛选 · 线索归集', 'Keyword search · Qualification · Lead capture'), cta: tx('进入获客工作台', 'Open prospecting') },
    { key: 'social', avatar: 'content-strategist', title: tx('AI自动新媒体运营', 'AI social media operations'), description: tx('围绕品牌目标制定选题、生成内容，安排多平台账号运营计划。', 'Plan topics, draft content and coordinate your brand’s multi-platform accounts.'), points: tx('选题策划 · 内容创作 · 发布排期', 'Content strategy · Creation · Scheduling'), cta: tx('查看运营工作台', 'Explore social media') },
    { key: 'marketing', avatar: 'campaign-advisor', title: tx('AI自动化营销', 'AI marketing automation'), description: tx('规划AI Email、AI电话与社媒账号互动，把精准触达和持续跟进串起来。', 'Plan AI email, AI calling and social account workflows for targeted outreach and follow-up.'), points: tx('Email营销 · AI电话 · 账号互动', 'Email campaigns · AI calling · Social outreach'), cta: tx('查看营销工作台', 'Explore marketing') },
    { key: 'website', avatar: 'website-architect', title: tx('AI智能建站', 'AI website builder'), description: tx('理解企业、产品与客户，规划多语言官网及获客落地页。', 'Plan multilingual websites and landing pages around your business and customers.'), points: tx('品牌官网 · 多语言 · 线索承接', 'Brand websites · Languages · Conversion'), cta: tx('查看建站工作台', 'Explore website building') },
  ];
  const markets = [
    { key: 'global', title: tx('国际海外获客', 'International prospecting'), detail: tx('面向海外采购商、品牌与企业，发现跨境业务机会。', 'Discover overseas buyers, brands and businesses for cross-border growth.'), platforms: ['facebook', 'linkedin', 'instagram'] },
    { key: 'china', title: tx('中国国内获客', 'Prospecting in China'), detail: tx('聚焦国内商家、内容账号与产业链，找到匹配的客户。', 'Find relevant businesses, content accounts and supply-chain opportunities in China.'), platforms: ['douyin', 'taobao', 'jd'] },
    { key: 'channels', title: tx('代理商与渠道拓展', 'Agents & distribution channels'), detail: tx('围绕行业与合作区域，拓展代理商、经销商和渠道伙伴。', 'Build agent, distributor and channel relationships by industry and target market.'), platforms: ['alibaba', '1688', 'linkedin'] },
  ];
  useEffect(() => {
    if (!playing || hovered || focused) return;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let timer: ReturnType<typeof setInterval> | undefined;
    const sync = () => {
      if (timer !== undefined) clearInterval(timer);
      timer = undefined;
      if (!motion.matches && !document.hidden) timer = setInterval(() => setSlide(current => (current + 1) % 5), 6000);
    };
    sync(); motion.addEventListener('change', sync); document.addEventListener('visibilitychange', sync);
    return () => { if (timer !== undefined) clearInterval(timer); motion.removeEventListener('change', sync); document.removeEventListener('visibilitychange', sync); };
  }, [playing, hovered, focused]);
  const showSlide = (next: number) => { setSlide((next + scenes.length) % scenes.length); setPlaying(false); };
  const brand = (id: string, compact = false) => {
    const p = acquisitionPlatforms.find(item => item.id === id)!;
    return <span className={'al-brand' + (compact ? ' compact' : '')} key={id}><img src={p.logo} alt="" width={28} height={28} loading="lazy" /><span>{locale === 'en' ? p.en : p.zh}</span></span>;
  };
  return <div className="al-site al-landing al-growth-landing"><main>
    <section className="al-launch-hero"><div className="al-container al-launch-grid"><div className="al-hero-copy">
      <span className="al-launch-kicker">{tx('宇星脉通 · AI自动化贸易运营平台', 'YUXING MAITONG · AI TRADE OPERATIONS')}</span>
      <h1>{tx('AI智能获客', 'AI lead generation.')}<span>{tx('AI自动化无人贸易运营', 'AI-automated trade operations.')}</span></h1>
      <p>{tx('从挖掘客户到持续跟进，连接新媒体运营、AI Email、AI电话与智能建站。以完整客户画像驱动业务协同，面向国内、海外和代理商渠道，构建自动化无人贸易运营工作流。', 'Build an AI-led trade operations workflow across lead discovery, social media, email, calling and websites. Connect customer profiles with outreach and follow-up across China, international markets and distribution channels.')}</p>
      <div className="al-launch-targets">{markets.map(m => <a href="#markets" key={m.key}>{m.title}</a>)}</div>
      <div className="al-launch-actions"><a className="al-primary" href={workspaceHref('/ai-leads/workspace')} onClick={openWorkspace} aria-busy={checking}>{tx('开始我的智能获客', 'Start AI prospecting')}<span aria-hidden="true">→</span></a><a className="al-launch-secondary" href="#capabilities">{tx('了解平台能力', 'Explore the platform')}<span aria-hidden="true">↓</span></a></div>
      {accessError && <p className="al-access-error" role="alert">{accessError}</p>}
      <p className="al-launch-preview">{tx('交互体验版 · 不扣积分 · 真实采集与自动执行尚未开放', 'Interactive preview · No points used · Live collection and automated execution are not enabled')}</p>
    </div><div className="al-launch-carousel" role="region" aria-roledescription={tx('轮播图', 'carousel')} aria-label={tx('平台工作台实景', 'Inside the workspace')}
      onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)} onFocusCapture={() => setFocused(true)}
      onBlurCapture={event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFocused(false); }}>
      <div className="al-launch-carousel-meta"><span>{tx('工作台实际界面', 'REAL WORKSPACE SCREENS')}</span><span>0{slide + 1}<i> / 05</i></span></div>
      <div className="al-launch-slides" aria-live="off">{scenes.map((scene, index) => <figure key={scene.image} hidden={slide !== index} aria-hidden={slide !== index}>
        <WorkspaceImage carousel name={scene.image} alt={scene.title + ' · ' + tx('当前工作台截图，含示例资料', 'Current workspace screenshot with sample data')} priority={index === 0} />
        <figcaption><strong>{scene.title}</strong><p>{scene.detail}</p></figcaption>
      </figure>)}</div>
      <div className="al-launch-screen-tabs">{scenes.map((scene, index) => <button type="button" key={scene.image} aria-label={scene.title} aria-pressed={slide === index} onClick={() => showSlide(index)}>{scene.label}</button>)}</div>
      <div className="al-launch-carousel-controls"><span>{tx('实际界面截图 · 示例数据', 'Real interface · Sample data')}</span><div><button type="button" aria-label={tx('上一张', 'Previous scene')} onClick={() => showSlide(slide - 1)}>←</button><button type="button" aria-label={tx('下一张', 'Next scene')} onClick={() => showSlide(slide + 1)}>→</button><button type="button" aria-pressed={playing} onClick={() => setPlaying(value => !value)}>{playing ? tx('暂停', 'Pause') : tx('播放', 'Play')}</button></div></div>
    </div></div></section>

    <section className="al-launch-section al-container" id="capabilities" aria-labelledby="al-capabilities-title"><div className="al-launch-heading"><div><span className="al-launch-kicker">{tx('01 / 四大智能体，自动化协同工作', '01 / FOUR AI AGENTS. AUTOMATED COLLABORATION.')}</span><h2 id="al-capabilities-title">{tx('AI智能贸易流水线', 'AI Trade Pipeline')}</h2></div><p>{tx('围绕同一份客户资料，让每个智能体专注自己的任务，让业务流程自然衔接。', 'Give each agent a focused role, with shared customer context to keep your business moving.')}</p></div>
      <div className="al-capability-grid">{agents.map((agent, index) => <article className="al-capability-card" key={agent.key}><div className="al-capability-top"><img src={'/media/ai-workspace/people/' + agent.avatar + '.png'} alt="" width={64} height={72} loading="lazy" /><span>0{index + 1}</span></div><h3>{agent.title}</h3><p>{agent.description}</p><small>{agent.points}</small><a onClick={openWorkspace} aria-busy={checking} href={workspaceHref(agent.key === 'collect' ? '/ai-leads/workspace' : '/ai-leads/workspace?agent=' + agent.key)}>{agent.cta}<span aria-hidden="true">↗</span></a></article>)}</div>
      <p className="al-capability-note">{tx('当前可体验工作台与方案编排；平台采集、自动发送、AI电话及账号自动执行为后续接入能力。', 'Explore the workspace and workflow plans today. Platform collection, automated sending, AI calling and account execution are planned integrations.')}</p>
    </section>

    <section className="al-launch-band" id="markets"><div className="al-container"><div className="al-launch-heading"><div><span className="al-launch-kicker">{tx('02 / 国内与海外，同一套增长路径', '02 / LOCAL AND GLOBAL. ONE GROWTH WORKFLOW.')}</span><h2>{tx('AI智能获客挖掘方向', 'AI Prospecting Focus Areas')}</h2></div></div>
      <div className="al-launch-markets">{markets.map((market, index) => <article key={market.key}><span className="al-market-number">0{index + 1}</span><h3>{market.title}</h3><p>{market.detail}</p><div className="al-launch-tags">{market.platforms.map(id => brand(id, true))}</div></article>)}</div>
      <div className="al-launch-platforms"><div className="al-platform-heading"><div><h3>{tx('连接主流社交、电商与企业渠道', 'Social, commerce and business channels')}</h3><p>{tx('平台覆盖规划，可在工作台选择对应的目标市场与来源。', 'Planned platform coverage. Choose markets and sources in the workspace.')}</p></div><div className="al-segment" role="group" aria-label={tx('平台区域', 'Platform region')}>{[['all', tx('全部', 'All')], ['china', tx('国内', 'China')], ['global', tx('海外', 'International')]].map(([value, label]) => <button type="button" key={value} aria-pressed={region === value} onClick={() => setRegion(value)}>{label}</button>)}</div></div>
        <div className="al-platform-showcase">{acquisitionPlatforms.filter(p => region === 'all' || p.region === region || p.region === 'both').map(p => <article key={p.id}>{brand(p.id)}<small>{p.region === 'china' ? tx('中国国内', 'China') : p.region === 'global' ? tx('国际海外', 'International') : tx('企业与代理商', 'Business & distribution')}</small></article>)}</div>
      </div>
    </div></section>

    <section className="al-launch-section al-container al-launch-feature" aria-labelledby="al-profiles-title"><figure><WorkspaceImage name="customers" alt={tx('客户管理工作台实际截图：客户卡片、客户资料与画像信息', 'Actual customer workspace showing customer cards and profile context')} /><figcaption>{tx('客户管理工作台 · 当前实际界面与示例资料', 'Customer workspace · Current interface with sample data')}</figcaption></figure>
      <div><span className="al-launch-kicker">{tx('03 / 客户数据，是智能体的共同上下文', '03 / CUSTOMER CONTEXT CONNECTS EVERY AGENT')}</span><h2 id="al-profiles-title">{tx('看见客户全貌，', 'See the whole customer.')}<br />{tx('让每一次触达更有依据。', 'Make every next step count.')}</h2><p>{tx('从一个账号到一份完整客户档案，集中查看来源、行业市场、合作意向与跟进记录。线索管理和客户管理作为平台数据中心，为四类智能体提供共同上下文。', 'Connect sources, industries, markets, interests and follow-up history in shared customer profiles. Leads and customers form the data hub for all four agents.')}</p>
        <dl>{[
          [tx('客户画像分析', 'Customer profile analysis'), tx('结合行业、地区、平台与业务兴趣，理解客户背景与合作方向。', 'Understand the industry, location, platform and business interests before outreach.')],
          [tx('线索与客户分层管理', 'Lead and customer management'), tx('分类、筛选、转为客户和持续跟进，在同一平台有序推进。', 'Categorize, qualify, convert and follow up in one organized workspace.')],
          [tx('运营与营销协同', 'Connected operations and outreach'), tx('以客户画像指导内容、触达策略与网站承接，让增长不止于找到客户。', 'Use customer context to guide content, outreach and the websites that capture demand.')],
        ].map(([title, detail]) => <div key={title}><dt>{title}</dt><dd>{detail}</dd></div>)}</dl><a className="al-launch-text-link" onClick={openWorkspace} aria-busy={checking} href={workspaceHref('/ai-leads/workspace?view=customers')}>{tx('进入工作台查看客户数据', 'Explore customers in the workspace')}<span aria-hidden="true">→</span></a>
      </div>
    </section>

    <section className="al-launch-workflow"><div className="al-container"><div className="al-launch-heading"><div><span className="al-launch-kicker">{tx('04 / 让增长形成连续的工作流', '04 / CONNECT THE GROWTH WORKFLOW')}</span><h2>{tx('从发现线索，到建立长期客户关系。', 'From new leads to lasting customer relationships.')}</h2></div></div><div className="al-launch-steps">{[
      [tx('挖掘线索', 'Discover'), tx('定义目标市场与关键词', 'Set your markets and keywords')], [tx('分析客户', 'Understand'), tx('筛选线索，完善客户画像', 'Qualify leads and build profiles')], [tx('运营内容', 'Engage'), tx('以品牌内容建立持续连接', 'Build connections through content')], [tx('自动营销', 'Follow up'), tx('规划多渠道触达与跟进', 'Plan multi-channel outreach')], [tx('网站承接', 'Convert'), tx('通过品牌网站承接商机', 'Capture demand on your website')],
    ].map(([title, detail], index) => <article key={title}><b>0{index + 1}</b><h3>{title}</h3><p>{detail}</p></article>)}</div></div></section>

    <section className="al-launch-faq al-container"><div><span className="al-launch-kicker">{tx('关于当前体验', 'ABOUT THE PREVIEW')}</span><h2>{tx('开始之前，了解两件事。', 'Two things before you start.')}</h2></div><div>{[
      [tx('目前可以体验哪些能力？', 'What can I explore today?'), tx('当前提供四类智能体工作台、条件配置、示例线索、客户管理、内容与营销方案编排、建站预览。真实采集、AI模型执行、自动发布、自动Email和AI电话尚未接入。', 'Explore four agent workspaces, prospecting criteria, sample leads, customer management, content and campaign plans, and website previews. Live collection, model execution, automatic publishing, email sending and AI calls are not connected yet.')],
      [tx('国内、海外与代理商业务是否共用账户？', 'Do local, international and channel teams share an account?'), tx('是。沿用宇星脉通账户体系，按市场和平台配置不同方案。当前体验不扣积分，示例资料与草稿仅保留在本次页面会话，刷新后清除。', 'Yes. The platform shares your Yuxing Maitong account. Configure workflows by market and platform. The preview uses no points; sample data and drafts stay in the current session and clear on reload.')],
    ].map(([question, answer]) => <details key={question}><summary>{question}<span aria-hidden="true">＋</span></summary><p>{answer}</p></details>)}</div></section>
    <section className="al-launch-final"><div className="al-container"><span className="al-launch-kicker">{tx('连接获客、运营、营销与建站', 'CONNECT LEADS, CONTENT, OUTREACH AND WEBSITES')}</span><h2>{tx('AI自动化无人贸易运营，从找到客户开始。', 'AI-automated trade operations start with the right customer.')}</h2><a className="al-primary" onClick={openWorkspace} aria-busy={checking} href={workspaceHref('/ai-leads/workspace')}>{tx('体验AI贸易运营工作台', 'Explore AI trade operations')}<span aria-hidden="true">→</span></a><small>{tx('客户挖掘 → 内容运营 → 营销触达 → 网站承接 → 客户跟进', 'Discover leads → Create content → Reach prospects → Capture demand → Follow up')}</small></div></section>
  </main>{signInTarget && <AccountSignInDialog onClose={() => setSignInTarget(null)} onSuccess={() => window.location.assign(signInTarget)} />}</div>;
}
