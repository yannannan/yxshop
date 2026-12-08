import { acquisitionFields, type AcquisitionField } from './ai-leads-design';
import type { LocalizedText, WorkspaceProspect } from './ai-workspace-design';

export function addLeadTags(current: LocalizedText[], input: string): { tags: LocalizedText[]; error: 'empty' | 'long' | 'limit' | 'duplicate' | null } {
  const names = input.split(/[,，;；\n]/).map(value => value.trim()).filter(Boolean);
  if (!names.length) return { tags: current, error: 'empty' };
  if (names.some(value => value.length > 30)) return { tags: current, error: 'long' };
  const next = [...current];
  for (const name of names) if (!next.some(tag => [tag.zh, tag.en].some(value => value.toLocaleLowerCase() === name.toLocaleLowerCase()))) next.push({ zh: name, en: name });
  if (next.length > 20) return { tags: current, error: 'limit' };
  return { tags: next, error: next.length === current.length ? 'duplicate' : null };
}
export function demoLeadAnnotation(platform: string, prompt: string, products: LocalizedText[] = []) {
  const summary = prompt.trim().replace(/\s+/g, ' ').slice(0, 140);
  const tags: LocalizedText[] = [{ zh: 'AI挖掘', en: 'AI discovery' }, ...products.map(product => ({ zh: product.zh.slice(0, 30), en: product.en.slice(0, 30) })), { zh: '待核验', en: 'To verify' }];
  return { aiNote: { zh: `按任务“${summary}”从 ${platform} 归集的线索样例。关注方向：${products.map(product => product.zh).join('、') || '按提示词匹配'}。建议核验主页资料、国家地区与联系方式后，再安排跟进。`, en: `Sample lead collected from ${platform} for “${summary}”. Focus: ${products.map(product => product.en).join(', ') || 'discovery prompt'}. Verify profile, location and contact details before following up.` }, tags: tags.filter((tag, index) => tags.findIndex(value => value.zh.toLocaleLowerCase() === tag.zh.toLocaleLowerCase()) === index).slice(0, 20) };
}
export function leadTimestamp(record: WorkspaceProspect, field: 'mined' | 'created') { return field === 'mined' ? record.minedAt || record.discovery?.capturedAt || '' : record.createdAt || ''; }

export type LeadSegment = 'all' | 'priority' | 'followup' | 'contactable';
export type LeadFilters = { search: string; status: string; platform: string; task: string; tag: string; segment: LeadSegment; sort: string };
export const defaultLeadFilters: LeadFilters = { search: '', status: 'all', platform: 'all', task: 'all', tag: 'all', segment: 'all', sort: 'recent' };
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
    && (filters.tag === 'all' || record.tags?.some(tag => tag.zh === filters.tag))
    && (filters.segment === 'all' || filters.segment === 'priority' && isPriorityLead(record) || filters.segment === 'followup' && record.status === 'followup' || filters.segment === 'contactable' && isContactableLead(record))
    && [record.name, record.accountId, record.phone, record.email, record.platform, record.industry.zh, record.industry.en, record.country?.zh, record.country?.en, record.region.zh, record.region.en, record.bio?.zh, record.bio?.en, record.aiNote?.zh, record.aiNote?.en, record.note, ...(record.tags?.flatMap(tag => [tag.zh, tag.en]) || []), record.discovery?.taskTitle, record.discovery?.prompt, ...(record.discovery?.focusProducts?.flatMap(product => [product.zh, product.en]) || [])].join(' ').toLocaleLowerCase().includes(needle));
  return filtered.sort((a, b) => filters.sort === 'score' ? b.score - a.score : filters.sort === 'name' ? a.name.localeCompare(b.name, locale) : (Date.parse(leadTimestamp(b, filters.sort === 'created' ? 'created' : 'mined')) || 0) - (Date.parse(leadTimestamp(a, filters.sort === 'created' ? 'created' : 'mined')) || 0));
}
