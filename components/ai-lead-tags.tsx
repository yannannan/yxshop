'use client';
import { useId, useState } from 'react';
import { PlusIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { useI18n } from './language-provider';
import { addLeadTags } from '../lib/ai-lead-management';
import type { LocalizedText } from '../lib/ai-workspace-design';

export function LeadTagList({ tags, max = 3 }: { tags: LocalizedText[]; max?: number }) {
  const { locale } = useI18n(), names = tags.map(tag => locale === 'en' ? tag.en : tag.zh);
  return <span className="lm-tags" title={names.join(' / ')}>{tags.length ? <>{names.slice(0, max).map(name => <span key={name}>{name}</span>)}{names.length > max && <small>+{names.length - max}</small>}</> : <span className="lm-tag-empty">{locale === 'en' ? 'No tags' : '暂无标签'}</span>}</span>;
}
export function LeadTagsEditor({ tags, onChange }: { tags: LocalizedText[]; onChange: (tags: LocalizedText[]) => void }) {
  const { locale } = useI18n(), id = useId(), [value, setValue] = useState(''), [error, setError] = useState('');
  const tx = (zh: string, en: string) => locale === 'en' ? en : zh;
  function add() {
    const result = addLeadTags(tags, value);
    if (result.error) { setError(result.error === 'empty' ? tx('请输入标签。', 'Enter a tag.') : result.error === 'long' ? tx('单个标签最多30字。', 'Each tag can contain up to 30 characters.') : result.error === 'limit' ? tx('每个客户最多20个标签。', 'Use up to 20 tags per customer.') : tx('标签已存在。', 'This tag already exists.')); return; }
    onChange(result.tags); setValue(''); setError('');
  }
  return <fieldset className="lm-tag-editor"><legend>{tx('客户标签', 'Customer tags')}<small>{tags.length}/20</small></legend><div className="lm-tag-editor-list">{tags.map((tag, index) => <span key={tag.zh + ':' + tag.en}>{locale === 'en' ? tag.en : tag.zh}<button type="button" aria-label={tx(`移除标签 ${tag.zh}`, `Remove tag ${tag.en}`)} onClick={() => { onChange(tags.filter((_, i) => i !== index)); setError(''); }}><XMarkIcon aria-hidden="true" /></button></span>)}</div><div className="lm-tag-entry"><input id={id + '-tag'} aria-label={tx('输入客户标签', 'Enter customer tags')} maxLength={600} value={value} onChange={event => { setValue(event.target.value); setError(''); }} onKeyDown={event => { if (event.nativeEvent.isComposing) return; if (event.key === 'Enter') { event.preventDefault(); add(); } }} placeholder={tx('输入标签，回车添加；多个用逗号分隔', 'Enter tags; use commas to add several')} aria-invalid={Boolean(error)} aria-describedby={error ? id + '-error' : undefined} /><button type="button" className="lm-button" onClick={add}><PlusIcon aria-hidden="true" />{tx('添加标签', 'Add tags')}</button></div>{error && <p id={id + '-error'} className="lm-tag-error" role="alert">{error}</p>}</fieldset>;
}
