'use client';
/* eslint-disable @next/next/no-img-element -- Editable homepage images are served directly. */
import { StorefrontHeader } from './storefront-header';
import { useI18n } from './language-provider';
import { defaultHomepageContent, homepageEntries, homepageEntryHref, homeText, type HomepageContent } from '../lib/homepage-content';

export function HomePortal({ content = defaultHomepageContent().tech }: { content?: HomepageContent['tech'] } = {}) {
  const { locale } = useI18n();
  const tx = (zh: string, en: string) => locale === 'en' ? en : zh;
  return <div className="home-portal">
    <StorefrontHeader />
    <main className="hp-main hp-wrap">
      <section className="hp-channels" aria-label={tx('服务频道', 'Service channels')}>
        {content.channels.map((channel, index) => <a key={index} className="hp-channel" href={channel.href}><span className="hp-channel-number">{index === 0 ? '01 / DIGITAL' : '02 / SUPPORT'}</span><span className="hp-channel-content"><strong>{homeText(channel.title, locale)}</strong><span>{homeText(channel.description, locale)}</span></span><img className="hp-arrow" src="/media/ai-workspace/icons/arrow.png" alt="" width={24} height={24} /></a>)}
      </section>
      <section className="hp-services" aria-labelledby="hp-services-title">
        <header className="hp-section-heading"><div><span className="hp-eyebrow">{content.eyebrow}</span><h1 id="hp-services-title">{homeText(content.title, locale)}</h1></div><p>{homeText(content.description, locale)}</p></header>
        <div className="hp-entry-grid">{homepageEntries(content.entries).filter(entry => entry.enabled).map(entry => {
          const image = entry.image || defaultHomepageContent().tech.entries.find(item => item.key === entry.key)?.image || '/media/home-portal/tools.png';
          return <a className="hp-entry" key={entry.key} href={homepageEntryHref(entry)}>
            <span className="hp-entry-tile"><picture>{(image === `/media/home-portal/${entry.key}.png` || image === '/media/home-portal/leads-spider-ai.png' || image === '/media/home-portal/digital.png' || image === '/media/home-portal/account.png') && <source type="image/webp" srcSet={image.replace(/\.png$/, '.webp')} />}<img src={image} alt="" width={384} height={384} decoding="async" /></picture></span>
            <strong>{homeText(entry.title, locale)}</strong><span className="hp-entry-detail">{homeText(entry.description, locale)}</span>
          </a>;
        })}</div>
        <a className="hp-more" href={content.more.href}>{homeText(content.more.label, locale)}<img className="hp-arrow" src="/media/ai-workspace/icons/arrow.png" alt="" width={18} height={18} /></a>
      </section>
    </main>
  </div>;
}
