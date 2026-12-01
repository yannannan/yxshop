import { getPageMetadata } from '@/lib/page-seo-server';
import { AiLeadsWorkspace } from '@/components/ai-leads-workspace';
export async function generateMetadata() { return getPageMetadata('aiLeadsWorkspace'); }
export default async function AiLeadsWorkspacePage({ searchParams }: { searchParams?: Promise<{ agent?: string }> }) {
  const agent = (await searchParams)?.agent;
  const initialView = agent === 'social' || agent === 'marketing' || agent === 'website' ? agent : 'collect';
  return <AiLeadsWorkspace initialView={initialView} />;
}
