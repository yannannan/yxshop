'use client';
import { useEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { parseSiteStyle, previewHref, type SiteStyle } from '../lib/site-style';
import { SiteStyleContext } from './site-style-context';

export function SiteStyleProvider({ initialStyle, initialTechLogos = {}, preview, children }: { initialStyle: SiteStyle; initialTechLogos?: Record<string, string>; preview?: SiteStyle; children: ReactNode }) {
  const [selected, setSelected] = useState(initialStyle), pathname = usePathname(), checked = useRef(0);
  const router = useRouter(), previousStyle = useRef(initialStyle);
  const [techToolLogos, setTechToolLogos] = useState(initialTechLogos);
  const style = preview || selected;
  useEffect(() => { document.body.dataset.siteStyle = style; }, [style]);
  useEffect(() => {
    if (preview) return;
    const controller = new AbortController();
    async function refresh(force = false) {
      if (!force && Date.now() - checked.current < 3000) return;
      checked.current = Date.now();
      try {
        const response = await fetch('/api/homepage-display', { cache: 'no-store', signal: controller.signal });
        if (!response.ok) return;
        const settings = await response.json() as { style?: unknown; techToolLogos?: Record<string, string> };
        if (!controller.signal.aborted) {
          const next = parseSiteStyle(settings.style) || 'tech';
          const changed = previousStyle.current !== next; previousStyle.current = next;
          setSelected(next); setTechToolLogos(settings.techToolLogos || {});
          if (changed && pathname === '/') router.refresh();
        }
      } catch { /* Keep the server-rendered style if the network is unavailable. */ }
    }
    void refresh();
    const focus = () => { void refresh(true); };
    window.addEventListener('focus', focus);
    window.addEventListener('pageshow', focus);
    window.addEventListener('yx-site-settings-changed', focus);
    return () => { controller.abort(); window.removeEventListener('focus', focus); window.removeEventListener('pageshow', focus); window.removeEventListener('yx-site-settings-changed', focus); };
  }, [pathname, preview, router]);
  function preservePreview(event: MouseEvent<HTMLDivElement>) {
    if (!preview || !(event.target instanceof Element)) return;
    const anchor = event.target.closest<HTMLAnchorElement>('a[href]');
    if (!anchor || anchor.closest('[data-admin-ui]') || anchor.hasAttribute('download')) return;
    const href = anchor.getAttribute('href') || '', next = previewHref(href, preview, window.location.origin);
    if (next === href) return;
    anchor.href = next;
    if (event.button === 0 && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey && (!anchor.target || anchor.target === '_self')) { event.preventDefault(); window.location.assign(next); }
  }
  const value = useMemo(() => ({ style, preview, techToolLogos }), [style, preview, techToolLogos]);
  return <SiteStyleContext.Provider value={value}><div data-site-scope={style} style={{ display: 'contents' }} onClickCapture={preservePreview}>{children}</div></SiteStyleContext.Provider>;
}
