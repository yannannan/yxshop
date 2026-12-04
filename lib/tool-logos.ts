import { isWebsiteAnalysis } from './tool-services';
import type { SiteStyle } from './site-style';

type LogoTool = { slug?: string; name?: string; logo?: string };
const builtIns = new Set(['ai-leads', 'document-signature', 'stamp-maker', 'handprint-maker', 'video-extractor', 'image-processor', 'c-drive-cleaner']);
export function toolLogoSource(tool: LogoTool, style: SiteStyle, techOverrides: Record<string, string> = {}): string {
  const slug = isWebsiteAnalysis(tool.slug, tool.name) ? 'webmaster-tools' : builtIns.has(tool.slug || '') ? tool.slug! : '';
  const custom = tool.logo?.trim();
  if (style === 'classic') return custom && !/^\/(?:tool-icons|tool-logos)\//.test(custom) ? custom : slug ? `/tool-icons/${slug}.svg` : custom || '/tool-icons/tool.svg';
  if (tool.slug && techOverrides[tool.slug]) return techOverrides[tool.slug];
  if (slug === 'ai-leads') return '/media/home-portal/leads-crawler-ai.webp';
  if (slug === 'webmaster-tools') return '/media/home-portal/webmaster.webp';
  return slug ? `/media/tool-logos/tech/${slug}.webp` : custom || '/media/home-portal/tools.webp';
}
