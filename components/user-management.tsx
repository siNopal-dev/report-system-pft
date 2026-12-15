'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import AppShell from './app-shell';

type Role = 'admin' | 'user';
type AccessGroup = 'all' | 'printing' | 'finishing' | 'resep';

type User = {
  id: string;
  full_name: string;
  username: string;
  role: Role;
  access_group: AccessGroup;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

type FormState = {
  full_name: string;
  username: string;
  password: string;
  role: Role;
  access_group: AccessGroup;
  is_active: boolean;
};

const initialForm = (): FormState => ({
  full_name: '',
  username: '',
  password: '',
  role: 'user',
  access_group: 'all',
  is_active: true,
});

const groupNames: Record<AccessGroup, string> = {
  all: 'All',
  printing: 'Printing',
  finishing: 'Finishing',
  resep: 'Resep',
};

const dateLabel = (value: string) => new Intl.DateTimeFormat('id-ID', {
  day: '2-digit', month: 'short', year: 'numeric',
}).format(new Date(value));

export default function UserManagement({
  username,
  fullName,
  role,
}: {
  username: string;
  fullName?: string;
  role: string;
}) {
  const [users, setUsers] = useState<User[]>([]);
  const [form, setForm] = useState<FormState>(initialForm);
  const [editing, setEditing] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetch('/api/users', { cache: 'no-store' });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || 'Gagal memuat pengguna.');
      setUsers(body.data || []);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Gagal memuat pengguna.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadUsers(); }, [loadUsers]);

  const filteredUsers = useMemo(() => {
    const needle = search.trim().toLowerCase();
    if (!needle) return users;
    return users.filter(user =>
      user.full_name.toLowerCase().includes(needle) ||
      user.username.toLowerCase().includes(needle) ||
      user.role.includes(needle) ||
      groupNames[user.access_group].toLowerCase().includes(needle),
    );
  }, [users, search]);

  const activeCount = users.filter(user => user.is_active).length;
  const adminCount = users.filter(user => user.role === 'admin' && user.is_active).length;
  const userCount = users.filter(user => user.role === 'user' && user.is_active).length;

  function updateField(key: keyof FormState, value: string | boolean) {
    setForm(previous => {
      const next = { ...previous, [key]: value } as FormState;
      if (key === 'role' && value === 'admin') next.access_group = 'all';
      return next;
    });
  }

  function startEdit(user: User) {
    setEditing(user.id);
    setForm({
      full_name: user.full_name,
      username: user.username,
      password: '',
      role: user.role,
      access_group: user.access_group,
      is_active: user.is_active,
    });
    setShowPassword(false);
    setMessage('');
    setError('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function cancelEdit() {
    setEditing(null);
    setForm(initialForm());
    setShowPassword(false);
    setMessage('');
    setError('');
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setMessage('');
    setError('');

    const payload = {
      full_name: form.full_name.trim(),
      username: form.username.trim().toLowerCase(),
      password: form.password,
      role: form.role,
      access_group: form.access_group,
      is_active: form.is_active,
    };

    try {
      const response = await fetch(editing ? `/api/users/${editing}` : '/api/users', {
        method: editing ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || 'Gagal menyimpan pengguna.');

      setMessage(editing ? 'Perubahan pengguna berhasil disimpan.' : 'Pengguna baru berhasil ditambahkan.');
      setEditing(null);
      setForm(initialForm());
      setShowPassword(false);
      await loadUsers();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Gagal menyimpan pengguna.');
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(user: User) {
    const nextStatus = !user.is_active;
    const action = nextStatus ? 'mengaktifkan' : 'menonaktifkan';
    if (!window.confirm(`Yakin ingin ${action} akun ${user.full_name}?`)) return;

    setBusyId(user.id);
    setMessage('');
    setError('');
    try {
      const response = await fetch(`/api/users/${user.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          full_name: user.full_name,
          username: user.username,
          role: user.role,
          access_group: user.access_group,
          is_active: nextStatus,
        }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || `Gagal ${action} akun.`);
      setMessage(`Akun ${user.username} berhasil ${nextStatus ? 'diaktifkan' : 'dinonaktifkan'}.`);
      await loadUsers();
    } catch (toggleError) {
      setError(toggleError instanceof Error ? toggleError.message : `Gagal ${action} akun.`);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <AppShell username={username} fullName={fullName} role={role} isAdmin>
      <div className="user-admin-page">
        <section className="user-admin-heading">
          <div>
            <small>ADMINISTRASI SISTEM</small>
            <h1>Kelola Pengguna</h1>
            <p>Tambah akun, atur role, dan tentukan bagian aplikasi yang dapat diakses setiap pengguna.</p>
          </div>
          <div className="user-admin-heading-icon" aria-hidden="true">♙</div>
        </section>

        <section className="user-admin-stats" aria-label="Ringkasan pengguna">
          <article><span>Total akun aktif</span><strong>{activeCount}</strong><small>dari {users.length} akun</small></article>
          <article><span>Administrator</span><strong>{adminCount}</strong><small>Memiliki akses kelola pengguna</small></article>
          <article><span>Pengguna</span><strong>{userCount}</strong><small>Akses berdasarkan grup</small></article>
        </section>

        <section className="user-admin-panel">
          <div className="user-admin-panel-title">
            <div>
              <h2>{editing ? 'Edit Pengguna' : 'Tambah Pengguna Baru'}</h2>
              <p>{editing ? 'Perbarui identitas, role, grup akses, atau password akun.' : 'Isi data akun baru untuk memberikan akses ke Report System.'}</p>
            </div>
            {editing && <span className="user-edit-tag">Mode edit</span>}
          </div>

          <form className="user-admin-form" onSubmit={submit}>
            <label>
              Nama Lengkap
              <input
                value={form.full_name}
                onChange={event => updateField('full_name', event.target.value)}
                placeholder="Contoh: Nama Pengguna"
                maxLength={120}
                autoComplete="name"
                required
                disabled={saving}
              />
            </label>
            <label>
              Username
              <input
                value={form.username}
                onChange={event => updateField('username', event.target.value.toLowerCase())}
                placeholder="Contoh: nama.user"
                minLength={3}
                maxLength={40}
                pattern="[a-z0-9_.-]{3,40}"
                autoCapitalize="none"
                autoComplete="off"
                required
                disabled={saving}
              />
              <small>3–40 karakter: huruf kecil, angka, titik, garis bawah, atau tanda hubung.</small>
            </label>
            <label>
              Password {editing && <span className="user-optional">(opsional)</span>}
              <div className="user-password-wrap">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={form.password}
                  onChange={event => updateField('password', event.target.value)}
                  placeholder={editing ? 'Kosongkan jika tidak diganti' : 'Minimal 5 karakter'}
                  minLength={5}
                  maxLength={256}
                  autoComplete="new-password"
                  required={!editing}
                  disabled={saving}
                />
                <button type="button" className="user-password-toggle" onClick={() => setShowPassword(value => !value)} disabled={saving}>
                  {showPassword ? 'Sembunyikan' : 'Lihat'}
                </button>
              </div>
            </label>
            <label>
              Role
              <select value={form.role} onChange={event => updateField('role', event.target.value as Role)} disabled={saving || editing === users.find(user => user.username === username)?.id}>
                <option value="admin">Admin</option>
                <option value="user">User</option>
              </select>
              <small>Admin dapat membuka halaman Kelola Pengguna.</small>
            </label>
            <label>
              Grup Akses
              <select value={form.access_group} onChange={event => updateField('access_group', event.target.value as AccessGroup)} disabled={saving || form.role === 'admin'}>
                <option value="all">All — semua bagian</option>
                <option value="printing">Printing</option>
                <option value="finishing">Finishing</option>
                <option value="resep">Resep</option>
              </select>
              <small>{form.role === 'admin' ? 'Admin selalu memiliki grup akses All.' : 'User hanya dapat membuka bagian sesuai grup yang dipilih.'}</small>
            </label>
            {editing && (
              <label>
                Status Akun
                <select value={form.is_active ? 'active' : 'inactive'} onChange={event => updateField('is_active', event.target.value === 'active')} disabled={saving || editing === users.find(user => user.username === username)?.id}>
                  <option value="active">Aktif</option>
                  <option value="inactive">Nonaktif</option>
                </select>
                {editing === users.find(user => user.username === username)?.id && <small>Akun admin yang sedang digunakan tidak dapat dinonaktifkan sendiri.</small>}
              </label>
            )}

            <div className="user-admin-form-actions">
              {editing && <button type="button" onClick={cancelEdit} disabled={saving}>Batal</button>}
              <button type="submit" className="primary" disabled={saving}>
                {saving ? 'Menyimpan…' : editing ? 'Simpan Perubahan' : 'Tambah Pengguna'}
              </button>
            </div>
          </form>
          {message && <p role="status" className="user-admin-message success">{message}</p>}
          {error && <p role="alert" className="user-admin-message error">{error}</p>}
        </section>

        <section className="user-admin-panel user-list-panel">
          <div className="user-admin-panel-title user-list-title">
            <div>
              <h2>Daftar Pengguna</h2>
              <p>Kelola akun yang sudah terdaftar di database PPC System.</p>
            </div>
            <label className="user-search">
              <span>Cari pengguna</span>
              <input value={search} onChange={event => setSearch(event.target.value)} placeholder="Nama atau username…" />
            </label>
          </div>

          {loading ? (
            <div className="user-list-empty">Memuat daftar pengguna…</div>
          ) : filteredUsers.length === 0 ? (
            <div className="user-list-empty">Tidak ada pengguna yang cocok dengan pencarian.</div>
          ) : (
            <div className="user-table-wrap">
              <table className="user-table">
                <thead>
                  <tr><th>Pengguna</th><th>Role</th><th>Grup Akses</th><th>Status</th><th>Dibuat</th><th>Aksi</th></tr>
                </thead>
                <tbody>
                  {filteredUsers.map(user => {
                    const isSelf = user.username === username;
                    return (
                      <tr key={user.id}>
                        <td>
                          <strong>{user.full_name}</strong>
                          <small>@{user.username}{isSelf ? ' · Akun Anda' : ''}</small>
                        </td>
                        <td><span className={`user-role-pill ${user.role}`}>{user.role === 'admin' ? 'Admin' : 'User'}</span></td>
                        <td>{groupNames[user.access_group]}</td>
                        <td><span className={`user-status-pill ${user.is_active ? 'active' : 'inactive'}`}>{user.is_active ? 'Aktif' : 'Nonaktif'}</span></td>
                        <td>{dateLabel(user.created_at)}</td>
                        <td>
                          <div className="user-row-actions">
                            <button type="button" onClick={() => startEdit(user)}>Edit</button>
                            <button
                              type="button"
                              className={user.is_active ? 'user-deactivate' : 'user-activate'}
                              onClick={() => void toggleActive(user)}
                              disabled={busyId === user.id || isSelf || (user.role === 'admin' && adminCount <= 1)}
                              title={isSelf ? 'Akun yang sedang digunakan tidak dapat dinonaktifkan' : user.role === 'admin' && adminCount <= 1 ? 'Admin aktif terakhir tidak dapat dinonaktifkan' : undefined}
                            >
                              {busyId === user.id ? 'Proses…' : user.is_active ? 'Nonaktifkan' : 'Aktifkan'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <p className="user-admin-footnote">Akun dinonaktifkan, bukan dihapus permanen, agar riwayat input produksi tetap tersimpan.</p>
        </section>
      </div>
    </AppShell>
  );
}
