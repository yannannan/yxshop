import type { VisitDevice } from './site-analysis';

export type VisitorGroup = { day: string; ip: string };
export type DailyVisitor = VisitorGroup & {
  customerId: string; countries: string[]; devices: VisitDevice[]; browsers: string[];
  durationSeconds: number | null; measuredVisits: number; visits: number; pages: number; firstAt: string; lastAt: string;
};
export type VisitorSummary = { uniqueIps: number; pageviews: number; countries: number; averageDurationSeconds: number | null; measuredVisits: number };
export type VisitorPage = { rows: DailyVisitor[]; total: number; page: number; pageSize: number; from: string; to: string; activityReady: boolean; summary: VisitorSummary };
export type VisitorDetail = { id: string; ip: string; country: string; device: VisitDevice; browser: string; module: string; path: string; durationSeconds: number | null; at: string };
export type VisitorDetailPage = { rows: VisitorDetail[]; total: number; page: number; pageSize: number; customerId: string; activityReady: boolean };
export function visitorDay(value = Date.now()) { return new Date(value + 8 * 3600000).toISOString().slice(0, 10); }
export function visitorTime(value: string) {
  if (!Number.isFinite(Date.parse(value))) return '—';
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone:'Asia/Shanghai', year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit', second:'2-digit', hourCycle:'h23' }).formatToParts(new Date(value));
  const part = (name: string) => parts.find(item => item.type === name)?.value;
  return `${part('year')}-${part('month')}-${part('day')} ${part('hour')}:${part('minute')}:${part('second')}`;
}
