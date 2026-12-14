import { lookupIpLocation, normalizeIpAddress } from './ip-geolocation';

// Query-only preparation. The returned SQL is reviewed/executed separately.
export const visitorCountryIpQuery = "SELECT DISTINCT c.client_ip AS ip FROM site_analysis_visits v JOIN site_analysis_visit_clients c ON c.site_id=v.site_id AND c.event_id=v.event_id WHERE v.country_code='' AND c.client_ip<>'' AND c.client_ip>? AND v.created_at<=? ORDER BY c.client_ip LIMIT 1000";
export async function generateVisitorCountrySql(
  readPage: (after:string, cutoff:string) => Promise<{ ip:string }[]>,
  emit: (sql:string) => Promise<void>,
  cutoff = new Date().toISOString(),
) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(cutoff) || !Number.isFinite(Date.parse(cutoff))) throw Error('Invalid backfill cutoff');
  await emit(`-- 仅回填已保存有效公网IP、且国家为空的历史页面访问。\n-- 来源：DB-IP Country Lite；当前归属地不能保证代表历史时点。\n-- 不覆盖已有国家，不修改IP、日期、时长、用户、积分，不需要新增永久表。\n-- 生成截止时间：${cutoff}；须在生成本SQL的同一业务数据库执行。\nSET NAMES utf8mb4;\nCREATE TEMPORARY TABLE yx_visitor_country_backfill (client_ip VARCHAR(45) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,country_code CHAR(2) CHARACTER SET ascii NOT NULL);\n`);
  let after = '', scannedIps = 0, matchedIps = 0;
  for (;;) {
    const rows = await readPage(after, cutoff);
    if (!rows.length) break;
    const last = rows.at(-1)!.ip;
    if (last === after) throw Error('Backfill IP pagination did not advance');
    const values: string[] = [];
    for (const { ip } of rows) {
      scannedIps++;
      if (!normalizeIpAddress(ip)) continue;
      const location = lookupIpLocation(ip);
      if (!location) continue;
      // Keep the exact stored IP for the join, including older IPv6 representations.
      values.push(`('${ip}','${location.countryCode}')`); matchedIps++;
    }
    if (values.length) await emit('INSERT INTO yx_visitor_country_backfill (client_ip,country_code) VALUES\n' + values.join(',\n') + ';\n');
    after = last;
  }
  await emit(`START TRANSACTION;\nUPDATE site_analysis_visits v JOIN site_analysis_visit_clients c ON c.site_id=v.site_id AND c.event_id=v.event_id JOIN yx_visitor_country_backfill m ON BINARY c.client_ip=m.client_ip SET v.country_code=m.country_code WHERE v.country_code='' AND v.created_at<='${cutoff}';\nSELECT ROW_COUNT() AS backfilled_visits;\nCOMMIT;\nDROP TEMPORARY TABLE yx_visitor_country_backfill;\n-- 扫描IP：${scannedIps}；可识别：${matchedIps}；保留未知：${scannedIps - matchedIps}。\n`);
  return { scannedIps, matchedIps, skippedIps:scannedIps - matchedIps, cutoff };
}
