export type HomeText = { zh: string; en: string };
export type HomeLink = { label: HomeText; href: string };
export type HomeChannel = { title: HomeText; description: HomeText; href: string };
export type HomeEntry = { key: string; title: HomeText; description: HomeText; image: string; href: string; enabled: boolean };
export type HomeBanner = { key: string; eyebrow: HomeText; title: HomeText; accent: HomeText; description: HomeText; features: HomeText[]; image: string; link: HomeLink };
export type HomeFooter = { brand: HomeText; tagline: HomeText; copyright: HomeText; links: HomeLink[] };
export type HomeSupport = { title: HomeText; description: HomeText; hint: HomeText; buttonLabel: HomeText; buttonHint: HomeText; image: string };
export type HomepageContent = {
  tech: { eyebrow: string; title: HomeText; description: HomeText; channels: HomeChannel[]; entries: HomeEntry[]; more: HomeLink; footer: HomeFooter; support: HomeSupport };
  classic: { banners: HomeBanner[]; channels: HomeChannel[]; benefits: { title: HomeText; description: HomeText }[]; footer: HomeFooter; support: HomeSupport };
};

const text = (zh: string, en: string): HomeText => ({ zh, en });
const link = (zh: string, en: string, href: string): HomeLink => ({ label: text(zh, en), href });
export const homeText = (copy: HomeText, locale: string) => locale === 'en' ? copy.en || copy.zh : copy.zh || copy.en;

export function homepageEntryHref(entry: Pick<HomeEntry, 'key' | 'href'>): string {
  // Upgrade the old built-in landing link without overriding administrator-defined destinations.
  if (entry.key === 'leads' && entry.href.startsWith('/') && !entry.href.startsWith('//')) {
    const url = new URL(entry.href, 'https://homepage.invalid');
    if (url.pathname === '/ai-leads' || url.pathname === '/ai-leads/') return `/ai-leads/workspace${url.search}${url.hash}`;
  }
  return entry.href;
}

export function normalizeHomepageEntry(entry: HomeEntry): HomeEntry {
  // Upgrade only the untouched built-in account card. Keep admin-defined destinations and copy.
  if (entry.key === 'account' && entry.href === '/account' && entry.title.zh === '个人中心' && entry.title.en === 'Account center') {
    return { ...entry, title: text('AI数字服务', 'AI digital services'), href: '/?channel=mall#channel-content',
      description: { zh: entry.description.zh === '统一管理账户与服务' ? 'AI会员、账号与数字商品，一站选购' : entry.description.zh,
        en: entry.description.en === 'Your account and services' ? 'Shop AI memberships, accounts and digital products' : entry.description.en },
      image: ['', '/media/home-portal/account.png', '/media/home-portal/account.webp'].includes(entry.image) ? '/media/home-portal/digital.png' : entry.image };
  }
  return { ...entry, href: homepageEntryHref(entry),
    image: entry.key === 'leads' && ['/media/home-portal/leads.png', '/media/home-portal/leads.webp', '/media/home-portal/leads-agent.png', '/media/home-portal/leads-agent.webp', '/media/home-portal/leads-crawler.png', '/media/home-portal/leads-crawler.webp', '/media/home-portal/leads-crawler-ai.png', '/media/home-portal/leads-crawler-ai.webp'].includes(entry.image) ? '/media/home-portal/leads-spider-ai.png' : entry.image };
}

export function homepageEntries(entries: HomeEntry[]): HomeEntry[] {
  const keys = new Set(entries.map(entry => entry.key));
  const result = [...entries.map(normalizeHomepageEntry), ...defaultHomepageContent().tech.entries.filter(entry => !keys.has(entry.key))];
  if (result.at(-2)?.key === 'personal' && result.at(-1)?.key === 'technical') [result[result.length - 2], result[result.length - 1]] = [result[result.length - 1], result[result.length - 2]];
  return result;
}

export function defaultHomepageContent(): HomepageContent {
  const channels = [
    { title: text('AI数字服务', 'AI digital services'), description: text('会员、账号与实用工具，一站直达', 'Memberships, accounts and practical tools'), href: '/?channel=mall#channel-content' },
    { title: text('在线／上门技术服务', 'Remote & on-site support'), description: text('专业技术支持，连接线上与现场', 'Professional help, remotely and on site'), href: '/?channel=technical#channel-content' },
  ];
  const support: HomeSupport = { title: text('在线微信客服', 'WeChat support'), description: text('扫码添加客服，咨询产品与服务。', 'Scan to discuss products and services.'), hint: text('订单咨询请准备好订单号。', 'Have your order number ready for order enquiries.'), buttonLabel: text('在线客服', 'Online support'), buttonHint: text('微信扫码咨询', 'Connect on WeChat'), image: '/customer-service-wechat.png' };
  return {
    tech: {
      eyebrow: 'YUXING · INTELLIGENT SERVICES', title: text('选择你的智能服务', 'Your intelligent service hub'), description: text('从业务增长到日常效率，一处直达。', 'Business growth. Everyday productivity. One place.'), channels,
      entries: [
        { key: 'leads', title: text('AI智能获客', 'AI prospecting'), description: text('连接国内与海外商机', 'Discover your next market'), href: '/ai-leads/workspace' },
        { key: 'webmaster', title: text('AI站长工具', 'AI webmaster'), description: text('洞察网站，优化运营', 'Analyze and grow your site'), href: '/ai-operations' },
        { key: 'website', title: text('AI智能建站', 'AI website builder'), description: text('构建你的品牌数字空间', 'Build your brand presence'), href: '/ai-leads/workspace?agent=website' },
        { key: 'social', title: text('AI新媒体运营', 'AI social media'), description: text('从内容灵感到运营计划', 'From ideas to content plans'), href: '/ai-leads/workspace?agent=social' },
        { key: 'tools', title: text('AI数字软件工具', 'AI digital tools'), description: text('让日常工作更高效', 'Make everyday work easier'), href: '/tools' },
        { key: 'account', title: text('AI数字服务', 'AI digital services'), description: text('AI会员、账号与数字商品，一站选购', 'Shop AI memberships, accounts and digital products'), href: '/?channel=mall#channel-content' },
        { key: 'technical', title: text('在线／上门技术服务', 'Remote & on-site support'), description: text('在线咨询与上门支持，专业解决技术问题', 'Expert technical help, remotely and on site'), href: '/?channel=technical#channel-content' },
        { key: 'personal', title: text('个人中心', 'Account center'), description: text('统一管理账户、订单与服务', 'Manage your account, orders and services'), href: '/account' },
      ].map(entry => ({ ...entry, image: `/media/home-portal/${entry.key === 'leads' ? 'leads-spider-ai' : entry.key === 'account' ? 'digital' : entry.key === 'personal' ? 'account' : entry.key}.png`, enabled: true })),
      more: link('探索更多工具与服务', 'Explore more tools and services', '/tools'),
      footer: { brand: text('宇星脉通', 'Yuxing Maitong'), tagline: text('AI自动化无人贸易', 'AI-automated trade'), copyright: text('© 2026 宇星脉通 · www.yxstar.shop', '© 2026 Yuxing Maitong · www.yxstar.shop'), links: [link('AI智能获客', 'AI prospecting', '/ai-leads'), link('工具服务', 'Digital tools', '/tools'), link('个人中心', 'Account center', '/account')] }, support,
    },
    classic: {
      channels: [
        { ...channels[0], description: text('会员、账号、工具与 AI 教程，即买即用', 'Memberships, accounts, tools and AI tutorials, ready to use') },
        { ...channels[1], title: text('上门技术服务', 'On-site tech support'), description: text('在线咨询最快 1–5 分钟，到场最快 20 分钟', 'Online consultation in 1–5 minutes; on-site support from 20 minutes') },
      ],
      banners: [
        { key: 'digital', eyebrow: text('AI数字服务', 'AI digital services'), title: text('AI 会员与实用工具', 'AI memberships and practical tools'), accent: text('一站选购，省心使用', 'Everything you need, in one place'), description: text('会员账号、充值服务、效率工具，一站选购。\n清晰交付，人工售后，让每一次使用都更省心。', 'Memberships, top-ups and productivity tools in one place.\nClear delivery and human support for every purchase.'), features: [text('丰富数字商品', 'Digital products'), text('订单邮箱交付', 'Email delivery'), text('人工售后保障', 'Human support')], image: '', link: link('', '', '/tools') },
        { key: 'service', eyebrow: text('在线与上门技术服务', 'Remote and on-site support'), title: text('在线解答，上门服务', 'Online help and on-site support'), accent: text('技术问题，交给专业', 'Technical problems, expertly solved'), description: text('从远程协助到上门技术服务，找到适合的技术人员。\n让专业支持离你更近，工作生活更轻松。', 'Find the right technician for remote or on-site assistance.\nProfessional support for work and everyday life.'), features: [text('在线技术咨询', 'Online consultation'), text('上门技术服务', 'On-site support'), text('7 × 24 人工客服', '24/7 human support')], image: '', link: link('', '', '/?channel=technical#channel-content') },
      ],
      benefits: [
        { title: text('自动发货', 'Automatic delivery'), description: text('支付核验后自动账号 / 卡密推送至邮箱', 'Accounts and codes emailed after payment verification') },
        { title: text('7 × 24 小时客服人工在线', '24/7 human support'), description: text('客服真人在线，让你安心购买', 'Real people, ready to help') },
        { title: text('保质保量', 'Quality assurance'), description: text('官方渠道保质保量，无效退款', 'Reliable delivery with support for invalid products') },
      ],
      footer: { brand: text('宇星脉通', 'Yuxing Maitong'), tagline: text('简单、透明、可靠的数字商品购买体验。', 'A simple, transparent and reliable digital shopping experience.'), copyright: text('© 2026 宇星脉通', '© 2026 Yuxing Maitong'), links: [link('发货说明', 'Delivery information', '#services'), link('售后保障', 'After-sales support', '#services')] },
      support: { ...support, title: text('在线微信客服', 'WeChat support'), description: text('扫码联系 7 × 24 小时人工客服', 'Scan for 24/7 human support'), hint: text('扫码添加客服后，请说明订单号', 'Please provide your order number'), buttonLabel: text('在线微信客服', 'WeChat support'), buttonHint: text('微信扫码联系', 'Scan to contact us') },
    },
  };
}

export function validHomeUrl(value: unknown, allowEmpty = false): value is string {
  if (typeof value !== 'string' || value.length > 2048 || /[\\\u0000-\u0020\u007f]/.test(value)) return false;
  if (!value) return allowEmpty;
  if (value.startsWith('#')) return value.length > 1;
  if (value.startsWith('/') && !value.startsWith('//')) return true;
  try { const url = new URL(value); return url.protocol === 'https:' && !url.username && !url.password; } catch { return false; }
}

// Full content is saved in the existing JSON column; older configurations use these defaults.
export function validHomepageContent(value: unknown): value is HomepageContent {
  const defaults = defaultHomepageContent();
  function matches(input: unknown, shape: unknown, field = ''): boolean {
    if (typeof shape === 'string') {
      if (field === 'href') return validHomeUrl(input);
      if (field === 'image') return validHomeUrl(input, true) && !input.startsWith('#');
      return typeof input === 'string' && input.length <= 1000;
    }
    if (typeof shape === 'boolean') return typeof input === 'boolean';
    if (Array.isArray(shape)) {
      if (!Array.isArray(input)) return false;
      // Six-card saved homepages remain valid and gain the two new entries on read.
      const template = field === 'entries' && input.length === 6 ? shape.filter(item => !['personal', 'technical'].includes(item.key)) : shape;
      if (input.length !== template.length) return false;
      if (template[0]?.key) {
        const keys = template.map(item => item.key);
        return new Set(input.map(item => item?.key)).size === keys.length && input.every(item => keys.includes(item?.key) && matches(item, template.find(row => row.key === item.key)));
      }
      return input.every((item, index) => matches(item, template[index]));
    }
    return !!input && typeof input === 'object' && Object.entries(shape as object).every(([key, template]) => matches((input as Record<string, unknown>)[key], template, key));
  }
  return matches(value, defaults) && (value as HomepageContent).tech.entries.some(entry => entry.enabled);
}

export function homepageContent(value?: HomepageContent): HomepageContent {
  if (!value || !validHomepageContent(value)) return defaultHomepageContent();
  return { ...value, tech: { ...value.tech, entries: homepageEntries(value.tech.entries) } };
}
