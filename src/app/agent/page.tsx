import { redirect } from 'next/navigation';
import { getAgentSession } from '@/lib/api-auth';
import AgentDashboard from '@/components/agent/AgentDashboard';

export default async function AgentPage() {
  const session = await getAgentSession();

  // Compte desactive ou supprime depuis la connexion
  if (!session) {
    redirect('/agent/login');
  }

  return <AgentDashboard session={session} />;
}
