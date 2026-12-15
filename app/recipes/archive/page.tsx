import { requireUser } from '../../../lib/page-auth';
import RecipeArchive from '../../../components/recipe-archive';

export const dynamic = 'force-dynamic';

export default async function Page() {
  const user = await requireUser();

  if (user.access_group !== 'all' && user.access_group !== 'resep') {
    const { redirect } = await import('next/navigation');
    redirect(user.access_group === 'printing' ? '/printing' : '/finishing');
  }
  return <RecipeArchive username={user.username} role={user.access_group} isAdmin={user.role === 'admin'} fullName={user.full_name} />;
}
