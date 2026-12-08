import { getPageMetadata } from '@/lib/page-seo-server';
import { AiLeadsWorkspace } from '@/components/ai-leads-workspace';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { canAccessAiLeads } from '@/lib/ai-leads-access';
import { aiLeadsSignInHref } from '@/lib/ai-leads-navigation';
export async function generateMetadata() { return getPageMetadata('aiLeadsWorkspace'); }
export default async function AiLeadsWorkspacePage({ searchParams }: { searchParams?: Promise<{ agent?: string; view?: string; homeVersion?: string }> }) {
  const params = await searchParams;
  const requestHeaders = await headers();
  if (!await canAccessAiLeads(new Request('https://workspace.invalid/ai-leads/workspace', { headers: requestHeaders }))) {
    const query = new URLSearchParams();
    for (const key of ['agent', 'view', 'homeVersion'] as const) if (typeof params?.[key] === 'string') query.set(key, params[key]);
    redirect(aiLeadsSignInHref(`/ai-leads/workspace${query.size ? '?' + query : ''}`));
  }
  const agent = params?.agent;
  const dataView = params?.view;
  const initialView = dataView === 'campaigns' || dataView === 'sites' || dataView === 'operations' || dataView === 'statistics' ? dataView : params?.view === 'tasks' || params?.view === 'history' ? 'history' : params?.view === 'customers' ? 'customers' : params?.view === 'leads' ? 'leads' : agent === 'social' || agent === 'marketing' || agent === 'website' ? agent : 'collect';
  return <AiLeadsWorkspace initialView={initialView} />;
}
