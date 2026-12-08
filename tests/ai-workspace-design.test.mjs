import test from 'node:test';
import assert from 'node:assert/strict';
import { convertProspect, filterProspects, sampleCustomers, sampleProspects, websitePreview, workspaceDataMenuOrder, reorderWorkspaceDataMenu } from '../lib/ai-workspace-design.ts';
import { defaultLeadFilters, filterManagedLeads, leadFieldState, leadFieldCoverage, managedLeadCounts } from '../lib/ai-lead-management.ts';

test('AI线索筛选组合任务、平台、状态与提示词，字段区分未获取和未勾选，不改写原数据', () => {
  const first = { ...sampleProspects[0], score: 0, email: '', discovery: { ...sampleProspects[0].discovery, taskId: 7, prompt: '高精度渠道搜索', fields: ['name', 'phone'] } };
  const records = [first, ...sampleProspects.slice(1)], original = structuredClone(records);
  assert.equal(leadFieldState(first, 'phone').state, 'missing'); assert.equal(leadFieldState(first, 'email').state, 'unselected');
  assert.deepEqual(leadFieldCoverage(first), { available: 1, requested: 2 });
  assert.equal(filterManagedLeads(records, { ...defaultLeadFilters, search: '高精度', task: 'task:7', platform: 'Facebook' }, 'zh-CN').length, 1);
  assert.equal(filterManagedLeads(records, { ...defaultLeadFilters, task: 'task:7', segment: 'contactable' }, 'en').length, 0);
  assert.equal(filterManagedLeads(records, { ...defaultLeadFilters, search: 'DEMO_ACCOUNT_002' }, 'en').length, 1);
  assert.equal(filterManagedLeads(records, { ...defaultLeadFilters, search: '北美' }, 'en').length, 1);
  assert.equal(filterManagedLeads(records, { ...defaultLeadFilters, sort: 'score' }, 'en').at(-1).id, first.id);
  assert.equal(managedLeadCounts(records).contactable, 3); assert.equal(managedLeadCounts(records).priority, 3);
  assert.deepEqual(records, original);
});

test('菜单排序移动目标位置并保留全部菜单，不改写原数组，未知菜单不影响顺序', () => {
  const original = [...workspaceDataMenuOrder];
  const moved = reorderWorkspaceDataMenu(original, 'statistics', 'customers');
  assert.deepEqual(moved, ['leads', 'statistics', 'customers', 'history', 'campaigns', 'sites', 'operations']);
  assert.deepEqual(original, [...workspaceDataMenuOrder]); assert.equal(new Set(moved).size, original.length);
  assert.deepEqual(reorderWorkspaceDataMenu(moved, 'statistics', 'operations'), ['leads', 'customers', 'history', 'campaigns', 'sites', 'operations', 'statistics']);
  assert.deepEqual(reorderWorkspaceDataMenu(original, 'unknown', 'leads'), original);
  assert.deepEqual(reorderWorkspaceDataMenu(original, 'leads', 'leads'), original);
});

test('线索转客户保留来源与备注，重复操作不增加客户也不改写原始数据', () => {
  const prospect = { ...sampleProspects[0], note: 'Follow up next week' };
  const result = convertProspect(sampleCustomers, prospect);
  assert.equal(result.length, sampleCustomers.length + 1);
  assert.equal(result[0].status, 'converted');
  assert.equal(result[0].platform, prospect.platform);
  assert.equal(result[0].note, prospect.note);
  assert.equal(convertProspect(result, prospect), result);
  assert.equal(convertProspect(result, { ...prospect, id: 'other', email: prospect.email.toUpperCase() }), result);
  assert.equal(sampleProspects[0].status, 'qualified');
});

test('没有邮箱的两条线索可分别转客户，不因缺失字段合并', () => {
  const first = { ...sampleProspects[0], email: '' }, second = { ...sampleProspects[1], email: '' };
  const result = convertProspect(convertProspect([], first), second);
  assert.equal(result.length, 2);
});

test('平台数据搜索结合状态过滤，空结果和中英文行业字段可正确匹配', () => {
  assert.equal(filterProspects(sampleProspects, '  FACEBOOK ', 'qualified', 'zh-CN').length, 1);
  assert.equal(filterProspects(sampleProspects, '眼科', 'all', 'zh-CN').length, 1);
  assert.equal(filterProspects(sampleProspects, 'Ophthalmic', 'all', 'en').length, 1);
  assert.equal(filterProspects(sampleProspects, 'nonexistent', 'all', 'en').length, 0);
});

test('建站预览转义用户资料，保留业务文字并按语言和网站类型切换', () => {
  const input = { brand: '<script>alert(1)</script>', business: 'A&B', description: '<img src=x onerror=alert(2)>', language: 'en', style: 'teal', kind: 'trade' };
  const html = websitePreview(input);
  assert.ok(html.includes('&lt;script&gt;'));
  assert.ok(html.includes('A&amp;B'));
  assert.ok(html.includes('&lt;img'));
  assert.ok(!html.includes('<script>'));
  assert.ok(html.includes('lang="en"'));
  assert.ok(html.includes('Global partnerships'));
  assert.ok(html.includes('#087e83'));
  assert.ok(websitePreview({ ...input, language: 'zh-CN', kind: 'landing' }).includes('让每一次了解'));
});
