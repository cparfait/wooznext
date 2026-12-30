import { redirect } from 'next/navigation';
import { getAdminSession } from '@/lib/api-auth';
import AdminDashboard from '@/components/admin/AdminDashboard';

export default async function AdminPage() {
  const session = await getAdminSession();

  if (!session) {
    redirect('/agent/login');
  }

  return (
    <AdminDashboard
      userId={session.user.id}
      userRole={session.user.role}
      userServiceId={session.user.serviceId ?? null}
    />
  );
}
