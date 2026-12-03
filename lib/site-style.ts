export type SiteStyle = 'classic' | 'tech';
export const parseSiteStyle = (value: unknown): SiteStyle | undefined => value === 'classic' || value === 'tech' ? value : undefined;
export const isAdminPath = (path: string) => path === '/admin' || path.startsWith('/admin/');

export function previewSiteStyle(path: string, search: URLSearchParams): SiteStyle | undefined {
  if (isAdminPath(path) || path.startsWith('/api/')) return;
  if (path === '/home/tech') return 'tech';
  if (path === '/home/classic') return 'classic';
  return parseSiteStyle(search.get('homeVersion'));
}

export function previewHref(href: string, preview: SiteStyle | undefined, origin: string): string {
  if (!preview || !href || href.startsWith('#')) return href;
  try {
    const url = new URL(href, origin);
    if (!['http:', 'https:'].includes(url.protocol) || url.origin !== origin || isAdminPath(url.pathname) || /^\/(?:api|_next)(?:\/|$)/.test(url.pathname) || /\.(?:png|jpe?g|webp|svg|gif|ico|pdf|zip|exe|txt|xml|mp4)$/i.test(url.pathname)) return href;
    const next = previewSiteStyle(url.pathname, url.searchParams) || preview;
    url.searchParams.set('homeVersion', next);
    return `${url.pathname}${url.search}${url.hash}`;
  } catch { return href; }
}
