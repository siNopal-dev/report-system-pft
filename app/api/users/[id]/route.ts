import { NextRequest, NextResponse } from 'next/server';
import { currentUser, sameOrigin } from '../../../../lib/auth';
import { database, transaction } from '../../../../lib/server-db';
import { digest, hashPassword, normalizeUsername, validUsername } from '../../../../lib/password.mjs';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type Context = { params: Promise<{ id: string }> };
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const roles = ['admin', 'user'];
const groups = ['all', 'printing', 'finishing', 'resep'];

function fail(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: { 'Cache-Control': 'no-store' } });
}

async function readBody(request: NextRequest) {
  const text = await request.text();
  if (text.length > 4096) return null;
  try { return JSON.parse(text); } catch { return null; }
}

export async function PATCH(request: NextRequest, { params }: Context) {
  if (!sameOrigin(request)) return fail('Permintaan tidak diizinkan.', 403);

  const actor = await currentUser();
  if (!actor) return fail('Silakan login terlebih dahulu.', 401);
  if (actor.role !== 'admin') return fail('Hanya admin yang dapat mengubah pengguna.', 403);

  const { id } = await params;
  if (!uuid.test(id)) return fail('ID pengguna tidak valid.', 400);

  const body = await readBody(request);
  if (!body || typeof body !== 'object' || Array.isArray(body)) return fail('Format data tidak valid.', 400);

  const fullName = typeof body.full_name === 'string' ? body.full_name.trim() : '';
  const username = normalizeUsername(body.username);
  const role = body.role;
  const accessGroup = body.access_group;
  const isActive = body.is_active;
  const password = body.password;

  if (!fullName || fullName.length > 120 || !validUsername(username) ||
      !roles.includes(role) || !groups.includes(accessGroup) ||
      typeof isActive !== 'boolean' ||
      (role === 'admin' && accessGroup !== 'all') ||
      (password !== undefined && password !== '' &&
       (typeof password !== 'string' || password.length < 5 || password.length > 256))) {
    return fail('Periksa nama, username, password baru, role, grup akses, dan status akun.', 400);
  }

  if (id === actor.id && (role !== 'admin' || !isActive || accessGroup !== 'all')) {
    return fail('Akun admin yang sedang digunakan tidak dapat diturunkan role-nya atau dinonaktifkan sendiri.', 400);
  }

  try {
    const result = await transaction(async client => {
      const { rows: existingRows } = await client.query(
        'select id,role,is_active from public.ppc_users where id=$1 for update',
        [id],
      );
      const existing = existingRows[0];
      if (!existing) return { error: 'Pengguna tidak ditemukan.', status: 404 } as const;

      if (existing.role === 'admin' && existing.is_active && (role !== 'admin' || !isActive)) {
        const { rows: activeAdmins } = await client.query(
          "select id from public.ppc_users where role='admin' and is_active=true for update",
        );
        if (activeAdmins.length <= 1) {
          return { error: 'Tidak dapat menonaktifkan atau mengubah role admin terakhir yang masih aktif.', status: 400 } as const;
        }
      }

      const passwordHash = password ? await hashPassword(password) : null;
      const { rows } = await client.query(
        `update public.ppc_users
         set full_name=$1,username=$2,role=$3,access_group=$4,access_role=$4,
             process_stage=null,password_hash=coalesce($5,password_hash),
             is_active=$6,updated_at=now()
         where id=$7
         returning id,full_name,username,role,access_group,is_active,created_at,updated_at`,
        [fullName, username, role, accessGroup, passwordHash, isActive, id],
      );

      if (!isActive || passwordHash) {
        const currentToken = request.cookies.get('ppc_session')?.value;
        if (!isActive) {
          await client.query('delete from public.ppc_sessions where user_id=$1', [id]);
        } else if (currentToken && actor.id === id) {
          await client.query(
            'delete from public.ppc_sessions where user_id=$1 and token_hash<>$2',
            [id, digest(currentToken)],
          );
        } else if (passwordHash) {
          await client.query('delete from public.ppc_sessions where user_id=$1', [id]);
        }
      }

      return { data: rows[0] } as const;
    });

    if ('error' in result) return fail(result.error, result.status);
    return NextResponse.json({ data: result.data }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    if ((error as { code?: string }).code === '23505') return fail('Username sudah digunakan. Gunakan username lain.', 409);
    return fail('Gagal memperbarui pengguna. Periksa koneksi database.', 500);
  }
}
