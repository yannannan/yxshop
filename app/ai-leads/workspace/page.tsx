import { getPageMetadata } from '@/lib/page-seo-server';
import { AiLeadsWorkspace } from '@/components/ai-leads-workspace';
export async function generateMetadata() { return getPageMetadata('aiLeadsWorkspace'); }
export default async function AiLeadsWorkspacePage({ searchParams }: { searchParams?: Promise<{ agent?: string; view?: string }> }) {
  const params = await searchParams;
  const agent = params?.agent;
  const initialView = params?.view === 'tasks' || params?.view === 'history' ? 'history' : params?.view === 'customers' ? 'customers' : params?.view === 'leads' ? 'leads' : agent === 'social' || agent === 'marketing' || agent === 'website' ? agent : 'collect';
  return <AiLeadsWorkspace initialView={initialView} />;
}
