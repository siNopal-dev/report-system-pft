import { NextRequest, NextResponse } from 'next/server';
import { currentUser, sameOrigin } from '../../../lib/auth';
import { database } from '../../../lib/server-db';
import { hashPassword, normalizeUsername, validUsername } from '../../../lib/password.mjs';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const roles = ['admin', 'user'] as const;
const groups = ['all', 'printing', 'finishing', 'resep'] as const;

type UserRole = (typeof roles)[number];
type AccessGroup = (typeof groups)[number];

function fail(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: { 'Cache-Control': 'no-store' } });
}

async function parseBody(request: NextRequest) {
  const text = await request.text();
  if (text.length > 4096) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function validateProfile(input: any, withPassword: boolean) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;

  const fullName = typeof input.full_name === 'string' ? input.full_name.trim() : '';
  const username = normalizeUsername(input.username);
  const role = input.role as UserRole;
  const accessGroup = input.access_group as AccessGroup;
  const password = input.password;

  if (!fullName || fullName.length > 120) return null;
  if (!validUsername(username)) return null;
  if (!roles.includes(role) || !groups.includes(accessGroup)) return null;
  if (role === 'admin' && accessGroup !== 'all') return null;
  if (withPassword && (typeof password !== 'string' || password.length < 5 || password.length > 256)) return null;
  if (!withPassword && password !== undefined && password !== '' &&
      (typeof password !== 'string' || password.length < 5 || password.length > 256)) return null;
  if (input.is_active !== undefined && typeof input.is_active !== 'boolean') return null;

  return {
    fullName,
    username,
    role,
    accessGroup,
    password: typeof password === 'string' && password.length ? password : null,
    isActive: input.is_active === undefined ? true : input.is_active,
  };
}

export async function GET() {
  try {
    const user = await currentUser();
    if (!user) return fail('Silakan login terlebih dahulu.', 401);
    if (user.role !== 'admin') return fail('Hanya admin yang dapat mengelola pengguna.', 403);

    const { rows } = await database().query(
      `select id,full_name,username,role,access_group,is_active,created_at,updated_at
       from public.ppc_users
       order by is_active desc, full_name asc, username asc`,
    );

    return NextResponse.json({ data: rows }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return fail('Gagal memuat daftar pengguna.', 500);
  }
}

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return fail('Permintaan tidak diizinkan.', 403);

  try {
    const actor = await currentUser();
    if (!actor) return fail('Silakan login terlebih dahulu.', 401);
    if (actor.role !== 'admin') return fail('Hanya admin yang dapat menambahkan pengguna.', 403);

    const body = await parseBody(request);
    const profile = validateProfile(body, true);
    if (!profile) {
      return fail('Periksa nama, username, password (minimal 5 karakter), role, dan grup akses.', 400);
    }

    const passwordHash = await hashPassword(profile.password!);
    const { rows } = await database().query(
      `insert into public.ppc_users
        (full_name,username,password_hash,role,access_group,access_role,process_stage,is_active)
       values ($1,$2,$3,$4,$5,$5,null,$6)
       returning id,full_name,username,role,access_group,is_active,created_at,updated_at`,
      [profile.fullName, profile.username, passwordHash, profile.role, profile.accessGroup, profile.isActive],
    );

    return NextResponse.json({ data: rows[0] }, { status: 201, headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    if ((error as { code?: string }).code === '23505') return fail('Username sudah digunakan. Gunakan username lain.', 409);
    return fail('Gagal menambahkan pengguna. Periksa koneksi database.', 500);
  }
}
