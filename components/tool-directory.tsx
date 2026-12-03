"use client";
/* eslint-disable @next/next/no-html-link-for-pages -- Tool entries and breadcrumbs preserve native full-page navigation. */
import { useI18n } from '@/components/language-provider';


import Image from 'next/image';
import { useState } from 'react';
import { toolChargeLabels, toolPagePath, toolPriceSummary, type ToolService } from '../lib/tool-services';
import { paginate } from '../lib/homepage-display';
import { CatalogPagination } from './catalog-pagination';
import { toolLogoSource } from '../lib/tool-logos';
import { useSiteStyle } from './site-style-context';

export function ToolDirectory({ tools, loading = false, error = '', onRetry, title = '让日常工作，更简单一点', pageSize = 8, page, moreHref = '/tools', directoryPage = false, directoryName = 'AI数字软件工具' }: { tools: ToolService[]; loading?: boolean; error?: string; onRetry?: () => void; title?: string; pageSize?: 8 | 12; page?: number; moreHref?: string | null; directoryPage?: boolean; directoryName?: string }) {
  const { t } = useI18n();
  const { style, techToolLogos } = useSiteStyle();
  const [localPage, setLocalPage] = useState(1);
  const result = paginate(tools, page ?? localPage, pageSize);
  return <section className="tool-directory" aria-labelledby="tool-directory-title">
    {directoryPage && style === 'tech' ? <nav className="tool-directory-breadcrumb" aria-label={t('当前位置')}><a href="/">{t('首页')}</a><Image unoptimized src="/media/ai-workspace/icons/arrow.png" alt="" width={16} height={16} /><h1 id="tool-directory-title" aria-current="page">{directoryName}</h1><span className="tool-directory-count">{tools.length}{t(' 个工具')}</span></nav> : <header className="tool-directory-heading"><div><span className="section-kicker">TOOLS & UTILITIES</span><h2 id="tool-directory-title">{t(title)}</h2><p>{loading || error ? t('清理、提取、签名与制作，从这里找到需要的工具。') : <>{t("清理、提取、签名与制作，从这里找到需要的工具。共 ")}{t(tools.length)}{t(" 个工具。")}</>}</p></div>{moreHref && <a href={moreHref}>{t("更多工具 →")}</a>}</header>}
    {/* 工具是独立操作页，使用浏览器原生导航，入口不等待客户端路由完成。 */}
    {loading ? <p className="tool-directory-empty" role="status">{t("正在读取工具…")}</p> : error ? <div className="tool-directory-empty" role="alert"><p>{t(error)}</p>{onRetry && <button type="button" className="account-secondary" onClick={onRetry}>{t('重试读取')}</button>}</div> : tools.length ? <div className="tool-entry-grid">{result.items.map(tool => {
      const logo = toolLogoSource(tool, style, techToolLogos);
      return <a className="tool-entry-card" data-tool-entry={tool.slug === 'ai-leads' ? undefined : tool.slug} href={tool.slug === 'ai-leads' ? '/ai-leads/workspace' : toolPagePath(tool.slug)} key={tool.slug}>
      <div className="tool-entry-top"><div className="tool-entry-logo"><Image unoptimized src={logo} alt="" width={48} height={48} /></div><h3 title={t(tool.name)}>{t(tool.name)}</h3></div>
      <p title={tool.description ? t(tool.description) : undefined}>{tool.description ? t(tool.description) : t('查看工具介绍与使用方式。')}</p>
      <div className="tool-entry-bottom"><span className={`tool-charge-badge ${tool.slug === 'ai-leads' ? 'preview' : tool.chargeType}`}>{t(tool.slug === 'ai-leads' ? '界面预览' : toolChargeLabels[tool.chargeType])}{t(tool.slug !== 'ai-leads' && tool.chargeType === 'points' ? ` · ${tool.pointsCost} 积分/次` : '')}{t(tool.slug !== 'ai-leads' && tool.chargeType === 'paid' ? ` · ${toolPriceSummary(tool)}` : '')}</span><span className="tool-entry-action"><span>{t(tool.entryConfigured ? '查看并使用' : '查看工具介绍 · 入口待配置')}</span><Image unoptimized src="/media/ai-workspace/icons/arrow.png" alt="" width={14} height={14} /></span></div>
    </a>; })}</div> : <p className="tool-directory-empty">{t("暂无已启用的工具。")}</p>}
    {!loading && !error && <CatalogPagination page={result.page} totalPages={result.totalPages} onChange={page === undefined ? setLocalPage : undefined} href={page === undefined ? undefined : '/tools'} label={t("工具分页")} />}
  </section>;
}
