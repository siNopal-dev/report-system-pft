import 'server-only';
import { redirect } from 'next/navigation';
import { currentUser } from './auth';

export function homePathForUser(user: { access_group?: string; access_role?: string }) {
  const group = user.access_group || user.access_role;
  if (group === 'printing') return '/printing';
  if (group === 'finishing') return '/finishing';
  return '/';
}

export async function requireUser() {
  const user = await currentUser();
  if (!user) redirect('/login');
  return user;
}

export async function requireAdmin() {
  const user = await requireUser();
  if (user.role !== 'admin') redirect(homePathForUser(user));
  return user;
}
