import { requireUser } from '../../lib/page-auth';
import PrintingInput from '../../components/printing-input';
import { Suspense } from 'react';

export const dynamic = 'force-dynamic';

export default async function Page() {
  const user = await requireUser();

  if (user.access_group !== 'printing' && user.access_group !== 'all') {
    const { redirect } = await import('next/navigation');
    redirect(user.access_group === 'resep' ? '/' : '/finishing');
  }
  return <Suspense fallback={<p>Memuat formulir…</p>}><PrintingInput username={user.username} role={user.access_group} isAdmin={user.role === 'admin'} fullName={user.full_name} /></Suspense>;
}
