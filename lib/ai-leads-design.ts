export const acquisitionPlatforms = [
  { id: 'douyin', zh: '抖音', en: 'Douyin', region: 'china', mark: '抖', color: '#fb82ad', logo: '/media/platform-brands/douyin.ico' },
  { id: 'tiktok', zh: 'TikTok', en: 'TikTok', region: 'global', mark: 'Tk', color: '#68e6e0', logo: '/media/platform-brands/tiktok.png' },
  { id: 'facebook', zh: 'Facebook', en: 'Facebook', region: 'global', mark: 'f', color: '#80aaff', logo: '/media/platform-brands/facebook.ico' },
  { id: 'instagram', zh: 'Instagram', en: 'Instagram', region: 'global', mark: 'Ig', color: '#d74e99', logo: '/media/platform-brands/instagram.png' },
  { id: 'youtube', zh: 'YouTube', en: 'YouTube', region: 'global', mark: '▶', color: '#ff8b9b', logo: '/media/platform-brands/youtube.png' },
  { id: 'whatsapp', zh: 'WhatsApp', en: 'WhatsApp', region: 'global', mark: 'W', color: '#79e3ae', logo: '/media/platform-brands/whatsapp.webp' },
  { id: 'alibaba', zh: '阿里巴巴国际站', en: 'Alibaba.com', region: 'global', mark: 'A', color: '#ffbb85', logo: '/media/platform-brands/alibaba.png' },
  { id: 'taobao', zh: '淘宝', en: 'Taobao', region: 'china', mark: '淘', color: '#ffa76f', logo: '/media/platform-brands/taobao.png' },
  { id: 'jd', zh: '京东', en: 'JD.com', region: 'china', mark: '京', color: '#ff8b91', logo: '/media/platform-brands/jd.ico' },
  { id: '1688', zh: '1688', en: '1688', region: 'china', mark: '1688', color: '#ffbd77', logo: '/media/platform-brands/1688.ico' },
  { id: 'boss', zh: 'BOSS直聘', en: 'BOSS Zhipin', region: 'china', mark: 'B', color: '#6dd9cb', logo: '/media/platform-brands/boss.ico' },
  { id: 'linkedin', zh: '领英 LinkedIn', en: 'LinkedIn', region: 'global', mark: 'in', color: '#8ac7fa', logo: '/media/platform-brands/linkedin.ico' },
  { id: 'website', zh: '企业官网与代理商', en: 'Business sites & distributors', region: 'both', mark: '↗', color: '#b6acff', logo: '/media/ai-workspace/icons/website.png' },
  { id: 'amazon', zh: '亚马逊 Amazon', en: 'Amazon', region: 'global', mark: 'a', color: '#ff9900', logo: '/media/platform-brands/amazon.png' },
  { id: 'ebay', zh: 'eBay', en: 'eBay', region: 'global', mark: 'e', color: '#3669cb', logo: '/media/platform-brands/ebay.png' },
] as const;
export const acquisitionFields = [
  { id: 'avatar', zh: '头像', en: 'Avatar' }, { id: 'name', zh: '账号名称', en: 'Account name' },
  { id: 'accountId', zh: '账号ID', en: 'Account ID' }, { id: 'phone', zh: '手机号', en: 'Phone number' },
  { id: 'bio', zh: '主页介绍', en: 'Profile bio' }, { id: 'email', zh: '邮箱', en: 'Email' },
] as const;
export type AcquisitionPlatform = typeof acquisitionPlatforms[number]['id'];
export type AcquisitionField = typeof acquisitionFields[number]['id'];
export type AcquisitionExecution = { mode: 'immediate' | 'daily'; startTime: string; endTime: string };
export const defaultAcquisitionExecution: AcquisitionExecution = { mode: 'immediate', startTime: '09:00', endTime: '18:00' };
export type AcquisitionFocusProduct = { id: string; zh: string; en: string };
export const acquisitionFocusProducts: AcquisitionFocusProduct[] = [
  { id: 'ophthalmic', zh: '眼科设备', en: 'Ophthalmic equipment' },
  { id: 'electric-vehicles', zh: '电动车', en: 'Electric vehicles' },
  { id: 'machinery', zh: '工业机械', en: 'Industrial machinery' },
  { id: 'distributors', zh: '代理商／经销商', en: 'Agents / distributors' },
];
export type AcquisitionDraft = { keyword: string; quantity: number; platforms: AcquisitionPlatform[]; marketing: string; fields: AcquisitionField[]; execution?: AcquisitionExecution; focusProducts?: AcquisitionFocusProduct[] };
export const acquisitionQuantities = [10, 20, 50, 100, 200];
export const acquisitionPromptMaxLength = 30_000;
export function summarizeAcquisitionPrompt(prompt: string, maxLength = 96): string {
  const summary = prompt.trim().replace(/\s+/g, ' ');
  return summary.length > maxLength ? summary.slice(0, maxLength) + '…' : summary;
}
export type AcquisitionIssueKey = 'keyword' | 'quantity' | 'platforms' | 'marketing' | 'fields' | 'execution' | 'startTime' | 'endTime';
export function acquisitionDraftIssues(draft: AcquisitionDraft): Partial<Record<AcquisitionIssueKey, 'required' | 'tooLong' | 'invalid'>> {
  const issues: ReturnType<typeof acquisitionDraftIssues> = {};
  if (!draft.keyword.trim()) issues.keyword = 'required';
  else if (draft.keyword.length > acquisitionPromptMaxLength) issues.keyword = 'tooLong';
  if (!acquisitionQuantities.includes(draft.quantity)) issues.quantity = 'invalid';
  if (!draft.platforms.length) issues.platforms = 'required';
  else if (draft.platforms.some(id => !acquisitionPlatforms.some(platform => platform.id === id))) issues.platforms = 'invalid';
  if (draft.marketing.length > 500) issues.marketing = 'tooLong';
  if (!draft.fields.length) issues.fields = 'required';
  else if (draft.fields.some(id => !acquisitionFields.some(field => field.id === id))) issues.fields = 'invalid';
  const execution = draft.execution ?? defaultAcquisitionExecution;
  if (execution.mode !== 'immediate' && execution.mode !== 'daily') issues.execution = 'invalid';
  if (execution.mode === 'daily') {
    const validTime = (value: string) => typeof value === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
    if (!execution.startTime) issues.startTime = 'required';
    else if (!validTime(execution.startTime)) issues.startTime = 'invalid';
    if (!execution.endTime) issues.endTime = 'required';
    else if (!validTime(execution.endTime) || execution.startTime === execution.endTime) issues.endTime = 'invalid';
  }
  return issues;
}
export function acquisitionExecutionSummary(execution: AcquisitionExecution = defaultAcquisitionExecution, locale = 'zh-CN'): string {
  if (execution.mode === 'immediate') return locale === 'en' ? 'Run immediately' : '立即执行';
  if (!execution.startTime || !execution.endTime) return locale === 'en' ? 'Daily · Set a time window' : '每天执行 · 请设置时间段';
  const overnight = execution.endTime < execution.startTime;
  return locale === 'en' ? `Daily ${execution.startTime}–${execution.endTime}${overnight ? ' (next day)' : ''} · UTC+8` : `每天 ${execution.startTime}–${execution.endTime}${overnight ? '（次日）' : ''} · 北京时间`;
}
export function acquisitionDraftError(draft: AcquisitionDraft): AcquisitionIssueKey | null {
  return (Object.keys(acquisitionDraftIssues(draft))[0] as AcquisitionIssueKey | undefined) || null;
}
// Follow the last section that has reached the reading line beneath the sticky workflow.
export function acquisitionStepAtPosition(sections: ReadonlyArray<{ step: number; top: number }>, readingLine: number): number {
  return sections.reduce((current, section) => section.top <= readingLine ? section.step : current, 0);
}
