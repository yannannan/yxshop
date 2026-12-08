export const siteSupportOpenEvent = 'yxshop-open-support';

export function openSiteSupport() {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(siteSupportOpenEvent));
}
