import type { env } from '@/db/mysql-runtime';

type Database = Pick<typeof env.DB, 'prepare'>;
export const missingVisitorTable = (error: unknown) => (error as { code?: string })?.code === 'ER_NO_SUCH_TABLE';
export async function saveVisitActivity(db: Database, siteId: string, eventId: string, seconds: number, module: string, time: string) {
  try {
    await db.prepare('INSERT INTO site_analysis_visit_activity (site_id,event_id,duration_seconds,page_module,updated_at) VALUES (?,?,?,?,?) ON DUPLICATE KEY UPDATE duration_seconds=GREATEST(duration_seconds,VALUES(duration_seconds)),updated_at=VALUES(updated_at)').bind(siteId, eventId, seconds, module, time).run();
  } catch (error) { if (!missingVisitorTable(error)) throw error; }
}
