import { requireAdmin } from '../../lib/page-auth';
import UserManagement from '../../components/user-management';

export const dynamic = 'force-dynamic';

export default async function UsersPage() {
  const user = await requireAdmin();

  return (
    <UserManagement
      username={user.username}
      fullName={user.full_name}
      role={user.access_group}
    />
  );
}
