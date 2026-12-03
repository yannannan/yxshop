import { NextResponse, type NextRequest } from 'next/server';
import { isAdminPath, previewSiteStyle } from './lib/site-style';

export function proxy(request: NextRequest) {
  if (/^\/(?:api|_next)(?:\/|$)/.test(request.nextUrl.pathname) || /\.(?:png|jpe?g|webp|svg|gif|ico|css|js|map|woff2?|ttf|txt|xml|pdf|zip|exe|mp4)$/i.test(request.nextUrl.pathname)) return NextResponse.next();
  const headers = new Headers(request.headers);
  headers.delete('x-yx-style-preview');
  headers.set('x-yx-admin-page', isAdminPath(request.nextUrl.pathname) ? '1' : '0');
  const preview = previewSiteStyle(request.nextUrl.pathname, request.nextUrl.searchParams);
  if (preview) headers.set('x-yx-style-preview', preview);
  const response = NextResponse.next({ request: { headers } });
  if (preview) response.headers.set('X-Robots-Tag', 'noindex, follow');
  return response;
}

export const config = { matcher: ['/:path*'] };
