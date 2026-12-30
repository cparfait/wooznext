import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

/**
 * Get the authenticated agent session or null.
 * Use this in API routes that require agent authentication.
 *
 * The JWT lives up to 8 hours, so the account is re-read on every call: a
 * deactivated or deleted agent loses access immediately, and a role or service
 * change applies without waiting for a new login.
 */
export async function getAgentSession() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return null;

  const agent = await prisma.agent.findUnique({
    where: { id: session.user.id },
    select: {
      role: true,
      isActive: true,
      isAnonymized: true,
      serviceId: true,
      service: { select: { name: true } },
    },
  });
  if (!agent || !agent.isActive || agent.isAnonymized) return null;

  session.user.role = agent.role;
  session.user.serviceId = agent.serviceId;
  session.user.serviceName = agent.service?.name ?? null;
  return session;
}

type AgentSession = NonNullable<Awaited<ReturnType<typeof getAgentSession>>>;

/**
 * Session for the administration area: ADMIN (full access) or AGENT (limited to
 * their own service).
 *
 * This does NOT prove the caller is an administrator. Before any write, check
 * the scope with `isFullAdmin` or `canManageService`.
 */
export async function getAdminSession() {
  const session = await getAgentSession();
  if (!session) return null;
  if (session.user.role !== 'ADMIN' && session.user.role !== 'AGENT') return null;
  return session;
}

/** True for ADMIN only: accounts, service creation/deletion, global settings. */
export function isFullAdmin(session: AgentSession): boolean {
  return session.user.role === 'ADMIN';
}

/** ADMIN: any service. AGENT: only the service they belong to. */
export function canManageService(session: AgentSession, serviceId: string): boolean {
  if (isFullAdmin(session)) return true;
  return !!session.user.serviceId && session.user.serviceId === serviceId;
}
