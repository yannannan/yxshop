'use client';
import { useState } from 'react';
import { useI18n } from './language-provider';
import type { SiteStatistics, VisitDevice } from '../lib/site-analysis';

const deviceLabels: Record<VisitDevice, string> = { desktop: 'PC端', mobile: '手机端', ipad: 'iPad', tablet: '其他平板', unknown: '未识别终端' };
const browserLabel = (name: string) => name === 'Unknown' ? '未识别浏览器' : name === 'WeChat' ? '微信内置浏览器' : name;
const channelLabels = { direct: '直接访问', search: '搜索引擎', email: '邮件访问', referral: '外链访问', social: '社交媒体', other: '其他' };
type Props = { statistics?: SiteStatistics | null; loading?: boolean; error?: string };

export function SiteVisitorDistributions({ statistics, loading, error }: Props) {
  const { t, locale } = useI18n();
  const usable = statistics?.connected && !loading && !error;
  const devices = usable ? statistics.devices || [] : [], browsers = usable ? statistics.browsers || [] : [];
  const empty = t(loading ? '正在读取访问统计…' : error ? '访问统计读取失败' : !statistics?.connected ? '安装并验证统计脚本后开始累计访问数据。' : '暂无客户端统计数据');
  const rows = (items: { key: string; label: string; pageviews: number; share: number }[]) => <div className="seo-table-wrap"><table><thead><tr><th scope="col">{t('类型')}</th><th scope="col">{t('页面浏览量 PV')}</th><th scope="col">{t('占比')}</th></tr></thead><tbody>{items.map(row => <tr key={row.key}><td>{t(row.label)}</td><td>{row.pageviews.toLocaleString(locale)}</td><td><span className="seo-visitor-share"><span aria-hidden="true"><i style={{ width: `${Math.min(100, Math.max(0, row.share))}%` }} /></span>{row.share.toLocaleString(locale, { maximumFractionDigits: 1 })}%</span></td></tr>)}{!items.length && <tr><td colSpan={3} className="seo-visitor-empty">{empty}</td></tr>}</tbody></table></div>;
  return <section className="seo-visitor-section" aria-label={t('访客终端与浏览器')}>
    <div className="seo-visitor-distributions">
      <section className="seo-card"><h3>{t('终端分布')}</h3>{rows(devices.map(row => ({ ...row, key: row.device, label: deviceLabels[row.device] || deviceLabels.unknown })))}</section>
      <section className="seo-card"><h3>{t('浏览器分布')}</h3>{rows(browsers.map(row => ({ ...row, key: row.browser, label: browserLabel(row.browser) })))}</section>
    </div>
    {usable && statistics.visitorDetailsReady === false ? <p className="seo-inline-note">{t('访客明细尚未初始化，请管理员执行18号增量SQL。')}</p> : <p className="seo-inline-note">{t('按近30天页面浏览量PV计算占比；旧访问未保存客户端信息，计入未识别。')}</p>}
  </section>;
}

export function SiteRecentVisits({ statistics, loading, error, date }: Props & { date: (value: string) => string }) {
  const { t, locale } = useI18n();
  const [search, setSearch] = useState(''), [device, setDevice] = useState('all'), [browser, setBrowser] = useState('all');
  const usable = statistics?.connected && !loading && !error;
  const visits = usable ? statistics.recentVisits || [] : [];
  const browsers = [...new Set([...visits.map(row => row.browser), ...(browser === 'all' ? [] : [browser])])];
  const filtered = visits.filter(row => (device === 'all' || device === row.device) && (browser === 'all' || browser === row.browser) && `${row.ip} ${row.path} ${row.browser} ${row.browserVersion}`.toLowerCase().includes(search.trim().toLowerCase()));
  const empty = loading ? '正在读取访问统计…' : error ? '访问统计读取失败' : !statistics?.connected ? '安装并验证统计脚本后开始累计访问数据。' : statistics.visitorDetailsReady === false ? '访客明细尚未初始化，请管理员执行18号增量SQL。' : visits.length ? '暂无匹配访问记录' : '等待首个访问事件';
  return <section className="seo-visitor-section" aria-labelledby="seo-recent-visits-title">
    <div className="seo-section-title"><div><h3 id="seo-recent-visits-title">{t('最近访问明细')}</h3><p>{t('展示近30天最近100条页面访问，实时页每15秒刷新；筛选仅作用于当前列表。')}</p></div><span className="seo-data-state">{t('页面访问记录')}</span></div>
    <div className="seo-visitor-filters">
      <label><span>{t('搜索IP或页面')}</span><input type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder={t('输入IP地址、浏览器或页面路径')} /></label>
      <label><span>{t('终端类型')}</span><select value={device} onChange={event => setDevice(event.target.value)}><option value="all">{t('全部终端')}</option>{Object.entries(deviceLabels).map(([value, label]) => <option value={value} key={value}>{t(label)}</option>)}</select></label>
      <label><span>{t('浏览器')}</span><select value={browser} onChange={event => setBrowser(event.target.value)}><option value="all">{t('全部浏览器')}</option>{browsers.map(value => <option value={value} key={value}>{t(browserLabel(value))}</option>)}</select></label>
      <span>{t('匹配记录')} {filtered.length.toLocaleString(locale)}</span>
    </div>
    <div className="seo-table-wrap seo-visitor-records" role="region" tabIndex={0} aria-label={t('最近访问明细')}><table><thead><tr>{['访问时间', '访问IP地址', '终端类型', '浏览器', '版本', '访问页面', '来源渠道'].map(label => <th scope="col" key={label}>{t(label)}</th>)}</tr></thead><tbody>
      {filtered.map(row => <tr key={row.id}><td>{date(row.at)}</td><td className="seo-visitor-ip">{row.ip || t('未识别IP')}</td><td><span className="seo-visitor-device">{t(deviceLabels[row.device] || deviceLabels.unknown)}</span></td><td>{t(browserLabel(row.browser))}</td><td>{row.browserVersion || '—'}</td><td className="seo-visitor-path">{row.path}</td><td>{t(channelLabels[row.channel] || '其他')}</td></tr>)}
      {!filtered.length && <tr><td colSpan={7} className="seo-visitor-empty">{t(empty)}</td></tr>}
    </tbody></table></div>
    <p className="seo-inline-note">{t('IP来自服务器可信代理请求头；终端与浏览器按客户端信息识别，无法识别时留空标记，不代表独立自然人数。')}</p>
  </section>;
}
