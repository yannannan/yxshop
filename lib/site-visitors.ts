import { createHash } from 'node:crypto';
import { isIP } from 'node:net';
import { env } from '@/db/mysql-runtime';
import { lockPointsUser } from './points-service';
import { ownedManagedSite } from './site-management-service';
import { SiteAnalysisError } from './site-analysis';
import { missingVisitorTable } from './site-visitor-activity';
import { visitorDay, type DailyVisitor, type VisitorGroup, type VisitorPage, type VisitorDetail, type VisitorDetailPage } from './site-visitor-types';

const dayExpression = "DATE_FORMAT(DATE_ADD(CAST(REPLACE(LEFT(v.created_at,19),'T',' ') AS DATETIME),INTERVAL 8 HOUR),'%Y-%m-%d')";
const join = 'FROM site_analysis_visits v JOIN site_analysis_visit_clients c ON c.site_id=v.site_id AND c.event_id=v.event_id';
const activityJoin = ' LEFT JOIN site_analysis_visit_activity a ON a.site_id=v.site_id AND a.event_id=v.event_id';
const customerId = (site: string, ip: string) => 'V' + createHash('sha256').update(`${site}\0${ip}`).digest('hex').slice(0, 12).toUpperCase();
function day(value: unknown) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value < '2000-01-01' || value > '2100-12-31' || !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value) throw new SiteAnalysisError('统计日期不正确');
  return value;
}
function bounds(value: string) { const start = Date.parse(value + 'T00:00:00+08:00'); return [new Date(start).toISOString(), new Date(start + 86400000).toISOString()] as const; }
function group(value: unknown): VisitorGroup {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new SiteAnalysisError('访客选择不正确');
  const { day: date, ip } = value as Record<string, unknown>;
  if (typeof ip !== 'string' || !isIP(ip)) throw new SiteAnalysisError('访客IP不正确');
  const canonical = isIP(ip) === 6 ? new URL(`http://[${ip}]/`).hostname.slice(1, -1) : ip;
  return { day: day(date), ip: canonical };
}
function pagination(query: URLSearchParams) {
  const page = Number(query.get('page') || 1), pageSize = Number(query.get('pageSize') || 20);
  if (!Number.isSafeInteger(page) || page < 1 || page > 1000000 || ![20, 50, 100].includes(pageSize)) throw new SiteAnalysisError('分页参数不正确');
  return { page, pageSize };
}
function missingDetails(error: unknown): never {
  if (missingVisitorTable(error)) throw new SiteAnalysisError('访客明细尚未初始化，请管理员执行18号增量SQL。', 503);
  throw error;
}
export async function dailyVisitors(userId: number, siteId: string, query: URLSearchParams): Promise<VisitorPage> {
  await ownedManagedSite(userId, siteId);
  const from = day(query.get('from') || visitorDay(Date.now() - 29 * 86400000)), to = day(query.get('to') || visitorDay());
  if (from > to || Date.parse(to) - Date.parse(from) > 365 * 86400000) throw new SiteAnalysisError('请选择不超过366天的统计日期范围');
  const search = (query.get('q') || '').trim();
  if (search.length > 45 || !/^[\da-f:.]*$/i.test(search)) throw new SiteAnalysisError('请输入IP地址或IP片段');
  const { page, pageSize } = pagination(query), values = [siteId, bounds(from)[0], bounds(to)[1], `%${search}%`];
  const where = " WHERE v.site_id=? AND v.created_at>=? AND v.created_at<? AND c.client_ip<>'' AND c.client_ip LIKE ?";
  try {
    const total = await env.DB.prepare(`SELECT COUNT(*) AS total FROM (SELECT c.client_ip ${join}${where} GROUP BY ${dayExpression},c.client_ip) visitor_groups`).bind(...values).first<{ total: number }>();
    async function rows(activity: boolean) {
      return env.DB.prepare(`SELECT ${dayExpression} AS day,c.client_ip AS ip,GROUP_CONCAT(DISTINCT NULLIF(v.country_code,'') ORDER BY v.country_code) AS countries,GROUP_CONCAT(DISTINCT c.device_type ORDER BY c.device_type) AS devices,GROUP_CONCAT(DISTINCT c.browser_name ORDER BY c.browser_name) AS browsers,${activity ? 'SUM(a.duration_seconds)' : 'NULL'} AS durationSeconds,${activity ? 'COUNT(a.duration_seconds)' : '0'} AS measuredVisits,COUNT(*) AS visits,COUNT(DISTINCT BINARY v.page_path) AS pages,MIN(v.created_at) AS firstAt,MAX(v.created_at) AS lastAt ${join}${activity ? activityJoin : ''}${where} GROUP BY day,c.client_ip ORDER BY day DESC,lastAt DESC,ip LIMIT ? OFFSET ?`).bind(...values, pageSize, (page - 1) * pageSize).all<Record<string, string | number | null>>();
    }
    async function summary(activity: boolean) {
      const counts = await env.DB.prepare(`SELECT COUNT(DISTINCT c.client_ip) AS uniqueIps,COUNT(*) AS pageviews,COUNT(DISTINCT NULLIF(v.country_code,'')) AS countries,${activity ? 'SUM(a.duration_seconds)' : 'NULL'} AS durationSeconds,${activity ? 'COUNT(a.duration_seconds)' : '0'} AS measuredVisits ${join}${activity ? activityJoin : ''}${where}`).bind(...values).first<Record<string, number | null>>();
      const measuredVisits = Number(counts?.measuredVisits || 0);
      return { uniqueIps:Number(counts?.uniqueIps || 0), pageviews:Number(counts?.pageviews || 0), countries:Number(counts?.countries || 0), measuredVisits, averageDurationSeconds:measuredVisits ? Math.round(Number(counts?.durationSeconds || 0) / measuredVisits * 10) / 10 : null };
    }
    let result, activityReady = true;
    try { result = await Promise.all([rows(true), summary(true)]); } catch (error) { if (!missingVisitorTable(error)) throw error; result = await Promise.all([rows(false), summary(false)]); activityReady = false; }
    return { rows: result[0].results.map(row => ({ ...row, customerId:customerId(siteId, String(row.ip)), countries:String(row.countries || '').split(',').filter(Boolean), devices:String(row.devices || 'unknown').split(',') as DailyVisitor['devices'], browsers:String(row.browsers || 'Unknown').split(','), durationSeconds:row.durationSeconds === null ? null : Number(row.durationSeconds), measuredVisits:Number(row.measuredVisits), visits:Number(row.visits), pages:Number(row.pages) })) as DailyVisitor[], summary:result[1], total:Number(total?.total || 0), page, pageSize, from, to, activityReady };
  } catch (error) { return missingDetails(error); }
}
export async function visitorDetails(userId: number, siteId: string, query: URLSearchParams): Promise<VisitorDetailPage> {
  await ownedManagedSite(userId, siteId);
  const selected = group({ day:query.get('day'), ip:query.get('ip') }), { page, pageSize } = pagination(query), values = [siteId, selected.ip, ...bounds(selected.day)];
  const where = ' WHERE v.site_id=? AND c.client_ip=? AND v.created_at>=? AND v.created_at<?';
  try {
    const total = await env.DB.prepare(`SELECT COUNT(*) AS total ${join}${where}`).bind(...values).first<{ total: number }>();
    async function rows(activity: boolean) {
      return env.DB.prepare(`SELECT v.event_id AS id,c.client_ip AS ip,v.country_code AS country,c.device_type AS device,c.browser_name AS browser,v.page_path AS path,v.created_at AS at,${activity ? 'a.duration_seconds' : 'NULL'} AS durationSeconds,${activity ? "COALESCE(a.page_module,'')" : "''"} AS module ${join}${activity ? activityJoin : ''}${where} ORDER BY v.created_at DESC,v.event_id DESC LIMIT ? OFFSET ?`).bind(...values, pageSize, (page - 1) * pageSize).all<VisitorDetail>();
    }
    let result, activityReady = true;
    try { result = await rows(true); } catch (error) { if (!missingVisitorTable(error)) throw error; result = await rows(false); activityReady = false; }
    return { rows:result.results.map(row => ({ ...row, durationSeconds:row.durationSeconds === null ? null : Number(row.durationSeconds) })), total:Number(total?.total || 0), page, pageSize, customerId:customerId(siteId, selected.ip), activityReady };
  } catch (error) { return missingDetails(error); }
}
export async function deleteVisitors(userId: number, siteId: string, selection: unknown) {
  if (!Array.isArray(selection) || !selection.length || selection.length > 100) throw new SiteAnalysisError('请勾选1至100条访客记录');
  const groups = selection.map(group);
  if (new Set(groups.map(row => `${row.day}:${row.ip}`)).size !== groups.length) throw new SiteAnalysisError('访客选择不能重复');
  return env.DB.transaction(async db => {
    await lockPointsUser(db, userId); await ownedManagedSite(userId, siteId, false, db);
    let deletedVisitors = 0, deletedVisits = 0;
    try {
      for (const row of groups) {
        const values = [siteId, row.ip, ...bounds(row.day)];
        const where = ' WHERE v.site_id=? AND c.client_ip=? AND v.created_at>=? AND v.created_at<?';
        const count = await db.prepare(`SELECT COUNT(*) AS total ${join}${where}`).bind(...values).first<{ total:number }>();
        if (!Number(count?.total)) continue;
        try { await db.prepare(`DELETE v,c,a ${join}${activityJoin}${where}`).bind(...values).run(); }
        catch (error) { if (!missingVisitorTable(error)) throw error; await db.prepare(`DELETE v,c ${join}${where}`).bind(...values).run(); }
        deletedVisitors++; deletedVisits += Number(count?.total);
      }
      await db.prepare("UPDATE site_analysis_integrations SET last_seen_at=COALESCE((SELECT MAX(created_at) FROM site_analysis_visits WHERE site_id=?),''),updated_at=? WHERE site_id=? AND user_id=?").bind(siteId, new Date().toISOString(), siteId, userId).run();
      return { deletedVisitors, deletedVisits };
    } catch (error) { return missingDetails(error); }
  });
}
