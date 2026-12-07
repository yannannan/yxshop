export function aiLeadsWorkspacePath(value: unknown): string {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//') || /[\\\u0000-\u0020\u007f]/.test(value)) return '';
  try {
    const url = new URL(value, 'https://workspace.invalid');
    if (url.origin !== 'https://workspace.invalid' || url.pathname !== '/ai-leads/workspace') return '';
    return `${url.pathname}${url.search}${url.hash}`;
  } catch { return ''; }
}

export function aiLeadsSignInHref(workspacePath: string) {
  const target = aiLeadsWorkspacePath(workspacePath) || '/ai-leads/workspace';
  const query = new URLSearchParams({ login: '1', returnTo: target });
  const version = new URL(target, 'https://workspace.invalid').searchParams.get('homeVersion');
  if (version === 'tech' || version === 'classic') query.set('homeVersion', version);
  return `/ai-leads?${query}`;
}
