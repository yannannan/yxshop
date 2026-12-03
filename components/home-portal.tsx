'use client';
/* eslint-disable @next/next/no-img-element -- Editable homepage images are served directly. */
import { useEffect, useId, useRef, useState } from 'react';
import { StorefrontHeader } from './storefront-header';
import { useI18n } from './language-provider';
import { defaultHomepageContent, homepageEntryHref, homeText, normalizeHomepageEntry, type HomepageContent, type HomeSupport } from '../lib/homepage-content';

function SupportDialog({ close, support, locale }: { close: () => void; support: HomeSupport; locale: string }) {
  const ref = useRef<HTMLDialogElement>(null), id = useId();
  useEffect(() => { const dialog = ref.current; dialog?.showModal(); return () => { dialog?.close(); }; }, []);
  return <dialog className="hp-support-dialog" ref={ref} aria-labelledby={id} onCancel={close} onClick={event => { if (event.target === event.currentTarget) close(); }}>
    <button className="hp-dialog-close" type="button" aria-label={locale === 'en' ? 'Close support' : '关闭客服窗口'} onClick={close}><img src="/media/ai-workspace/icons/close.png" alt="" width={20} height={20} /></button>
    <span className="hp-eyebrow">YUXING SUPPORT</span><h2 id={id}>{homeText(support.title, locale)}</h2><p>{homeText(support.description, locale)}</p>
    <img className="hp-support-qr" src={support.image || '/customer-service-wechat.png'} alt={homeText(support.title, locale)} width={190} height={242} />
    <small>{homeText(support.hint, locale)}</small>
  </dialog>;
}

export function HomePortal({ content = defaultHomepageContent().tech }: { content?: HomepageContent['tech'] } = {}) {
  const { locale } = useI18n(), [supportOpen, setSupportOpen] = useState(false);
  const tx = (zh: string, en: string) => locale === 'en' ? en : zh;
  const { footer, support } = content;
  return <div className="home-portal">
    <StorefrontHeader />
    <main className="hp-main hp-wrap">
      <section className="hp-channels" aria-label={tx('服务频道', 'Service channels')}>
        {content.channels.map((channel, index) => <a key={index} className="hp-channel" href={channel.href}><span className="hp-channel-number">{index === 0 ? '01 / DIGITAL' : '02 / SUPPORT'}</span><span className="hp-channel-content"><strong>{homeText(channel.title, locale)}</strong><span>{homeText(channel.description, locale)}</span></span><img className="hp-arrow" src="/media/ai-workspace/icons/arrow.png" alt="" width={24} height={24} /></a>)}
      </section>
      <section className="hp-services" aria-labelledby="hp-services-title">
        <header className="hp-section-heading"><div><span className="hp-eyebrow">{content.eyebrow}</span><h1 id="hp-services-title">{homeText(content.title, locale)}</h1></div><p>{homeText(content.description, locale)}</p></header>
        <div className="hp-entry-grid">{content.entries.map(normalizeHomepageEntry).filter(entry => entry.enabled).map(entry => {
          const image = entry.image || `/media/home-portal/${entry.key}.png`;
          return <a className="hp-entry" key={entry.key} href={homepageEntryHref(entry)}>
            <span className="hp-entry-tile"><picture>{(image === `/media/home-portal/${entry.key}.png` || image === '/media/home-portal/digital.png') && <source type="image/webp" srcSet={image.replace(/\.png$/, '.webp')} />}<img src={image} alt="" width={384} height={384} decoding="async" /></picture></span>
            <strong>{homeText(entry.title, locale)}</strong><span className="hp-entry-detail">{homeText(entry.description, locale)}</span>
          </a>;
        })}</div>
        <a className="hp-more" href={content.more.href}>{homeText(content.more.label, locale)}<img className="hp-arrow" src="/media/ai-workspace/icons/arrow.png" alt="" width={18} height={18} /></a>
      </section>
    </main>
    <footer className="hp-footer"><div className="hp-wrap hp-footer-inner"><div className="hp-footer-brand"><strong>{homeText(footer.brand, locale)}</strong><p>{homeText(footer.tagline, locale)}</p><small>{homeText(footer.copyright, locale)}</small></div><nav aria-label={tx('页脚导航', 'Footer navigation')}>{footer.links.map((link, index) => <a href={link.href} key={index}>{homeText(link.label, locale)}</a>)}<button type="button" onClick={() => setSupportOpen(true)}>{tx('联系客服', 'Contact support')}</button></nav></div></footer>
    <button className="hp-support-button" type="button" aria-haspopup="dialog" onClick={() => setSupportOpen(true)}><img src="/media/ai-workspace/icons/marketing.png" alt="" width={22} height={22} /><span>{homeText(support.buttonLabel, locale)}<small>{homeText(support.buttonHint, locale)}</small></span></button>
    {supportOpen && <SupportDialog close={() => setSupportOpen(false)} support={support} locale={locale} />}
  </div>;
}
