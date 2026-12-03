"use client";

import { useCallback, useEffect, useState } from 'react';
import { defaultHomepageDisplay, defaultHomepageSeo, homepageSections, orderItems, orderSections, paginate, validateHomepageDisplay, type HomepageDisplay, type HomepageItem, type HomepageSeoCopy } from '../lib/homepage-display';
import { buildPageMetadata, requiredSeoKeywords } from '../lib/page-seo';
import { CatalogPagination } from './catalog-pagination';
import { defaultHomepageContent, homepageContent } from '../lib/homepage-content';
import { effectiveHomepageSeo } from '../lib/homepage-seo';
import { HomepageContentEditor, HomepageImageField } from './admin-homepage-content';
import { defaultSiteFooterSettings } from '../lib/site-footer';

export function HomepageDisplayManagement() {
  const [config, setConfig] = useState<HomepageDisplay>(defaultHomepageDisplay);
  const [items, setItems] = useState<HomepageItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [scope, setScope] = useState('products');
  const [keyword, setKeyword] = useState('');
  const [page, setPage] = useState(1);
  const [tab, setTab] = useState<'version' | 'content' | 'seo' | 'catalog'>('version');
  const [uploads, setUploads] = useState(0);
  const handleUpload = useCallback((busy: boolean) => setUploads(current => Math.max(0, current + (busy ? 1 : -1))), []);
  const [seoLanguage, setSeoLanguage] = useState<'zh' | 'en'>('zh');
  const [keywordText, setKeywordText] = useState({ zh: '', en: '' });
  const seo = config.seo || defaultHomepageSeo();
  const footer = config.footer || defaultSiteFooterSettings();
  const seoCopy = seo[seoLanguage];
  const preview = buildPageMetadata('home', { origin: 'https://www.yxstar.shop', locale: seoLanguage === 'en' ? 'en' : 'zh-CN', title: seoCopy.title.trim() || undefined, description: seoCopy.description.trim() || undefined, keywords: keywordText[seoLanguage].split(/[,，、\n]/).map(word => word.trim()).filter(Boolean), images: seo.image ? [seo.image] : undefined });
  const load = useCallback(async () => {
    setLoading(true); setReady(false); setNotice('');
    try {
      const response = await fetch('/api/admin/homepage-display', { cache: 'no-store' });
      const result = await response.json() as { config?: unknown; items?: HomepageItem[]; message?: string };
      if (!response.ok) { setNotice(result.message || '配置读取失败'); return; }
      if (!validateHomepageDisplay(result.config) || !Array.isArray(result.items)) throw new Error('Invalid homepage data');
      const currentSeo = effectiveHomepageSeo(result.config.seo);
      setConfig({ ...result.config, style: result.config.style || 'tech', seo: currentSeo, content: homepageContent(result.config.content) });
      setKeywordText({ zh: currentSeo.zh.keywords.join('、'), en: currentSeo.en.keywords.join(', ') });
      setItems(result.items); setReady(true); setPage(1);
    } catch { setNotice('配置读取失败，请稍后重试。'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { const timer = window.setTimeout(() => void load(), 0); return () => window.clearTimeout(timer); }, [load]);
  const ranked = orderItems(items, config.itemOrder);
  const categories = [...new Set(items.filter(item => item.product_type !== 'tool').map(item => item.category))];
  const sections = orderSections(homepageSections(categories, config.mode), config.sectionOrder);
  const filtered = ranked.filter(item => (scope === 'tools' ? item.product_type === 'tool' : scope === 'products' ? item.product_type !== 'tool' : item.product_type !== 'tool' && item.category === scope.slice(9)) && `${item.name} ${item.category}`.toLowerCase().includes(keyword.trim().toLowerCase()));
  const result = paginate(filtered, page, 12);
  function moveSection(index: number, offset: number) {
    const next = sections.map(section => section.key);
    [next[index], next[index + offset]] = [next[index + offset], next[index]];
    setConfig({ ...config, sectionOrder: [...next, ...config.sectionOrder.filter(key => !next.includes(key))] });
  }
  function moveItem(id: number, target: number) {
    const next = ranked.map(item => item.id), left = next.indexOf(id), right = next.indexOf(target);
    [next[left], next[right]] = [next[right], next[left]];
    setConfig({ ...config, itemOrder: next });
  }
  async function save() {
    if (uploads) { setNotice('请等待图片上传完成后再保存。'); return; }
    const split = (text: string) => [...new Set(text.split(/[,，、\n]/).map(word => word.trim()).filter(Boolean))];
    const next = { ...config, seo: { ...seo, image: seo.image.trim(), zh: { ...seo.zh, keywords: split(keywordText.zh) }, en: { ...seo.en, keywords: split(keywordText.en) } } };
    if (!validateHomepageDisplay(next)) { setNotice('配置格式不正确：请检查联系电话、邮箱和备案号；SEO标题最多180字、描述600字、关键词40个，链接使用站内路径或HTTPS地址，科技版至少显示一个入口。'); return; }
    setSaving(true); setNotice('');
    try {
      const response = await fetch('/api/admin/homepage-display', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(next) });
      const result = await response.json() as { message?: string };
      if (response.ok) setConfig(next);
      setNotice(response.ok ? '首页版本、内容、SEO、全站页尾与目录设置已保存，刷新前台页面后生效。' : result.message || '保存失败');
    } catch { setNotice('保存失败，请稍后重试。'); }
    finally { setSaving(false); }
  }
  function updateSeo(patch: Partial<HomepageSeoCopy>) { setConfig({ ...config, seo: { ...seo, [seoLanguage]: { ...seoCopy, ...patch } } }); }
  return <div className="homepage-settings"><div className="panel-title"><div><h2>首页展示</h2><p>维护两个首页版本的内容、搜索展示和目录顺序</p></div><div className="panel-title-actions"><button disabled={loading || saving || uploads > 0} onClick={() => void load()}>刷新配置</button><button disabled={!ready || saving || uploads > 0} onClick={() => void save()}>{saving ? '正在保存…' : uploads ? '图片上传中…' : '保存首页设置'}</button></div></div>{notice && <div className="admin-message" role="status">{notice}</div>}
    <div className="order-tabs" role="tablist" aria-label="首页设置"><button type="button" role="tab" aria-selected={tab === 'version'} className={tab === 'version' ? 'active' : ''} aria-controls="homepage-version-panel" id="homepage-version-tab" onClick={() => setTab('version')}>首页版本</button><button type="button" role="tab" aria-selected={tab === 'content'} className={tab === 'content' ? 'active' : ''} aria-controls="homepage-content-panel" id="homepage-content-tab" onClick={() => setTab('content')}>首页内容</button><button type="button" role="tab" aria-selected={tab === 'seo'} className={tab === 'seo' ? 'active' : ''} aria-controls="homepage-seo-panel" id="homepage-seo-tab" onClick={() => setTab('seo')}>SEO设置</button><button type="button" role="tab" aria-selected={tab === 'catalog'} className={tab === 'catalog' ? 'active' : ''} aria-controls="homepage-catalog-panel" id="homepage-catalog-tab" onClick={() => setTab('catalog')}>目录排序</button></div>
    {loading && <p className="tool-directory-empty">正在读取首页设置…</p>}
    {ready && <><section role="tabpanel" id="homepage-version-panel" aria-labelledby="homepage-version-tab" hidden={tab !== 'version'} className="homepage-settings-panel">
      <h3>选择网站默认版本</h3><p className="homepage-settings-help">两个版本共用账户、商品、工具和SEO设置。保存后，整个前台（首页、工具、获客、个人中心及服务页面）统一切换对应风格；两套样式独立，管理后台保持当前样式。预览不会修改正式版本配置。</p>
      <div className="homepage-version-options">{[{ key: 'classic' as const, title: '经典版首页', detail: '前台全站保留经典配色与实色面板，首页使用原商城布局、轮播和目录。', href: '/home/classic' }, { key: 'tech' as const, title: '科技版首页', detail: '前台全站采用蓝白渐变、透明玻璃面板、立体Logo与轻量服务卡片。', href: '/home/tech' }].map(version => <div className={'homepage-version-option' + (config.style === version.key ? ' selected' : '')} key={version.key}><label><input type="radio" name="homepage-style" value={version.key} checked={config.style === version.key} disabled={saving} onChange={() => setConfig({ ...config, style: version.key })} /><span><strong>{version.title}</strong><small>{version.detail}</small></span></label><a href={version.href} target="_blank" rel="noopener noreferrer">预览此版本 ↗</a></div>)}</div>
      <p className="homepage-settings-help">“目录排序”继续管理经典版和数字服务频道的工具、商品展示顺序。</p>
    </section><section role="tabpanel" id="homepage-content-panel" aria-labelledby="homepage-content-tab" hidden={tab !== 'content'} className="homepage-settings-panel">
      <HomepageContentEditor content={config.content || defaultHomepageContent()} disabled={saving || uploads > 0} onChange={update => setConfig(previous => ({ ...previous, content: update(previous.content || defaultHomepageContent()) }))} onUpload={handleUpload} />
      <fieldset disabled={saving} className="homepage-content-block"><legend>全站联系方式与ICP备案</legend><p className="homepage-settings-help">科技版、经典版及所有前台页面共用，保存后刷新前台页面生效。ICP备案号链接至工信部查询网站；留空不展示备案信息。</p><div className="homepage-content-fields"><label>联系电话<input value={footer.phone} maxLength={30} onChange={event => setConfig(previous => ({ ...previous, footer: { ...(previous.footer || defaultSiteFooterSettings()), phone: event.target.value } }))} /></label><label>联系邮箱<input type="email" value={footer.email} maxLength={254} onChange={event => setConfig(previous => ({ ...previous, footer: { ...(previous.footer || defaultSiteFooterSettings()), email: event.target.value } }))} /></label><label>ICP备案号<input value={footer.icpNumber} maxLength={80} onChange={event => setConfig(previous => ({ ...previous, footer: { ...(previous.footer || defaultSiteFooterSettings()), icpNumber: event.target.value } }))} /></label></div></fieldset>
    </section><section role="tabpanel" id="homepage-seo-panel" aria-labelledby="homepage-seo-tab" hidden={tab !== 'seo'} className="homepage-settings-panel">
      <h3>首页搜索展示</h3><p className="homepage-settings-help">经典版与科技版共用。下面已填入当前实际生效的内容（包括系统默认值），可以在此基础上直接修改。中英文分别维护，保存后生效；预览地址不参与收录。</p>
      <div className="homepage-seo-language" role="group" aria-label="SEO语言"><button type="button" aria-pressed={seoLanguage === 'zh'} onClick={() => setSeoLanguage('zh')}>简体中文</button><button type="button" aria-pressed={seoLanguage === 'en'} onClick={() => setSeoLanguage('en')}>English</button><button type="button" disabled={saving || uploads > 0} onClick={() => { const defaults = effectiveHomepageSeo(); setConfig(previous => ({ ...previous, seo: defaults })); setKeywordText({ zh: defaults.zh.keywords.join('、'), en: defaults.en.keywords.join(', ') }); }}>恢复默认SEO</button></div>
      <div className="homepage-seo-form"><label>首页标题<input value={seoCopy.title} maxLength={180} disabled={saving} onChange={event => updateSeo({ title: event.target.value })} placeholder={String(preview.title)} /><small>当前生效的完整标题，直接修改即可。</small></label><label>首页描述<textarea value={seoCopy.description} maxLength={600} disabled={saving} onChange={event => updateSeo({ description: event.target.value })} placeholder="简要说明网站提供的服务与价值，留空使用系统默认描述" rows={4} /><small>系统会保留你指定的四个固定品牌与业务关键词。</small></label><label>首页关键词<textarea value={keywordText[seoLanguage]} disabled={saving} onChange={event => setKeywordText({ ...keywordText, [seoLanguage]: event.target.value })} placeholder="多个词使用逗号、顿号或换行分隔；留空使用默认关键词" rows={3} /></label><HomepageImageField label="分享图片地址" value={seo.image} disabled={saving || uploads > 0} onChange={image => setConfig(previous => ({ ...previous, seo: { ...(previous.seo || defaultHomepageSeo()), image } }))} onUpload={handleUpload} /></div>
      <div className="homepage-required-keywords"><strong>全站固定关键词</strong><p>{requiredSeoKeywords.join('、')}</p></div>
      <div className="homepage-search-preview"><span>搜索展示示意</span><small>www.yxstar.shop</small><strong>{String(preview.title)}</strong><p>{preview.description}</p><small>关键词：{Array.isArray(preview.keywords) ? preview.keywords.join('、') : preview.keywords}</small></div>
    </section><section role="tabpanel" id="homepage-catalog-panel" aria-labelledby="homepage-catalog-tab" hidden={tab !== 'catalog'} className="homepage-settings-panel"><div className="homepage-display-mode"><label>商品展示方式<select value={config.mode} disabled={saving} onChange={event => setConfig({ ...config, mode: event.target.value as HomepageDisplay['mode'] })}><option value="grouped">按类型分区展示</option><option value="flat">合并为商品列表</option></select></label><p>工具桌面宽屏四列，首页每页 8 个，独立工具页每页 12 个。普通商品每页 12 件，桌面四列；各模块独立分页。</p></div>
    <h3 className="homepage-admin-title">模块顺序</h3><div className="table-wrap"><table><thead><tr><th>顺序</th><th>首页模块</th><th>操作</th></tr></thead><tbody>{sections.map((section, index) => <tr key={section.key}><td>{index + 1}</td><td>{section.name}</td><td><button className="text-action" disabled={saving || !index} onClick={() => moveSection(index, -1)}>上移</button><button className="text-action" disabled={saving || index === sections.length - 1} onClick={() => moveSection(index, 1)}>下移</button></td></tr>)}</tbody></table></div>
    <h3 className="homepage-admin-title">工具 / 商品顺序</h3><div className="homepage-sort-filter"><select value={scope} onChange={event => { setScope(event.target.value); setPage(1); }}><option value="products">所有普通商品</option><option value="tools">工具服务</option>{categories.map(name => <option key={name} value={`category:${name}`}>{name}</option>)}</select><input placeholder="搜索名称或类型" value={keyword} onChange={event => { setKeyword(event.target.value); setPage(1); }} /></div><div className="table-wrap"><table><thead><tr><th>顺序</th><th>名称</th><th>类型</th><th>状态</th><th>操作</th></tr></thead><tbody>{result.items.map(item => { const index = filtered.findIndex(row => row.id === item.id); return <tr key={item.id}><td>{index + 1}</td><td>{item.name}</td><td>{item.product_type === 'tool' ? '工具服务' : item.category}</td><td>{item.status === 'active' ? '已上架' : '未上架'}</td><td><button className="text-action" disabled={saving || !index} onClick={() => moveItem(item.id, filtered[index - 1].id)}>上移</button><button className="text-action" disabled={saving || index === filtered.length - 1} onClick={() => moveItem(item.id, filtered[index + 1].id)}>下移</button></td></tr>; })}</tbody></table>{!filtered.length && <p className="tool-directory-empty">暂无匹配内容。</p>}</div><CatalogPagination page={result.page} totalPages={result.totalPages} onChange={setPage} label="排序条目分页" /><p className="tool-editor-hint">修改后点击“保存首页设置”。新商品自动追加；只展示已上架内容，未上架商品仍可预先排序。此处顺序独立于商品管理的原有排序。</p>
    </section></>}
  </div>;
}
