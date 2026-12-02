import { isIP } from 'node:net';
import type { env } from '@/db/mysql-runtime';
import type { VisitClient, VisitDetails, VisitDevice } from './site-analysis';

type Database = Pick<typeof env.DB, 'prepare'>;
const missingTable = (error: unknown) => (error as { code?: string })?.code === 'ER_NO_SUCH_TABLE';

// The edge proxy must overwrite this header, and the app port must be private.
// Never accept a claimed IP from the event body or an arbitrary fallback header.
export function visitIp(request: Request, header = process.env.SITE_TRACKING_IP_HEADER ?? 'x-real-ip') {
  if (!['x-real-ip', 'cf-connecting-ip', 'x-forwarded-for'].includes(header)) return '';
  const raw = request.headers.get(header) || '';
  if (raw.length > 4096) return '';
  const value = (header === 'x-forwarded-for' ? raw.split(',').at(-1) || '' : raw).trim();
  if (!isIP(value)) return '';
  if (/^::ffff:\d+\.\d+\.\d+\.\d+$/i.test(value)) return value.slice(7);
  return isIP(value) === 6 ? new URL(`http://[${value}]/`).hostname.slice(1, -1) : value;
}

export function visitClient(request: Request, hint: unknown): VisitClient {
  const ua = (request.headers.get('user-agent') || '').slice(0, 2048);
  const client = hint && typeof hint === 'object' ? hint as Record<string, unknown> : {};
  const ipad = /iPad/i.test(ua) || (/Macintosh/i.test(ua) && client.platform === 'MacIntel' && typeof client.touchPoints === 'number' && client.touchPoints > 1 && client.touchPoints <= 20);
  const device: VisitDevice = ipad ? 'ipad' : /Tablet|PlayBook|Silk\//i.test(ua) || /Android/i.test(ua) && !/Mobile/i.test(ua) ? 'tablet' : /Mobile|iPhone|iPod|Android|Windows Phone/i.test(ua) ? 'mobile' : /Windows|Macintosh|X11|Linux|CrOS/i.test(ua) ? 'desktop' : 'unknown';
  const rules: [string, RegExp][] = [
    ['WeChat', /MicroMessenger\/([\d.]+)/i], ['QQ Browser', /(?:MQQBrowser|QQBrowser)\/([\d.]+)/i],
    ['Edge', /(?:EdgA|EdgiOS|Edg|Edge)\/([\d.]+)/i], ['Opera', /(?:OPR|OPiOS|Opera)\/([\d.]+)/i],
    ['Samsung Internet', /SamsungBrowser\/([\d.]+)/i], ['UC Browser', /UCBrowser\/([\d.]+)/i],
    ['Firefox', /(?:Firefox|FxiOS)\/([\d.]+)/i], ['Android WebView', /Version\/([\d.]+).*Chrome\/.*Mobile Safari\//i],
    ['Chrome', /(?:Chrome|CriOS)\/([\d.]+)/i], ['Safari', /Version\/([\d.]+).*Safari\//i],
    ['Internet Explorer', /(?:MSIE\s|rv:)([\d.]+)/i],
  ];
  for (const [browser, expression] of rules) {
    const match = expression.exec(ua);
    if (match) return { ip: visitIp(request), device, browser, browserVersion: match[1].slice(0, 40) };
  }
  return { ip: visitIp(request), device, browser: 'Unknown', browserVersion: '' };
}

export async function saveVisitClient(db: Database, siteId: string, eventId: string, client: VisitClient) {
  try {
    await db.prepare('INSERT IGNORE INTO site_analysis_visit_clients (site_id,event_id,client_ip,device_type,browser_name,browser_version) VALUES (?,?,?,?,?,?)').bind(siteId, eventId, client.ip, client.device, client.browser, client.browserVersion).run();
  } catch (error) {
    // Old deployments keep their existing page-view collection until SQL 18 runs.
    if (!missingTable(error)) throw error;
  }
}

export async function visitClientStatistics(db: Database, siteId: string, since: string, pageviews: number): Promise<VisitDetails> {
  const from = 'FROM site_analysis_visits v LEFT JOIN site_analysis_visit_clients c ON c.site_id=v.site_id AND c.event_id=v.event_id WHERE v.site_id=? AND v.created_at>=?';
  const share = (count: number) => pageviews ? Math.round(count / pageviews * 1000) / 10 : 0;
  try {
    const [totals, devices, browsers, visits] = await Promise.all([
      db.prepare(`SELECT COUNT(DISTINCT NULLIF(c.client_ip,'')) AS uniqueIps ${from}`).bind(siteId, since).first<{ uniqueIps: number }>(),
      db.prepare(`SELECT COALESCE(c.device_type,'unknown') AS device,COUNT(*) AS pageviews ${from} GROUP BY device ORDER BY pageviews DESC,device`).bind(siteId, since).all<{ device: VisitDevice; pageviews: number }>(),
      db.prepare(`SELECT COALESCE(c.browser_name,'Unknown') AS browser,COUNT(*) AS pageviews ${from} GROUP BY browser ORDER BY pageviews DESC,browser`).bind(siteId, since).all<{ browser: string; pageviews: number }>(),
      db.prepare(`SELECT v.event_id AS id,v.page_path AS path,v.channel,v.created_at AS at,COALESCE(c.client_ip,'') AS ip,COALESCE(c.device_type,'unknown') AS device,COALESCE(c.browser_name,'Unknown') AS browser,COALESCE(c.browser_version,'') AS browserVersion ${from} ORDER BY v.created_at DESC,v.event_id DESC LIMIT 100`).bind(siteId, since).all<VisitDetails['recentVisits'][number]>(),
    ]);
    return { visitorDetailsReady: true, uniqueIps: Number(totals?.uniqueIps || 0), devices: devices.results.map(row => ({ ...row, pageviews: Number(row.pageviews), share: share(Number(row.pageviews)) })), browsers: browsers.results.map(row => ({ ...row, pageviews: Number(row.pageviews), share: share(Number(row.pageviews)) })), recentVisits: visits.results };
  } catch (error) {
    if (!missingTable(error)) throw error;
    return { visitorDetailsReady: false, uniqueIps: 0, devices: [], browsers: [], recentVisits: [] };
  }
}
