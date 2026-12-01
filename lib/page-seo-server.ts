import { getI18n } from './i18n-server';
import { buildPageMetadata, buildToolMetadata, type SeoOptions, type SeoPage } from './page-seo';
import type { ToolService } from './tool-services';
import type { HomepageDisplay } from './homepage-display';

export async function getPageMetadata(page: SeoPage, options: SeoOptions = {}) {
  const { locale } = await getI18n();
  return buildPageMetadata(page, { ...options, locale });
}

export async function getHomepageMetadata(config: HomepageDisplay, preview = false) {
  const { locale } = await getI18n();
  const copy = config.seo?.[locale === 'en' ? 'en' : 'zh'];
  return buildPageMetadata('home', {
    locale, title: copy?.title.trim() || undefined, description: copy?.description.trim() || undefined,
    keywords: copy?.keywords, images: config.seo?.image ? [config.seo.image] : undefined,
    path: '/', index: !preview, follow: true,
  });
}

export async function getToolMetadata(tool: ToolService) {
  const { locale, t } = await getI18n();
  return buildToolMetadata({ ...tool, name: t(tool.name), description: t(tool.description), detail: t(tool.detail), seoTitle: t(tool.seoTitle), seoDescription: t(tool.seoDescription) }, { locale });
}
