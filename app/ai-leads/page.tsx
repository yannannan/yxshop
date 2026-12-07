import { getPageMetadata } from '@/lib/page-seo-server';
import { AiLeadsLanding } from '@/components/ai-leads-landing';
import { aiLeadsWorkspacePath } from '@/lib/ai-leads-navigation';
export async function generateMetadata() { return getPageMetadata('aiLeads'); }
export default async function AiLeadsPage({ searchParams }: { searchParams?: Promise<{ login?: string; returnTo?: string }> }) {
  const params = await searchParams;
  const loginTarget = params?.login === '1' ? aiLeadsWorkspacePath(params.returnTo) || '/ai-leads/workspace' : undefined;
  return <AiLeadsLanding loginTarget={loginTarget} />;
}
