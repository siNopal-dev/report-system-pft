'use client';

import { useCallback, useEffect, useState } from 'react';
import AppShell from './app-shell';
import RecipeDetail from './recipe-detail';
import { downloadArchive, downloadRecipe, downloadIdentification } from '../lib/excel';

type RecordItem = {
  id: string;
  recipe_number: string;
  created_at: string;
  data: any;
};

type RecipeArchiveProps = {
  username: string;
  role: string;
  isAdmin?: boolean;
  fullName?: string;
};

export default function RecipeArchive({ username, role, isAdmin, fullName }: RecipeArchiveProps) {
  const [history, setHistory] = useState<RecordItem[]>([]);
  const [allHistory, setAllHistory] = useState<RecordItem[]>([]);
  const [month, setMonth] = useState(() => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit' }).format(new Date()));
  const [machine, setMachine] = useState('');
  const [selected, setSelected] = useState<RecordItem | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');

  const load = useCallback(async () => {
    setBusy(true);

    try {
      const response = await fetch('/api/recipes?all=1', { cache: 'no-store' });

      if (response.status === 401) {
        location.assign('/login');
        return;
      }

      const result = await response.json();
      if (!response.ok) throw Error(result.error);

      setAllHistory(result.data || []);
      setHistory((result.data || []).slice(0, 50));
    } catch (error) {
      setStatus(String(error));
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function exportAll() {
    setBusy(true);

    try {
      const response = await fetch('/api/recipes?all=1', { cache: 'no-store' });
      const result = await response.json();
      if (!response.ok) throw Error(result.error);

      if (!result.data?.length) {
        setStatus('Arsip resep masih kosong.');
        return;
      }

      await downloadArchive(result.data);
      setStatus(`${result.data.length} resep berhasil diunduh.`);
    } catch (error) {
      setStatus(String(error));
    } finally {
      setBusy(false);
    }
  }

  async function remove(record: RecordItem) {
    if (
      !confirm(
        `Hapus resep ${record.recipe_number} secara permanen? Tindakan ini tidak dapat dibatalkan.`,
      )
    ) {
      return;
    }

    setBusy(true);

    try {
      const response = await fetch(`/api/recipes/${record.id}`, {
        method: 'DELETE',
      });
      const result = await response.json();
      if (!response.ok) throw Error(result.error);

      setSelected(null);
      setHistory((old) => old.filter((item) => item.id !== record.id));
      setAllHistory((old) => old.filter((item) => item.id !== record.id));
      setStatus(`Resep ${record.recipe_number} berhasil dihapus.`);
    } catch (error) {
      setStatus(String(error));
    } finally {
      setBusy(false);
    }
  }

  const dateOf = (record: RecordItem) => record.data?.identity?.tanggal || record.created_at.slice(0, 10);
  const machines = [...new Set(allHistory.map((record) => String(record.data?.identity?.mesin || '')).filter(Boolean))].sort();
  const monthRecords = allHistory.filter((record) => dateOf(record).slice(0, 7) === month);
  const filtered = monthRecords.filter((record) => !machine || record.data?.identity?.mesin === machine);
  const days = /^\d{4}-\d{2}$/.test(month) ? new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0).getDate() : 0;
  const dates = Array.from({ length: days }, (_, index) => `${month}-${String(index + 1).padStart(2, '0')}`);
  const groups = new Map<string, { mesin: string; motif: string; records: RecordItem[] }>();
  for (const record of filtered) {
    const mesin = String(record.data?.identity?.mesin || 'Belum diidentifikasi');
    const motif = String(record.data?.identity?.motif || 'Belum diidentifikasi').toUpperCase();
    const key = JSON.stringify([mesin, motif]);
    if (!groups.has(key)) groups.set(key, { mesin, motif, records: [] });
    groups.get(key)!.records.push(record);
  }
  const recap = [...groups.values()].sort((a, b) => a.mesin.localeCompare(b.mesin) || a.motif.localeCompare(b.motif));
  const months = [...new Set([month, ...allHistory.map((record) => dateOf(record).slice(0, 7))])].filter((value) => /^\d{4}-\d{2}$/.test(value)).sort().reverse();

  return (
    <AppShell username={username} role={role} isAdmin={isAdmin} fullName={fullName}>
      <div className="page-heading">
        <small>PRODUCTION PLANNING & CONTROL</small>
        <h1>Arsip Resep FA</h1>
        <p>Rekap resep berdasarkan mesin, motif, dan tanggal. Periksa arsip serta unduh laporan bulanan.</p>
      </div>

      <section className="panel recipe-report">
        <h2>Laporan & Rekap Resep</h2>
        <div className="recipe-stats">
          <div><small>Total resep bulan terpilih</small><strong>{monthRecords.length}</strong></div>
          <div><small>Mesin yang digunakan</small><strong>{new Set(monthRecords.map((record) => record.data?.identity?.mesin).filter(Boolean)).size}</strong></div>
          <div><small>Total seluruh resep</small><strong>{allHistory.length}</strong></div>
        </div>
        <div className="recipe-filters">
          <label>Bulan<select value={month} onChange={(event) => setMonth(event.target.value)}>{months.map((value) => <option key={value} value={value}>{new Date(`${value}-01T12:00:00`).toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })}</option>)}</select></label>
          <label>Mesin<select value={machine} onChange={(event) => setMachine(event.target.value)}><option value="">Semua mesin</option>{machines.map((value) => <option key={value}>{value}</option>)}</select></label>
          <button disabled={busy} onClick={() => void downloadIdentification(monthRecords, month).catch((error) => setStatus(String(error)))}>Download laporan bulanan</button>
          <button disabled={busy} onClick={() => void downloadIdentification(allHistory).catch((error) => setStatus(String(error)))}>Download semua identifikasi</button>
        </div>
        <p>Setiap nomor resep dihitung satu kali. Angka pada tanggal menunjukkan jumlah resep tersimpan.</p>
        <div className="table recipe-recap"><table><thead><tr><th>Mesin</th><th>Motif</th>{dates.map((date) => <th key={date}>{Number(date.slice(-2))}</th>)}<th>Jumlah</th></tr></thead><tbody>
          {recap.map((group) => <tr key={JSON.stringify([group.mesin, group.motif])}><td>{group.mesin}</td><td>{group.motif}</td>{dates.map((date) => <td key={date}>{group.records.filter((record) => dateOf(record) === date).length}</td>)}<td><strong>{group.records.length}</strong></td></tr>)}
          {!recap.length && <tr><td colSpan={days + 3}>Belum ada data pada periode ini.</td></tr>}
        </tbody><tfoot><tr><th colSpan={2}>TOTAL RESEP</th>{dates.map((date) => <td key={date}>{filtered.filter((record) => dateOf(record) === date).length}</td>)}<th>{filtered.length}</th></tr></tfoot></table></div>
      </section>

      <section className="panel">
        <div className="section-head">
          <h2>Riwayat Identifikasi Resep</h2>
          <div className="actions">
            <button disabled={busy} onClick={load}>
              Muat ulang arsip
            </button>
            <button disabled={busy} onClick={exportAll}>
              Unduh semua resep (Excel)
            </button>
          </div>
        </div>

        <div className="table"><table><thead><tr><th>Tanggal</th><th>No. Resep</th><th>No. Desain</th><th>Corak / Produk</th><th>Mesin</th><th>Motif</th><th>Aksi</th></tr></thead><tbody>
          {filtered.sort((a, b) => dateOf(b).localeCompare(dateOf(a))).map((record) => <tr key={record.id}>
            <td>{dateOf(record)}</td><td>{record.recipe_number}</td><td>{record.data?.identity?.desain || '—'}</td><td>{record.data?.identity?.corak || '—'}</td><td>{record.data?.identity?.mesin || '—'}</td><td>{record.data?.identity?.motif || '—'}</td>
            <td><button onClick={() => setSelected(record)}>Detail / Edit</button> <button disabled={busy} className="delete-recipe" onClick={() => void remove(record)}>Hapus</button></td>
          </tr>)}
          {!filtered.length && <tr><td colSpan={7}>Belum ada resep pada periode ini.</td></tr>}
        </tbody></table></div>
      </section>

      {selected && (
        <RecipeDetail
          record={selected}
          onClose={() => setSelected(null)}
          onDownload={async (data) => {
            try {
              await downloadRecipe(data);
            } catch (error) {
              setStatus(String(error));
            }
          }}
          onEdit={(record) =>
            location.assign(`/?edit=${encodeURIComponent(record.id)}`)
          }
          onDelete={remove}
          busy={busy}
        />
      )}

      <div role="status" aria-live="polite" className="status">
        {status}
      </div>
    </AppShell>
  );
}
