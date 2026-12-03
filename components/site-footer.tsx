'use client';
/* eslint-disable @next/next/no-html-link-for-pages -- Public navigation keeps the selected site-version preview through native links. */
/* eslint-disable @next/next/no-img-element -- Local footer and support artwork are served directly. */
import { useEffect, useId, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { useI18n } from './language-provider';
import { defaultHomepageContent, homeText, type HomeFooter, type HomeSupport } from '../lib/homepage-content';
import { sharedFooterBranding, siteFooterSettings, type SiteFooterSettings } from '../lib/site-footer';

function FooterSupport({ support, close }: { support: HomeSupport; close: () => void }) {
  const { locale } = useI18n(), ref = useRef<HTMLDialogElement>(null), id = useId();
  useEffect(() => { const dialog = ref.current; dialog?.showModal(); return () => dialog?.close(); }, []);
  return <dialog className="site-footer-dialog" ref={ref} aria-labelledby={id} onCancel={close} onClick={event => { if (event.target === event.currentTarget) close(); }}>
    <button className="site-footer-dialog-close" type="button" aria-label={locale === 'en' ? 'Close support' : '关闭客服窗口'} onClick={close}>×</button>
    <span>YUXING SUPPORT</span><h2 id={id}>{homeText(support.title, locale)}</h2><p>{homeText(support.description, locale)}</p>
    <img src={support.image || '/customer-service-wechat.png'} alt={locale === 'en' ? 'WeChat support QR code' : '微信客服二维码'} width={190} height={242} />
    <small>{homeText(support.hint, locale)}</small>
  </dialog>;
}

export function SiteFooter({ branding, contact, support = defaultHomepageContent().tech.support }: { branding?: HomeFooter; contact?: SiteFooterSettings; support?: HomeSupport }) {
  const pathname = usePathname(), { locale } = useI18n(), [open, setOpen] = useState(false);
  const footer = sharedFooterBranding(branding), settings = siteFooterSettings(contact);
  const tx = (zh: string, en: string) => locale === 'en' ? en : zh;
  if (pathname === '/admin' || pathname?.startsWith('/admin/')) return null;
  return <><footer className="site-footer" aria-label={tx('网站页尾', 'Site footer')}><div className="site-footer-inner">
    <div className="site-footer-brand"><a href="/">{homeText(footer.brand, locale)}</a><a className="site-footer-tagline" href="/ai-leads">{homeText(footer.tagline, locale)}</a><small>{homeText(footer.copyright, locale)}</small></div>
    <address className="site-footer-contact"><a href={'tel:' + settings.phone.replace(/[^+0-9]/g, '')}><span>{tx('电话', 'Phone')}</span>{settings.phone}</a><a href={'mailto:' + settings.email}><span>{tx('邮箱', 'Email')}</span>{settings.email}</a>{settings.icpNumber && <a className="site-footer-filing" href="https://beian.miit.gov.cn/" target="_blank" rel="noopener noreferrer"><img src="/media/ai-workspace/icons/document.png" alt="" width={18} height={18} /><span>{settings.icpNumber}</span></a>}</address>
    <nav aria-label={tx('页脚导航', 'Footer navigation')}>{footer.links.map((link, index) => <a key={index} href={link.href}>{homeText(link.label, locale)}</a>)}<button type="button" aria-haspopup="dialog" onClick={() => setOpen(true)}>{tx('联系客服', 'Contact support')}</button></nav>
  </div></footer>{open && <FooterSupport support={support} close={() => setOpen(false)} />}</>;
}
