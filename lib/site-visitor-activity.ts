import type { env } from '@/db/mysql-runtime';

type Database = Pick<typeof env.DB, 'prepare'>;
export const missingVisitorTable = (error: unknown) => (error as { code?: string })?.code === 'ER_NO_SUCH_TABLE';
export function visitCountry(request: Request, header = process.env.SITE_TRACKING_COUNTRY_HEADER || '') {
  if (!['cf-ipcountry', 'x-country-code'].includes(header)) return '';
  const code = request.headers.get(header)?.trim().toUpperCase() || '';
  return /^[A-Z]{2}$/.test(code) && !['XX', 'ZZ'].includes(code) ? code : '';
}
export async function saveVisitActivity(db: Database, siteId: string, eventId: string, seconds: number, module: string, time: string) {
  try {
    await db.prepare('INSERT INTO site_analysis_visit_activity (site_id,event_id,duration_seconds,page_module,updated_at) VALUES (?,?,?,?,?) ON DUPLICATE KEY UPDATE duration_seconds=GREATEST(duration_seconds,VALUES(duration_seconds)),updated_at=VALUES(updated_at)').bind(siteId, eventId, seconds, module, time).run();
  } catch (error) { if (!missingVisitorTable(error)) throw error; }
}
