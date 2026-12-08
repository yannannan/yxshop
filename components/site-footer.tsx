'use client';
/* eslint-disable @next/next/no-html-link-for-pages -- Public navigation keeps the selected site-version preview through native links. */
/* eslint-disable @next/next/no-img-element -- Local footer and support artwork are served directly. */
import { useEffect, useId, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { useI18n } from './language-provider';
import { defaultHomepageContent, homeText, type HomeFooter, type HomeSupport } from '../lib/homepage-content';
import { sharedFooterBranding, siteFooterSettings, type SiteFooterSettings } from '../lib/site-footer';
import { siteSupportOpenEvent } from '../lib/site-support';

export function SiteFooter({ branding, contact, support = defaultHomepageContent().tech.support }: { branding?: HomeFooter; contact?: SiteFooterSettings; support?: HomeSupport }) {
  const pathname = usePathname(), { locale } = useI18n(), [open, setOpen] = useState(false);
  const panel = useRef<HTMLElement>(null), widget = useRef<HTMLDivElement>(null), panelId = useId();
  const admin = pathname === '/admin' || !!pathname?.startsWith('/admin/');
  useEffect(() => {
    if (admin) return;
    const show = () => setOpen(true);
    window.addEventListener(siteSupportOpenEvent, show);
    return () => window.removeEventListener(siteSupportOpenEvent, show);
  }, [admin]);
  useEffect(() => {
    if (!open || admin) return;
    const previous = document.activeElement;
    let restoreFocus = true;
    panel.current?.querySelector<HTMLButtonElement>('button')?.focus();
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') { event.preventDefault(); setOpen(false); } };
    const outside = (event: PointerEvent) => { if (event.target instanceof Node && !widget.current?.contains(event.target)) { restoreFocus = false; setOpen(false); } };
    document.addEventListener('keydown', escape);
    document.addEventListener('pointerdown', outside);
    return () => {
      document.removeEventListener('keydown', escape);
      document.removeEventListener('pointerdown', outside);
      if (restoreFocus && previous instanceof HTMLElement && previous.isConnected) previous.focus();
    };
  }, [open, admin]);
  const footer = sharedFooterBranding(branding), settings = siteFooterSettings(contact);
  const tx = (zh: string, en: string) => locale === 'en' ? en : zh;
  if (admin) return null;
  return <><footer className="site-footer" aria-label={tx('网站页尾', 'Site footer')}><div className="site-footer-inner">
    <div className="site-footer-brand"><a href="/">{homeText(footer.brand, locale)}</a><a className="site-footer-tagline" href="/ai-leads">{homeText(footer.tagline, locale)}</a><small>{homeText(footer.copyright, locale)}</small></div>
    <address className="site-footer-contact"><a href={'tel:' + settings.phone.replace(/[^+0-9]/g, '')}><span>{tx('电话', 'Phone')}</span>{settings.phone}</a><a href={'mailto:' + settings.email}><span>{tx('邮箱', 'Email')}</span>{settings.email}</a>{settings.icpNumber && <a className="site-footer-filing" href="https://beian.miit.gov.cn/" target="_blank" rel="noopener noreferrer"><img src="/media/ai-workspace/icons/document.png" alt="" width={18} height={18} /><span>{settings.icpNumber}</span></a>}</address>
    <nav aria-label={tx('页脚导航', 'Footer navigation')}>{footer.links.map((link, index) => <a key={index} href={link.href}>{homeText(link.label, locale)}</a>)}<button type="button" aria-haspopup="dialog" onClick={() => setOpen(true)}>{tx('联系客服', 'Contact support')}</button></nav>
  </div></footer><div className="site-support-widget" ref={widget}>
    {open && <section className="site-support-panel" ref={panel} id={panelId} role="dialog" aria-modal="false" aria-labelledby={panelId + '-title'}>
      <button className="site-support-close" type="button" aria-label={tx('关闭客服窗口', 'Close support')} onClick={() => setOpen(false)}>×</button>
      <span className="site-support-kicker">YUXING SUPPORT</span><h2 id={panelId + '-title'}>{homeText(support.title, locale)}</h2><p>{homeText(support.description, locale)}</p>
      <img className="site-support-qr" src={support.image || '/customer-service-wechat.png'} alt={tx('微信客服二维码', 'WeChat support QR code')} width={190} height={242} />
      <small>{homeText(support.hint, locale)}</small>
    </section>}
    <button className="site-support-trigger" type="button" aria-haspopup="dialog" aria-expanded={open} aria-controls={panelId} onClick={() => setOpen(value => !value)}>
      <img src="/media/ai-workspace/icons/marketing.png" alt="" width={22} height={22} /><span>{homeText(support.buttonLabel, locale)}<small>{homeText(support.buttonHint, locale)}</small></span>
    </button>
  </div></>;
}
