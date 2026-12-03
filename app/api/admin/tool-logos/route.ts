import { env } from '@/db/mysql-runtime';
import { adminDenied, getAdminContext, hasAdminPermission } from '@/lib/admin-auth';
import { defaultHomepageDisplay, readHomepageDisplay } from '@/lib/homepage-display';
import { requireImageOrigin } from '@/lib/image-request';
import { isToolSlug } from '@/lib/tool-services';

export async function POST(request: Request) {
  const admin = await getAdminContext(request);
  if (!admin || !hasAdminPermission(admin, 'tools')) return adminDenied();
  try {
    requireImageOrigin(request);
    const text = await request.text();
    if (text.length > 5000) return Response.json({ message: 'Logo配置过大' }, { status: 413 });
    const body = JSON.parse(text) as { slug?: unknown; logo?: unknown };
    const slug = typeof body?.slug === 'string' ? body.slug : '';
    const logo = typeof body?.logo === 'string' ? body.logo : null;
    if (!isToolSlug(slug) || logo === null || logo.length > 2048 || logo && !/^\/api\/product-images\?key=products%2F[a-zA-Z0-9_.-]+\.(?:png|jpe?g|webp)$/.test(logo)) return Response.json({ message: '请选择有效的工具和已上传的Logo图片' }, { status: 400 });
    await env.DB.transaction(async db => {
      const row = await db.prepare('SELECT config_json FROM homepage_display_settings WHERE id=1 FOR UPDATE').first<{ config_json: string }>();
      const existing = readHomepageDisplay(row?.config_json).techToolLogos || {};
      if (!(slug in existing) && Object.keys(existing).length >= 500) throw new Error('LOGO_LIMIT');
      const initial = { ...defaultHomepageDisplay(), techToolLogos: { [slug]: logo } };
      await db.prepare("INSERT INTO homepage_display_settings (id,config_json,updated_at) VALUES (1,?,?) ON DUPLICATE KEY UPDATE config_json=JSON_SET(JSON_SET(config_json,'$.techToolLogos',COALESCE(JSON_EXTRACT(config_json,'$.techToolLogos'),JSON_OBJECT())),?,?),updated_at=VALUES(updated_at)")
        .bind(JSON.stringify(initial), new Date().toISOString(), `$.techToolLogos.\"${slug}\"`, logo).run();
    });
    return Response.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    const status = (error as { status?: number }).status || (error instanceof SyntaxError ? 400 : 503);
    return Response.json({ message: (error as Error).message === 'LOGO_LIMIT' ? 'Logo配置数量已达上限' : '科技版Logo保存失败，请稍后重试并确认首页展示配置表已初始化。' }, { status });
  }
}
