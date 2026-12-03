import { defaultHomepageContent, type HomeFooter } from './homepage-content';

export type SiteFooterSettings = { phone: string; email: string; icpNumber: string };
export const defaultSiteFooterSettings = (): SiteFooterSettings => ({ phone: '15921780027', email: 'sendkey@163.com', icpNumber: '沪ICP备16000333号-3' });
export function validSiteFooterSettings(value: unknown): value is SiteFooterSettings {
  if (!value || typeof value !== 'object') return false;
  const settings = value as SiteFooterSettings;
  return typeof settings.phone === 'string' && /^\+?[0-9 ()-]{5,30}$/.test(settings.phone)
    && typeof settings.email === 'string' && settings.email.length <= 254 && /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(settings.email)
    && typeof settings.icpNumber === 'string' && /^[\u4e00-\u9fffA-Za-z0-9（）() -]{0,80}$/.test(settings.icpNumber);
}
export const siteFooterSettings = (value?: SiteFooterSettings): SiteFooterSettings => validSiteFooterSettings(value) ? value : defaultSiteFooterSettings();
export function sharedFooterBranding(value?: HomeFooter): HomeFooter {
  const footer = value || defaultHomepageContent().tech.footer;
  return { ...footer, tagline: {
    zh: footer.tagline.zh === '连接智能服务，让每一步更高效。' ? 'AI自动化无人贸易' : footer.tagline.zh,
    en: footer.tagline.en === 'Intelligent services for the way you work.' ? 'AI-automated trade' : footer.tagline.en,
  }, links: [
    { label: { zh: '首页', en: 'Home' }, href: '/' },
    { label: { zh: 'AI智能获客', en: 'AI prospecting' }, href: '/ai-leads' },
    ...footer.links.filter(link => !['/', '/ai-leads', '/ai-leads/'].includes(link.href)),
  ] };
}
