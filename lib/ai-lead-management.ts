import { acquisitionFields, type AcquisitionField } from './ai-leads-design';
import type { WorkspaceProspect } from './ai-workspace-design';

export type LeadSegment = 'all' | 'priority' | 'followup' | 'contactable';
export type LeadFilters = { search: string; status: string; platform: string; task: string; segment: LeadSegment; sort: string };
export const defaultLeadFilters: LeadFilters = { search: '', status: 'all', platform: 'all', task: 'all', segment: 'all', sort: 'recent' };
export function leadTaskKey(record: WorkspaceProspect) { return record.discovery?.taskId === undefined ? 'sample' : `task:${record.discovery.taskId}`; }
export function leadFieldState(record: WorkspaceProspect, field: AcquisitionField, locale = 'zh-CN') {
  const requested = !record.discovery || record.discovery.fields.includes(field);
  const value = field === 'avatar' ? record.avatarUrl : field === 'name' ? record.name.replace(' · 示例', '') : field === 'accountId' ? record.accountId : field === 'phone' ? record.phone : field === 'email' ? record.email : locale === 'en' ? record.bio?.en : record.bio?.zh;
  return { requested, value: requested ? value || '' : '', state: !requested ? 'unselected' : value ? 'available' : 'missing' } as const;
}
export function leadFieldCoverage(record: WorkspaceProspect) {
  const fields = acquisitionFields.filter(field => leadFieldState(record, field.id).requested);
  return { available: fields.filter(field => leadFieldState(record, field.id).state === 'available').length, requested: fields.length };
}
export function isPriorityLead(record: WorkspaceProspect) { return record.status !== 'converted' && (record.status === 'qualified' || record.score >= 85); }
export function isContactableLead(record: WorkspaceProspect) { return ['phone', 'email'].some(field => leadFieldState(record, field as AcquisitionField).state === 'available'); }
export function managedLeadCounts(records: WorkspaceProspect[]) {
  return { total: records.length, priority: records.filter(isPriorityLead).length, followup: records.filter(record => record.status === 'followup').length, contactable: records.filter(isContactableLead).length, converted: records.filter(record => record.status === 'converted').length, platforms: new Set(records.map(record => record.platform)).size };
}
export function filterManagedLeads(records: WorkspaceProspect[], filters: LeadFilters, locale: string) {
  const needle = filters.search.trim().toLocaleLowerCase();
  const filtered = records.filter(record => (filters.status === 'all' || record.status === filters.status)
    && (filters.platform === 'all' || record.platform === filters.platform) && (filters.task === 'all' || leadTaskKey(record) === filters.task)
    && (filters.segment === 'all' || filters.segment === 'priority' && isPriorityLead(record) || filters.segment === 'followup' && record.status === 'followup' || filters.segment === 'contactable' && isContactableLead(record))
    && [record.name, record.accountId, record.phone, record.email, record.platform, record.industry.zh, record.industry.en, record.region.zh, record.region.en, record.bio?.zh, record.bio?.en, record.discovery?.taskTitle, record.discovery?.prompt, ...(record.discovery?.focusProducts?.flatMap(product => [product.zh, product.en]) || [])].join(' ').toLocaleLowerCase().includes(needle));
  return filtered.sort((a, b) => filters.sort === 'score' ? b.score - a.score : filters.sort === 'name' ? a.name.localeCompare(b.name, locale) : (Date.parse(b.discovery?.capturedAt || '') || 0) - (Date.parse(a.discovery?.capturedAt || '') || 0));
}
