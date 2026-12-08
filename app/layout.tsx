import { getI18n } from '@/lib/i18n-server';
import { getPageMetadata } from '@/lib/page-seo-server';
import { LanguageProvider } from '@/components/language-provider';
import { ToolActivity } from '@/components/tool-activity';
import { MobileAccess } from '@/components/mobile-access';
import { SiteStyleProvider } from '@/components/site-style-provider';
import { SiteFooter } from '@/components/site-footer';
import { getHomepageDisplay } from '@/lib/homepage-display-data';
import { parseSiteStyle } from '@/lib/site-style';
import { headers } from 'next/headers';
import './globals.css';
import './extra.css';
import './refined.css';
import './flow.css';
import './technical-services.css';
import './technician/technician.css';
import './tools.css';
import './storefront-banners.css';
import './storefront-navigation.css';
import './stamp-maker.css';
import './homepage-display.css';
import './points.css';
import './video-extractor.css';
import './account.css';
import './language.css';
import './site-analysis.css';
import './image-processor.css';
import './document-signature.css';
import './tool-admin.css';
import './disk-cleaner.css';
import './consultation-chat.css';
import './mobile-access.css';
import './ai-leads.css';
import './ai-leads-landing.css';
import './public-theme.css';
import './ai-workspace-design.css';
import './home-portal.css';
import './homepage-settings-admin.css';
import './tech-theme.css';
import './ai-prospecting-workspace.css';
import './ai-acquisition-flow.css';
import './ai-prospecting-prompt.css';
import './ai-leads-management.css';
import './site-footer.css';
export async function generateMetadata() { return getPageMetadata('home'); }
export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const [{ locale }, requestHeaders, settings] = await Promise.all([getI18n(), headers(), getHomepageDisplay()]);
  const preview = parseSiteStyle(requestHeaders.get('x-yx-style-preview'));
  const style = preview || settings.style || 'tech';
  return <html lang={locale}><head>
    <link rel="icon" type="image/x-icon" sizes="16x16 32x32 48x48 256x256" href="/favicon.ico?v=yxstar-2" />
    <link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png?v=yxstar-2" />
    <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png?v=yxstar-2" />
    <meta name="360-site-verification" content="b6dd3d317ec534cc6cb550f99f5158dc" /><script async src="https://www.yxstar.shop/s/RDYfVdtkRd-iXLHGxvrdEA" data-exclude-path="/admin" />
  </head><body data-site-style={style}><SiteStyleProvider initialStyle={style} initialTechLogos={settings.techToolLogos} preview={preview}><LanguageProvider locale={locale}><ToolActivity />{children}<SiteFooter branding={settings.content?.tech.footer} contact={settings.footer} support={settings.content?.[style].support} /><MobileAccess /></LanguageProvider></SiteStyleProvider></body></html>;
}
