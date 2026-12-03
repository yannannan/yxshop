'use client';
/* eslint-disable @next/next/no-img-element -- Original raster emblems and the existing support QR are served directly. */
/* eslint-disable @next/next/no-html-link-for-pages -- Native links preserve the site's existing cross-page navigation and login flow. */
import { useEffect, useId, useRef, useState } from 'react';
import { StorefrontHeader } from './storefront-header';
import { useI18n } from './language-provider';

export const portalEntries = [
  { key: 'leads', zh: 'AI智能获客', en: 'AI prospecting', detailZh: '连接国内与海外商机', detailEn: 'Discover your next market', href: '/ai-leads' },
  { key: 'webmaster', zh: 'AI站长工具', en: 'AI webmaster', detailZh: '洞察网站，优化运营', detailEn: 'Analyze and grow your site', href: '/ai-operations' },
  { key: 'website', zh: 'AI智能建站', en: 'AI website builder', detailZh: '构建你的品牌数字空间', detailEn: 'Build your brand presence', href: '/ai-leads/workspace?agent=website' },
  { key: 'social', zh: 'AI新媒体运营', en: 'AI social media', detailZh: '从内容灵感到运营计划', detailEn: 'From ideas to content plans', href: '/ai-leads/workspace?agent=social' },
  { key: 'tools', zh: '数字服务工具', en: 'Digital tools', detailZh: '让日常工作更高效', detailEn: 'Make everyday work easier', href: '/tools' },
  { key: 'account', zh: '个人中心', en: 'Account center', detailZh: '统一管理账户与服务', detailEn: 'Your account and services', href: '/account' },
] as const;

function SupportDialog({ close, tx }: { close: () => void; tx: (zh: string, en: string) => string }) {
  const ref = useRef<HTMLDialogElement>(null), id = useId();
  useEffect(() => { const dialog = ref.current; dialog?.showModal(); return () => { dialog?.close(); }; }, []);
  return <dialog className="hp-support-dialog" ref={ref} aria-labelledby={id} onCancel={close} onClick={event => { if (event.target === event.currentTarget) close(); }}>
    <button className="hp-dialog-close" type="button" aria-label={tx('关闭客服窗口', 'Close support')} onClick={close}><img src="/media/ai-workspace/icons/close.png" alt="" width={20} height={20} /></button>
    <span className="hp-eyebrow">YUXING SUPPORT</span><h2 id={id}>{tx('在线微信客服', 'WeChat support')}</h2><p>{tx('扫码添加客服，咨询产品与服务。', 'Scan to discuss products and services.')}</p>
    <img className="hp-support-qr" src="/customer-service-wechat.png" alt={tx('在线微信客服二维码', 'WeChat support QR code')} width={190} height={242} />
    <small>{tx('订单咨询请准备好订单号。', 'Have your order number ready for order enquiries.')}</small>
  </dialog>;
}

export function HomePortal() {
  const { locale } = useI18n(), [supportOpen, setSupportOpen] = useState(false);
  const tx = (zh: string, en: string) => locale === 'en' ? en : zh;
  return <div className="home-portal">
    <StorefrontHeader />
    <main className="hp-main hp-wrap">
      <section className="hp-channels" aria-label={tx('服务频道', 'Service channels')}>
        <a className="hp-channel" href="/?channel=mall#channel-content"><span className="hp-channel-number">01 / DIGITAL</span><span className="hp-channel-content"><strong>{tx('AI数字服务', 'AI digital services')}</strong><span>{tx('会员、账号与实用工具，一站直达', 'Memberships, accounts and practical tools')}</span></span><img className="hp-arrow" src="/media/ai-workspace/icons/arrow.png" alt="" width={24} height={24} /></a>
        <a className="hp-channel" href="/?channel=technical#channel-content"><span className="hp-channel-number">02 / SUPPORT</span><span className="hp-channel-content"><strong>{tx('在线／上门技术服务', 'Remote & on-site support')}</strong><span>{tx('专业技术支持，连接线上与现场', 'Professional help, remotely and on site')}</span></span><img className="hp-arrow" src="/media/ai-workspace/icons/arrow.png" alt="" width={24} height={24} /></a>
      </section>
      <section className="hp-services" aria-labelledby="hp-services-title">
        <header className="hp-section-heading"><div><span className="hp-eyebrow">YUXING · INTELLIGENT SERVICES</span><h1 id="hp-services-title">{tx('选择你的智能服务', 'Your intelligent service hub')}</h1></div><p>{tx('从业务增长到日常效率，一处直达。', 'Business growth. Everyday productivity. One place.')}</p></header>
        <div className="hp-entry-grid">{portalEntries.map(entry => <a className="hp-entry" key={entry.key} href={entry.href}>
          <span className="hp-entry-tile"><picture><source type="image/webp" srcSet={'/media/home-portal/' + entry.key + '.webp'} /><img src={'/media/home-portal/' + entry.key + '.png'} alt="" width={384} height={384} decoding="async" /></picture></span>
          <strong>{locale === 'en' ? entry.en : entry.zh}</strong><span className="hp-entry-detail">{locale === 'en' ? entry.detailEn : entry.detailZh}</span>
        </a>)}</div>
        <a className="hp-more" href="/tools">{tx('探索更多工具与服务', 'Explore more tools and services')}<img className="hp-arrow" src="/media/ai-workspace/icons/arrow.png" alt="" width={18} height={18} /></a>
      </section>
    </main>
    <footer className="hp-footer"><div className="hp-wrap hp-footer-inner"><div className="hp-footer-brand"><strong>{tx('宇星脉通', 'Yuxing Maitong')}</strong><p>{tx('连接智能服务，让每一步更高效。', 'Intelligent services for the way you work.')}</p><small>© 2026 {tx('宇星脉通', 'Yuxing Maitong')} · www.yxstar.shop</small></div><nav aria-label={tx('页脚导航', 'Footer navigation')}><a href="/ai-leads">{tx('AI智能获客', 'AI prospecting')}</a><a href="/tools">{tx('工具服务', 'Digital tools')}</a><a href="/account">{tx('个人中心', 'Account center')}</a><button type="button" onClick={() => setSupportOpen(true)}>{tx('联系客服', 'Contact support')}</button></nav></div></footer>
    <button className="hp-support-button" type="button" aria-haspopup="dialog" onClick={() => setSupportOpen(true)}><img src="/media/ai-workspace/icons/marketing.png" alt="" width={22} height={22} /><span>{tx('在线客服', 'Online support')}<small>{tx('微信扫码咨询', 'Connect on WeChat')}</small></span></button>
    {supportOpen && <SupportDialog close={() => setSupportOpen(false)} tx={tx} />}
  </div>;
}
