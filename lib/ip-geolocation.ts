import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { isIP } from 'node:net';
import { resolve } from 'node:path';
import { gunzipSync } from 'node:zlib';
import ipaddr from 'ipaddr.js';
import { Reader, type CountryResponse } from 'maxmind';

// Server-only, offline lookup. No request IP is sent to a third party.
export type IpLocation = Readonly<{ ip:string; countryCode:string; source:'dbip-lite' | 'trusted-proxy' }>;
let reader: Reader<CountryResponse> | undefined, databaseFailure: Error | undefined, warned = false;
const cache = new Map<string, IpLocation | null>();
const countryNames = new Intl.DisplayNames(['en'], { type:'region', fallback:'none' });

export function normalizeIpAddress(value: unknown) {
  if (typeof value !== 'string') return '';
  const ip = value.trim();
  if (ip.length > 45 || ip.includes('%') || !isIP(ip)) return '';
  const parsed = ipaddr.process(ip);
  return parsed.kind() === 'ipv4' ? parsed.toString() : new URL(`http://[${ip}]/`).hostname.slice(1, -1);
}
export function publicIpAddress(value: unknown) {
  const ip = normalizeIpAddress(value);
  return ip && ipaddr.parse(ip).range() === 'unicast' ? ip : '';
}
// The proxy must overwrite the configured header; never fall back to other headers.
export function requestClientIp(request: Request, header = process.env.SITE_TRACKING_IP_HEADER ?? 'x-real-ip') {
  if (!['x-real-ip','cf-connecting-ip','x-forwarded-for'].includes(header)) return '';
  const raw = request.headers.get(header) || '';
  if (raw.length > 4096) return '';
  return normalizeIpAddress(header === 'x-forwarded-for' ? raw.split(',').at(-1) || '' : raw);
}
export function normalizeCountryCode(value: unknown) {
  const code = typeof value === 'string' ? value.trim().toUpperCase() : '';
  return /^[A-Z]{2}$/.test(code) && !['XX','ZZ','EU','UN'].includes(code) && countryNames.of(code) ? code : '';
}
export function trustedProxyCountry(request: Request, header = process.env.SITE_TRACKING_COUNTRY_HEADER || '') {
  return ['cf-ipcountry','x-country-code'].includes(header) ? normalizeCountryCode(request.headers.get(header)) : '';
}
function database() {
  if (databaseFailure) throw databaseFailure;
  if (reader) return reader;
  try {
    const directory = resolve(process.cwd(), 'data/ip-geolocation');
    const metadata = JSON.parse(readFileSync(resolve(directory, 'database.json'), 'utf8')) as { sha256:string };
    const compressed = readFileSync(resolve(directory, 'dbip-country-lite.mmdb.gz'));
    if (createHash('sha256').update(compressed).digest('hex') !== metadata.sha256) throw Error('IP database checksum mismatch');
    reader = new Reader<CountryResponse>(gunzipSync(compressed, { maxOutputLength:40000000 }));
    if (reader.metadata.databaseType !== 'DBIP-Country-Lite') throw Error('Unexpected IP database edition');
    return reader;
  } catch (cause) { databaseFailure = cause instanceof Error ? cause : new Error('IP database unavailable'); throw databaseFailure; }
}
// Deployment/backfill checks fail explicitly; live tracking remains available on a lookup failure.
export function ipGeolocationDatabaseInfo() {
  const { databaseType, buildEpoch, ipVersion } = database().metadata;
  return { databaseType, buildEpoch, ipVersion };
}
export function lookupIpLocation(value: unknown): IpLocation | null {
  const ip = publicIpAddress(value);
  if (!ip) return null;
  if (cache.has(ip)) return cache.get(ip)!;
  try {
    const code = normalizeCountryCode(database().get(ip)?.country?.iso_code);
    const result: IpLocation | null = code ? Object.freeze({ ip, countryCode:code, source:'dbip-lite' }) : null;
    if (cache.size >= 5000) cache.delete(cache.keys().next().value!);
    cache.set(ip, result); return result;
  } catch {
    if (!warned) { warned = true; console.warn('本地IP归属地库不可用，请运行 pnpm ip:check 检查；访问统计继续记录，国家暂列未知。'); }
    return null;
  }
}
export function requestIpLocation(request: Request, ip = requestClientIp(request)): IpLocation | null {
  const countryCode = trustedProxyCountry(request), normalized = normalizeIpAddress(ip);
  return countryCode ? Object.freeze({ ip:normalized, countryCode, source:'trusted-proxy' }) : lookupIpLocation(normalized);
}
