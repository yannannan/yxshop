import type { HomepageSeo } from './homepage-display';
import { buildPageMetadata, defaultSeoImage } from './page-seo';

// Materialize exactly the metadata used by the public page, including default copy.
export function effectiveHomepageSeo(value?: HomepageSeo): HomepageSeo {
  function copy(language: 'zh' | 'en') {
    const saved = value?.[language];
    const metadata = buildPageMetadata('home', { locale: language === 'en' ? 'en' : 'zh-CN', title: saved?.title.trim() || undefined, description: saved?.description.trim() || undefined, keywords: saved?.keywords });
    // Preserve the editable custom list (up to 40); system keywords are also shown in the preview.
    return { title: String(metadata.title), description: metadata.description || '', keywords: saved?.keywords.length ? [...saved.keywords] : metadata.keywords as string[] };
  }
  return { zh: copy('zh'), en: copy('en'), image: value?.image || defaultSeoImage };
}
