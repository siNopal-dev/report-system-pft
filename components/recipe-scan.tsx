'use client';

import { useEffect, useState } from 'react';
import { blank, fields, templates } from '../lib/template-fa.mjs';
import { readDocument } from '../lib/ocr';
import { downloadRecipe } from '../lib/excel';
import AppShell from './app-shell';
import Camera from './camera';
import DocumentEditor from './document-editor';

type Recipe = {
  identity: Record<string, string>;
  notes: string;
};

type RecipeScanProps = {
  username: string;
  role: string;
  editId: string | null;
  isAdmin?: boolean;
  fullName?: string;
};

const machines = ['AIR JET LOOM', 'SHUTTLE', 'RAPPIER DOBBY', 'RAPPIER JAQ', 'RAPPIER CAM', 'RAPPIER BMT', 'RAPPIER DBM', 'Rappier Double Beam'];
const localDate = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

const fieldOrder = ['X', 'Y', 'lebar', 'tinggi'];

export default function RecipeScan({ username, role, editId, isAdmin, fullName }: RecipeScanProps) {
  const [data, setData] = useState<Recipe>(() => ({ ...blank(), identity: { ...blank().identity, tanggal: localDate() } }));
  const [file, setFile] = useState<File | null>(null);
  const [prepared, setPrepared] = useState<HTMLCanvasElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('Siap membaca resep');
  const [reviewed, setReviewed] = useState(false);
  const [raw, setRaw] = useState('');
  const [regions, setRegions] = useState<Record<string, number[]>>(
    templates['fa-palekat-v1'].regions,
  );

  useEffect(() => {
    if (!editId) return;

    let active = true;

    fetch('/api/recipes?all=1', { cache: 'no-store' })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw Error(result.error);

        const record = result.data.find(
          (item: { id: string }) => item.id === editId,
        );
        if (!record) throw Error('Arsip resep tidak ditemukan.');

        if (active) {
          setData({ ...record.data, identity: { ...record.data.identity, tanggal: record.data.identity?.tanggal || record.created_at?.slice(0, 10) || localDate() } });
          setStatus(
            `Mengedit resep ${record.recipe_number}. Periksa perubahan sebelum menyimpan.`,
          );
        }
      })
      .catch((error) => {
        if (active) setStatus(String(error));
      });

    return () => {
      active = false;
    };
  }, [editId]);

  function edit(value: Recipe) {
    setData(value);
    setReviewed(false);
  }

  async function scan() {
    if (!file || !prepared) return;

    const hasData = data.identity.kode || data.identity.resep;

    if (hasData && !confirm('Hasil OCR akan memperbarui kolom identitas yang berhasil terbaca. Lanjutkan?')) {
      return;
    }

    setBusy(true);

    try {
      const copy = document.createElement('canvas');
      copy.width = prepared.width;
      copy.height = prepared.height;
      copy.getContext('2d')!.drawImage(prepared, 0, 0);

      const result = await readDocument(file, regions, setStatus, copy);

       edit({ ...data, identity: { ...data.identity, ...Object.fromEntries(Object.entries(result.data.identity).filter(([, value]) => value)) } });
      setRaw(Object.entries(result.parts).map(([area, text]) => `${area}:\n${text}`).join('\n\n'));
       setStatus('Pembacaan selesai. Periksa identitas, tanggal, mesin, dan motif sebelum menyimpan.');
    } catch (error) {
      setStatus(String(error));
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (!data.identity.tanggal || !/^\d{4}-\d{2}-\d{2}$/.test(data.identity.tanggal) || !data.identity.mesin?.trim() || !data.identity.motif?.trim()) {
      setStatus('Isi tanggal, identifikasi mesin, dan motif sebelum menyimpan.');
      return;
    }

    if (
      !reviewed ||
      !data.identity.resep.trim() ||
      !data.identity.kode.trim()
    ) {
      setStatus(
        'Isi kode dan nomor resep, lalu konfirmasi pemeriksaan identitas produk.',
      );
      return;
    }

    setBusy(true);

    try {
      const response = await fetch(editId ? `/api/recipes/${editId}` : '/api/recipes', {
        method: editId ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ source_name: file?.name || null, data }),
      });

      if (response.status === 401) {
        location.assign('/login');
        return;
      }

      const result = await response.json();
      if (!response.ok) throw Error(result.error || 'Gagal menyimpan data');

      location.assign('/recipes/archive');
    } catch (error) {
      setStatus(String(error));
    } finally {
      setBusy(false);
    }
  }

  async function exportData() {
    try {
      await downloadRecipe(data);
    } catch (error) {
      setStatus('Gagal membuat Excel: ' + String(error));
    }
  }

  function selectFile(selected: File | null) {
    if (!selected) return;

    if (selected.size > 15 * 1024 * 1024) {
      setStatus('Batas ukuran 15 MB');
      return;
    }

    setPrepared(null);
    setFile(selected);
    setStatus('Dokumen dipilih. Jalankan OCR untuk membaca identitas produk.');
  }

  function updateRegion(name: string, values: number[], index: number, value: number) {
    const next = [...values];
    next[index] = value;

    const insideBounds =
      next[0] + next[2] <= 1 && next[1] + next[3] <= 1 && next[2] > 0 && next[3] > 0;

    if (insideBounds) setRegions({ ...regions, [name]: next });
  }

  return (
    <AppShell username={username} role={role} isAdmin={isAdmin} fullName={fullName}>
      <div className="page-heading">
        <small>PRODUCTION PLANNING & CONTROL</small>
        <h1>{editId ? 'Edit Resep FA' : 'Scan & Pembacaan Resep FA'}</h1>
        <p>
          Pindai resep untuk mengisi identitas produk, validasi hasil OCR, lalu simpan untuk rekap bulanan.
        </p>
      </div>

      <div className="workspace">
        <section className="panel document">
          <h2>1. Dokumen Resep</h2>
          <p>
            PDF satu halaman atau foto halaman penuh, tegak, dan jelas. Maksimal 15
            MB.
          </p>

          <label className="upload">
            Pilih dokumen
            <input
              disabled={busy}
              type="file"
              accept="application/pdf,image/png,image/jpeg,image/webp"
              onChange={(event) => selectFile(event.target.files?.[0] ?? null)}
            />
          </label>

          <Camera
            disabled={busy}
            onCapture={(captured) => {
              setPrepared(null);
              setFile(captured);
            }}
            onStatus={setStatus}
          />

          {file && (
            <DocumentEditor
              file={file}
              disabled={busy}
              onReady={setPrepared}
              onStatus={setStatus}
            />
          )}

          <button
            className="primary"
            disabled={!file || !prepared || busy}
            onClick={scan}
          >
            {busy ? 'Sedang diproses…' : 'Baca dokumen dengan OCR'}
          </button>

          <details>
            <summary>Pengaturan lanjutan area template</summary>
            <p>Proporsi halaman: X, Y, lebar, tinggi (0–1).</p>

            {Object.entries(regions).map(([name, values]) => (
              <label key={name}>
                {name}
                <div className="region">
                  {values.map((value, index) => (
                    <input
                      key={index}
                      aria-label={`${name} ${fieldOrder[index]}`}
                      type="number"
                      min="0"
                      max="1"
                      step="0.01"
                      value={value}
                      onChange={(event) =>
                        updateRegion(name, values, index, Number(event.target.value))
                      }
                    />
                  ))}
                </div>
              </label>
            ))}
          </details>

          <details open>
            <summary>Hasil Pembacaan OCR</summary>
            <p>Periksa teks sumber identitas, motif, dan tanggal untuk bagian yang belum terbaca.</p>
            <pre>{raw || 'Belum ada hasil.'}</pre>
          </details>
        </section>

        <div>
          <section className="panel">
            {editId && (
              <div className="edit-banner">
                Mengedit arsip resep {data.identity.resep}.{' '}
                <a href="/recipes/archive">Batal edit</a>
              </div>
            )}

            <h2>2. Identitas Produk & Validasi</h2>
            <p>Nomor resep dihitung sekali dalam laporan. Periksa hasil scan dan lengkapi kolom yang belum terbaca.</p>

            <div className="grid">
              {Object.entries(fields).map(([key, label]) => (
                <label key={key}>
                  {String(label)}
                  {key === 'mesin' ? (
                    <select disabled={busy} required value={data.identity[key] || ''} onChange={(event) => edit({ ...data, identity: { ...data.identity, mesin: event.target.value } })}>
                      <option value="">Pilih mesin</option>
                      {machines.map((machine) => <option key={machine}>{machine}</option>)}
                      {data.identity.mesin && !machines.includes(data.identity.mesin) && <option>{data.identity.mesin}</option>}
                    </select>
                  ) : <input
                    disabled={busy}
                    type={key === 'tanggal' ? 'date' : 'text'}
                    required={['resep', 'tanggal', 'motif'].includes(key)}
                    value={data.identity[key] || ''}
                    onChange={(event) =>
                      edit({
                        ...data,
                        identity: { ...data.identity, [key]: event.target.value },
                      })
                    }
                  />}
                </label>
              ))}
            </div>
          </section>

          <section className="panel">
            <h2>3. Validasi & Simpan</h2>

            <label>
              Catatan pemeriksaan
              <textarea
                disabled={busy}
                value={data.notes}
                onChange={(event) => edit({ ...data, notes: event.target.value })}
              />
            </label>

            <label className="check">
              <input
                type="checkbox"
                disabled={busy}
                checked={reviewed}
                onChange={(event) => setReviewed(event.target.checked)}
              />
              Saya sudah memeriksa identitas produk, tanggal, mesin, dan motif berdasarkan dokumen.
            </label>

            <div className="actions">
              <button className="primary" disabled={busy || !reviewed} onClick={save}>
                {editId ? 'Simpan Perubahan' : 'Simpan Data'}
              </button>
              <button disabled={busy} onClick={exportData}>
                Unduh Excel
              </button>
              <button onClick={() => window.print()}>Cetak</button>
            </div>
          </section>

          <section className="panel">
            <a href="/recipes/archive">Buka Arsip Resep →</a>
          </section>
        </div>
      </div>

      <div role="status" aria-live="polite" className="status">
        {status}
      </div>
    </AppShell>
  );
}
