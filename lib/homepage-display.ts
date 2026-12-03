import { validHomepageContent, type HomepageContent } from './homepage-content';
import { defaultSiteFooterSettings, validSiteFooterSettings, type SiteFooterSettings } from './site-footer';

export type HomepageStyle = 'classic' | 'tech';
export type HomepageSeoCopy = { title: string; description: string; keywords: string[] };
export type HomepageSeo = { zh: HomepageSeoCopy; en: HomepageSeoCopy; image: string };
export type HomepageDisplay = { mode: 'grouped' | 'flat'; sectionOrder: string[]; itemOrder: number[]; style?: HomepageStyle; seo?: HomepageSeo; content?: HomepageContent; techToolLogos?: Record<string, string>; footer?: SiteFooterSettings };
export type HomepageItem = { id: number; name: string; category: string; product_type: string; status: string };
export type HomepageSection = { key: string; name: string };
export const defaultHomepageSeo = (): HomepageSeo => ({ zh: { title: '', description: '', keywords: [] }, en: { title: '', description: '', keywords: [] }, image: '' });
export const defaultHomepageDisplay = (): HomepageDisplay => ({ mode: 'grouped', sectionOrder: ['tools'], itemOrder: [], style: 'tech', seo: defaultHomepageSeo(), footer: defaultSiteFooterSettings() });
export const categorySectionKey = (name: string) => `category:${name}`;

export function validHomepageShareImage(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 2048 || /[\\\u0000-\u0020\u007f]/.test(value)) return false;
  if (!value || value.startsWith('/') && !value.startsWith('//')) return true;
  try { const url = new URL(value); return url.protocol === 'https:' && !url.username && !url.password; } catch { return false; }
}
export function validHomepageSeo(value: unknown): value is HomepageSeo {
  if (!value || typeof value !== 'object') return false;
  const seo = value as HomepageSeo;
  return validHomepageShareImage(seo.image) && [seo.zh, seo.en].every(copy => copy && typeof copy === 'object'
    && typeof copy.title === 'string' && copy.title.length <= 180 && typeof copy.description === 'string' && copy.description.length <= 600
    && Array.isArray(copy.keywords) && copy.keywords.length <= 40 && copy.keywords.every(word => typeof word === 'string' && word.length <= 80));
}
export function homepageStyleFor(config: HomepageDisplay, params: Record<string, string | string[] | undefined> = {}): HomepageStyle {
  // Keep the existing login, purchasing and service-channel entry paths intact.
  if (params.returnTo !== undefined || params.product !== undefined || params.channel === 'mall' || params.channel === 'technical') return 'classic';
  return params.homeVersion === 'classic' || params.homeVersion === 'tech' ? params.homeVersion : config.style || 'tech';
}

export function validateHomepageDisplay(value: unknown): value is HomepageDisplay {
  if (!value || typeof value !== 'object') return false;
  const config = value as HomepageDisplay;
  const logos = config.techToolLogos;
  return (logos === undefined || !!logos && typeof logos === 'object' && !Array.isArray(logos) && Object.keys(logos).length <= 500 && Object.entries(logos).every(([slug, url]) => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) && slug.length <= 100 && validHomepageShareImage(url))) &&
    (config.footer === undefined || validSiteFooterSettings(config.footer)) && (config.style === undefined || ['classic', 'tech'].includes(config.style)) && (config.seo === undefined || validHomepageSeo(config.seo)) && (config.content === undefined || validHomepageContent(config.content)) &&
    ['grouped', 'flat'].includes(config.mode) && Array.isArray(config.sectionOrder) && config.sectionOrder.length <= 1000 &&
    config.sectionOrder.every(key => typeof key === 'string' && (key === 'tools' || key === 'products' || /^category:.{1,255}$/u.test(key))) &&
    new Set(config.sectionOrder).size === config.sectionOrder.length && Array.isArray(config.itemOrder) && config.itemOrder.length <= 10000 &&
    config.itemOrder.every(id => Number.isSafeInteger(id) && id > 0) && new Set(config.itemOrder).size === config.itemOrder.length;
}

export function readHomepageDisplay(json: unknown): HomepageDisplay {
  try {
    const value = typeof json === 'string' ? JSON.parse(json) : json;
    return validateHomepageDisplay(value) ? value : defaultHomepageDisplay();
  } catch { return defaultHomepageDisplay(); }
}

export function orderItems<T extends { id: number }>(items: T[], ids: number[]): T[] {
  const rank = new Map(ids.map((id, index) => [id, index]));
  return items.map((item, index) => ({ item, index })).sort((a, b) =>
    (rank.get(a.item.id) ?? ids.length) - (rank.get(b.item.id) ?? ids.length) || a.index - b.index,
  ).map(({ item }) => item);
}

export function orderSections<T extends HomepageSection>(sections: T[], keys: string[]): T[] {
  const rank = new Map(keys.map((key, index) => [key, index]));
  return sections.map((section, index) => ({ section, index })).sort((a, b) =>
    (rank.get(a.section.key) ?? keys.length) - (rank.get(b.section.key) ?? keys.length) || a.index - b.index,
  ).map(({ section }) => section);
}

export function homepageSections(categories: string[], mode: HomepageDisplay['mode']): HomepageSection[] {
  return [{ key: 'tools', name: '工具服务' }, ...(mode === 'flat' ? [{ key: 'products', name: '全部商品' }] :
    [...new Set(categories)].map(name => ({ key: categorySectionKey(name), name })))];
}

export function paginate<T>(items: T[], requestedPage: number, size: number) {
  const totalPages = Math.max(1, Math.ceil(items.length / size));
  const page = Math.max(1, Math.min(Number.isFinite(requestedPage) ? Math.trunc(requestedPage) : 1, totalPages));
  return { page, totalPages, items: items.slice((page - 1) * size, page * size) };
}
