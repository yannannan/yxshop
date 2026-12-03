import { getPageMetadata } from '@/lib/page-seo-server';
import { StorefrontHeader } from '@/components/storefront-header';
import { ToolDirectory } from '@/components/tool-directory';
import { getPublishedTools } from '@/lib/tool-service-data';
import { getHomepageDisplay } from '@/lib/homepage-display-data';
import { orderItems } from '@/lib/homepage-display';
import { homepageContent, homeText } from '@/lib/homepage-content';
import { getI18n } from '@/lib/i18n-server';

export const dynamic = 'force-dynamic';

export default async function ToolsPage({ searchParams }: { searchParams?: Promise<{ page?: string }> }) {
  const [tools, config, params, { locale }] = await Promise.all([getPublishedTools(), getHomepageDisplay(), searchParams, getI18n()]);
  const content = homepageContent(config.content).tech;
  const directoryName = homeText(content.entries.find(entry => entry.key === 'tools')!.title, locale);
  return <><StorefrontHeader /><main className="tools-page tools-portal-page"><ToolDirectory directoryPage directoryName={directoryName} tools={orderItems(tools, config.itemOrder)} pageSize={12} page={Number(params?.page || 1)} moreHref={null} /></main><footer className="tools-portal-footer"><strong>{homeText(content.footer.brand, locale)}</strong><p>{homeText(content.footer.tagline, locale)}</p><small>{homeText(content.footer.copyright, locale)}</small></footer></>;
}

export async function generateMetadata() { return getPageMetadata('tools'); }
