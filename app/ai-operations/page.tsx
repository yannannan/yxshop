import { getPageMetadata } from '@/lib/page-seo-server';

import { getI18n } from '@/lib/i18n-server';
import { StorefrontHeader } from '@/components/storefront-header';
import { SiteAnalysisDashboard } from '@/components/site-analysis-dashboard';
import { getPublishedTools } from '@/lib/tool-service-data';
import { isWebsiteAnalysis } from '@/lib/tool-services';
export const dynamic = 'force-dynamic';
export default async function AiOperationsPage() {
  const { t } = await getI18n();
  let tool;
  try { tool = (await getPublishedTools()).find(tool => isWebsiteAnalysis(tool.slug, tool.name)); }
  catch { /* 工具读取失败时显示可重试状态，不能伪装成可用功能。 */ }
  if (tool) return <><StorefrontHeader channel="ai-operations" /><SiteAnalysisDashboard tool={tool} /></>;
  // eslint-disable-next-line @next/next/no-html-link-for-pages -- Error recovery uses full navigation to retry or open the directory.
  return <><StorefrontHeader channel="ai-operations" /><main className="ai-channel-page"><h1>{t("站长工具暂不可用")}</h1><p>{t("请稍后重试，或到工具服务中查看已开放的工具。")}</p><a className="account-secondary" href="/ai-operations">{t("重新加载")}</a><a className="account-secondary" href="/tools">{t("工具服务")}</a></main></>;
}

export async function generateMetadata() { return getPageMetadata('aiOperations'); }
