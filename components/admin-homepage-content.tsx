'use client';
/* eslint-disable @next/next/no-img-element -- Preview the exact image URL saved by the administrator. */
import { useState, type ChangeEvent } from 'react';
import { defaultHomepageContent, type HomepageContent, type HomeText } from '../lib/homepage-content';
import { sharedFooterBranding } from '../lib/site-footer';

type Props = { content: HomepageContent; disabled: boolean; onChange: (update: (current: HomepageContent) => HomepageContent) => void; onUpload: (busy: boolean) => void };
type Path = (string | number)[];

export function HomepageImageField({ label, value, disabled, onChange, onUpload, allowEmpty = false }: { label: string; value: string; disabled: boolean; onChange: (url: string) => void; onUpload: (busy: boolean) => void; allowEmpty?: boolean }) {
  const [uploading, setUploading] = useState(false), [notice, setNotice] = useState('');
  async function upload(file?: File) {
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) { setNotice('请选择 5MB 以内的 PNG、JPG 或 WebP 图片。'); return; }
    setUploading(true); onUpload(true); setNotice('');
    try {
      const body = new FormData(); body.set('file', file);
      const response = await fetch('/api/product-images', { method: 'POST', body });
      const result = await response.json() as { url?: string; message?: string };
      if (!response.ok || !result.url) throw new Error(result.message || '上传失败');
      onChange(result.url);
    } catch (error) { setNotice((error as Error).message || '图片上传失败，请重试。'); }
    finally { setUploading(false); onUpload(false); }
  }
  return <div className="homepage-image-field"><label>{label}<input value={value} disabled={disabled || uploading} maxLength={2048} onChange={event => onChange(event.target.value)} placeholder={allowEmpty ? '留空保留原有插画' : '站内路径或 HTTPS 图片地址'} /></label><div className="homepage-image-tools"><label className="homepage-upload-button">{uploading ? '正在上传…' : '上传图片'}<input type="file" accept="image/png,image/jpeg,image/webp" disabled={disabled || uploading} onChange={event => { void upload(event.target.files?.[0]); event.currentTarget.value = ''; }} /></label><small>PNG / JPG / WebP，最大 5MB；上传后还需保存首页设置。</small></div>{value && <img className="homepage-image-preview" src={value} alt={`${label}预览`} loading="lazy" />}{notice && <p role="alert">{notice}</p>}</div>;
}

export function HomepageContentEditor({ content, disabled, onChange, onUpload }: Props) {
  const [version, setVersion] = useState<'tech' | 'classic'>('tech'), [language, setLanguage] = useState<'zh' | 'en'>('zh');
  const defaults = defaultHomepageContent();
  const current = content[version];
  const footer = sharedFooterBranding(content.tech.footer);
  function set(path: Path, value: unknown) {
    onChange(previous => {
      const next = structuredClone(previous);
      let node: Record<string | number, unknown> = next as unknown as Record<string, unknown>;
      for (const key of path.slice(0, -1)) node = node[key] as Record<string | number, unknown>;
      node[path[path.length - 1]] = value;
      return next;
    });
  }
  function field(label: string, copy: HomeText, path: Path, multiline = false) {
    const props = { value: copy[language], disabled, maxLength: 1000, onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => set([...path, language], event.target.value) };
    return <label>{label}{multiline ? <textarea {...props} rows={2} /> : <input {...props} />}</label>;
  }
  function href(value: string, path: Path) { return <label>跳转地址<input value={value} disabled={disabled} maxLength={2048} onChange={event => set(path, event.target.value)} placeholder="例如 /tools 或 https://…" /></label>; }
  function image(label: string, value: string, path: Path, allowEmpty = false) { return <HomepageImageField label={label} value={value} disabled={disabled} onChange={url => set(path, url)} onUpload={onUpload} allowEmpty={allowEmpty} />; }
  return <div className="homepage-content-editor">
    <h3>两个首页的内容分别维护</h3><p className="homepage-settings-help">这里只编辑对应版本的内容，不会切换当前使用的首页。切换网站默认版本请到“首页版本”。中英文分别填写，图片与链接共用；保存后刷新前台生效。</p>
    <div className="homepage-content-toolbar"><div className="homepage-seo-language" role="group" aria-label="编辑哪个首页">{(['tech', 'classic'] as const).map(key => <button type="button" key={key} aria-pressed={version === key} onClick={() => setVersion(key)}>{key === 'tech' ? '科技版内容' : '经典版内容'}</button>)}</div><div className="homepage-seo-language" role="group" aria-label="首页内容语言"><button type="button" aria-pressed={language === 'zh'} onClick={() => setLanguage('zh')}>中文内容</button><button type="button" aria-pressed={language === 'en'} onClick={() => setLanguage('en')}>English content</button></div><a href={`/home/${version}`} target="_blank" rel="noopener noreferrer">查看已保存版本 ↗</a></div>
    {version === 'tech' && <fieldset disabled={disabled} className="homepage-content-block"><legend>服务区标题与更多按钮</legend><div className="homepage-content-fields"><label>上方小标题<input value={content.tech.eyebrow} maxLength={1000} onChange={event => set(['tech', 'eyebrow'], event.target.value)} /></label>{field('主标题', content.tech.title, ['tech', 'title'])}{field('说明', content.tech.description, ['tech', 'description'], true)}{field('更多按钮文字', content.tech.more.label, ['tech', 'more', 'label'])}{href(content.tech.more.href, ['tech', 'more', 'href'])}</div></fieldset>}
    <fieldset disabled={disabled} className="homepage-content-block"><legend>顶部两个频道入口</legend><div className="homepage-content-cards">{current.channels.map((channel, index) => <div className="homepage-content-card" key={index}><h4>频道 {index + 1}</h4>{field('频道名称', channel.title, [version, 'channels', index, 'title'])}{field('频道说明', channel.description, [version, 'channels', index, 'description'], true)}{href(channel.href, [version, 'channels', index, 'href'])}</div>)}</div></fieldset>
    {version === 'tech' && <fieldset disabled={disabled} className="homepage-content-block"><legend>六个核心服务入口</legend><p className="homepage-settings-help">可修改名称、介绍、图片、链接、显示状态和顺序，至少保留一个入口。默认图片会继续使用压缩后的 WebP。</p><div className="homepage-content-cards">{content.tech.entries.map((entry, index) => <div className="homepage-content-card" key={entry.key}><div className="homepage-content-card-heading"><h4>{index + 1}. {entry.title.zh || entry.key}</h4><label><input type="checkbox" checked={entry.enabled} onChange={event => set(['tech', 'entries', index, 'enabled'], event.target.checked)} />显示入口</label></div>{field('入口名称', entry.title, ['tech', 'entries', index, 'title'])}{field('入口介绍', entry.description, ['tech', 'entries', index, 'description'], true)}{href(entry.href, ['tech', 'entries', index, 'href'])}{image('入口图片', entry.image, ['tech', 'entries', index, 'image'])}<div className="homepage-content-actions"><button type="button" disabled={!index || disabled} onClick={() => onChange(previous => { const entries = [...previous.tech.entries]; [entries[index - 1], entries[index]] = [entries[index], entries[index - 1]]; return { ...previous, tech: { ...previous.tech, entries } }; })}>上移</button><button type="button" disabled={index === content.tech.entries.length - 1 || disabled} onClick={() => onChange(previous => { const entries = [...previous.tech.entries]; [entries[index], entries[index + 1]] = [entries[index + 1], entries[index]]; return { ...previous, tech: { ...previous.tech, entries } }; })}>下移</button><button type="button" onClick={() => set(['tech', 'entries', index, 'image'], defaults.tech.entries.find(row => row.key === entry.key)!.image)}>恢复默认图片</button></div></div>)}</div></fieldset>}
    {version === 'classic' && <><fieldset disabled={disabled} className="homepage-content-block"><legend>经典版宣传轮播</legend><div className="homepage-content-cards">{content.classic.banners.map((banner, index) => <div className="homepage-content-card" key={banner.key}><h4>轮播 {index + 1}</h4>{field('分类小标题', banner.eyebrow, ['classic', 'banners', index, 'eyebrow'])}{field('主标题', banner.title, ['classic', 'banners', index, 'title'])}{field('强调标题', banner.accent, ['classic', 'banners', index, 'accent'])}{field('宣传说明（可换行）', banner.description, ['classic', 'banners', index, 'description'], true)}{banner.features.map((copy, i) => <div key={i}>{field(`标签 ${i + 1}`, copy, ['classic', 'banners', index, 'features', i])}</div>)}{image('右侧宣传图片', banner.image, ['classic', 'banners', index, 'image'], true)}<small>清空图片地址即可恢复当前版本原有插画。</small>{field('入口按钮文字（留空不显示）', banner.link.label, ['classic', 'banners', index, 'link', 'label'])}{href(banner.link.href, ['classic', 'banners', index, 'link', 'href'])}</div>)}</div></fieldset><fieldset disabled={disabled} className="homepage-content-block"><legend>服务保障说明</legend><div className="homepage-content-cards">{content.classic.benefits.map((benefit, index) => <div className="homepage-content-card" key={index}>{field('保障标题', benefit.title, ['classic', 'benefits', index, 'title'])}{field('保障说明', benefit.description, ['classic', 'benefits', index, 'description'], true)}</div>)}</div></fieldset></>}
    <fieldset disabled={disabled} className="homepage-content-block"><legend>全站统一页脚</legend><p className="homepage-settings-help">两种版本及所有前台页面共用。品牌介绍点击后进入AI智能获客宣传页；“首页”和“AI智能获客”为固定导航。</p><div className="homepage-content-fields">{field('品牌名称', footer.brand, ['tech', 'footer', 'brand'])}{field('品牌介绍', footer.tagline, ['tech', 'footer', 'tagline'], true)}{field('版权文字', footer.copyright, ['tech', 'footer', 'copyright'])}</div><div className="homepage-content-cards">{content.tech.footer.links.map((link, index) => ['/', '/ai-leads', '/ai-leads/'].includes(link.href) ? null : <div className="homepage-content-card" key={index}>{field(`导航链接 ${index + 1} 名称`, link.label, ['tech', 'footer', 'links', index, 'label'])}{href(link.href, ['tech', 'footer', 'links', index, 'href'])}</div>)}</div></fieldset>
    <fieldset disabled={disabled} className="homepage-content-block"><legend>当前版本的客服入口与二维码</legend><div className="homepage-content-fields">{field('悬浮按钮名称', current.support.buttonLabel, [version, 'support', 'buttonLabel'])}{field('按钮小字', current.support.buttonHint, [version, 'support', 'buttonHint'])}{field('弹窗标题', current.support.title, [version, 'support', 'title'])}{field('弹窗说明', current.support.description, [version, 'support', 'description'], true)}{field('二维码下方提示', current.support.hint, [version, 'support', 'hint'])}{image('客服二维码图片', current.support.image, [version, 'support', 'image'])}</div></fieldset>
  </div>;
}
