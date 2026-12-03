import { env } from '@/db/mysql-runtime';
import { defaultHomepageDisplay, readHomepageDisplay } from './homepage-display';
import { cache } from 'react';

export const getHomepageDisplay = cache(async function getHomepageDisplay() {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const row = await Promise.race([
      env.DB.prepare('SELECT config_json FROM homepage_display_settings WHERE id=1').first<{ config_json: string }>(),
      new Promise<null>(resolve => { timer = setTimeout(() => resolve(null), 3000); }),
    ]);
    return readHomepageDisplay(row?.config_json);
  } catch (error) {
    if ((error as { code?: string }).code !== 'ER_NO_SUCH_TABLE') console.error('首页展示配置读取失败', error);
    return defaultHomepageDisplay();
  }
  finally { clearTimeout(timer); }
});
