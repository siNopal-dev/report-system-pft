
'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import AppShell from './app-shell';
import productionCodes from '../data/kode-produksi.json';

import {
  finishingMachines,
  finishingShifts,
  finishingUnits,
  type FinishingSection,
  type ProductionQuantity,
} from '../lib/finishing';

type IssueEntry = {
  issue: string;
  lost_minutes: number | null;
  notes?: string;
};

type FinishingRow = {
  id: string;
  production_date: string;
  section: FinishingSection;
  machine: string;
  shift: string;
  production_quantity: number;
  unit: string;
  production_quantity_2?: number;
  unit_2?: string;
  production_quantity_3?: number;
  unit_3?: string;
  kode_produksi: string;
  kode_global: string;
  machine_speed: number;
  issue: string;
  issues: IssueEntry[];
  notes: string;
  production_quantities?: ProductionQuantity[];
  created_at: string;
};

type SummaryRow = {
  section: string;
  unit: string;
  entries: number;
  total: number;
};

type Filter = {
  from: string;
  to: string;
  section: string;
  machine: string;
  shift: string;
  unit: string;
  kode_produksi: string;
};

const fmt = (value: number) =>
  Number(value || 0).toLocaleString('id-ID', {
    maximumFractionDigits: 3,
  });

const emptyFilter: Filter = {
  from: '',
  to: '',
  section: '',
  machine: '',
  shift: '',
  unit: '',
  kode_produksi: '',
};

function getKonstruksi(kodeProduksi: string) {
  const normalized = kodeProduksi.trim().toLowerCase();
  return productionCodes.find(
    (item) => item.kode_produksi.trim().toLowerCase() === normalized
  )?.konstruksi || '';
}

function quantitiesOf(row: FinishingRow): ProductionQuantity[] {
  if (
    Array.isArray(row.production_quantities) &&
    row.production_quantities.length > 0
  ) {
    return row.production_quantities.map((item, index) => ({
      ...item,
      kode_global: item.kode_global || (index === 0 ? row.kode_global || '' : ''),
      konstruksi: item.konstruksi || getKonstruksi(item.kode_produksi || ''),
      notes: item.notes || item.description || '',
    }));
  }

  return [
    {
      quantity: Number(row.production_quantity || 0),
      unit: row.unit || '',
      kode_produksi: row.kode_produksi || '',
      kode_global: row.kode_global || '',
      konstruksi: '',
      notes: row.notes || '',
    },
    ...(Object.prototype.hasOwnProperty.call(row, 'production_quantity_2')
      ? [{ quantity: Number(row.production_quantity_2 || 0), unit: row.unit_2 || '', kode_produksi: '', kode_global: '', konstruksi: '', notes: '' }]
      : []),
    ...(Object.prototype.hasOwnProperty.call(row, 'production_quantity_3')
      ? [{ quantity: Number(row.production_quantity_3 || 0), unit: row.unit_3 || '', kode_produksi: '', kode_global: '', konstruksi: '', notes: '' }]
      : []),
  ];
}

export default function FinishingRecap({
  username,
  role,
  sections,
  isAdmin,
  fullName,
}: {
  username: string;
  role: string;
  sections: FinishingSection[];
  isAdmin?: boolean;
  fullName?: string;
}) {
  const [rows, setRows] = useState<FinishingRow[]>([]);
  const [summary, setSummary] = useState<SummaryRow[]>([]);
  const [filter, setFilter] = useState<Filter>(emptyFilter);
  const [message, setMessage] = useState('');
  const [total, setTotal] = useState(0);
  const [totalDowntime, setTotalDowntime] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);

  const totalPages = Math.max(1, Math.ceil(total / 100));

  const machines = useMemo(() => {
    if (filter.section) {
      return [
        ...(finishingMachines[
          filter.section as FinishingSection
        ] || []),
      ];
    }

    return [
      ...new Set(
        sections.flatMap((section) => [
          ...finishingMachines[section],
        ])
      ),
    ];
  }, [filter.section, sections]);

  const queryString = useCallback(
    (includePage: boolean) => {
      const params = new URLSearchParams();

      Object.entries(filter).forEach(([key, value]) => {
        if (value) params.set(key, value);
      });

      if (includePage) {
        params.set('page', String(page));
      }

      return params.toString();
    },
    [filter, page]
  );

  const load = useCallback(async () => {
    setLoading(true);
    setMessage('');

    try {
      const query = queryString(true);

      const response = await fetch(
        `/api/finishing${query ? `?${query}` : ''}`,
        { cache: 'no-store' }
      );

      const body = await response.json();

      if (!response.ok) {
        throw new Error(
          body.error || 'Gagal memuat data Finishing.'
        );
      }

      setRows(body.data || []);
      setSummary(body.summary || []);
      setTotal(Number(body.total || 0));
      setTotalDowntime(Number(body.totalDowntime || 0));
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : 'Gagal memuat data Finishing.'
      );
    } finally {
      setLoading(false);
    }
  }, [queryString]);

  useEffect(() => {
    void load();
  }, [load]);

  function changeFilter(key: keyof Filter, value: string) {
    setFilter((previous) => ({
      ...previous,
      [key]: value,
      ...(key === 'section' ? { machine: '' } : {}),
    }));

    setPage(1);
  }

  async function exportExcel() {
    setExporting(true);
    setMessage('');

    try {
      const query = queryString(false);

      const response = await fetch(
        `/api/finishing/export${query ? `?${query}` : ''}`,
        { cache: 'no-store' }
      );

      if (!response.ok) {
        const body = await response.json();

        throw new Error(
          body.error || 'Gagal mengunduh Excel.'
        );
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');

      link.href = url;
      link.download = 'rekap-finishing.xlsx';

      document.body.appendChild(link);
      link.click();
      link.remove();

      URL.revokeObjectURL(url);
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : 'Gagal mengunduh Excel.'
      );
    } finally {
      setExporting(false);
    }
  }

  async function remove(row: FinishingRow) {
    const confirmed = window.confirm(
      `Hapus produksi ${row.section} - ${row.machine} tanggal ${row.production_date}?`
    );

    if (!confirmed) return;

    setDeleting(row.id);
    setMessage('');

    try {
      const response = await fetch(
        `/api/finishing?id=${encodeURIComponent(row.id)}`,
        { method: 'DELETE' }
      );

      const body = await response.json();

      if (!response.ok) {
        throw new Error(
          body.error || 'Gagal menghapus data.'
        );
      }

      await load();
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : 'Gagal menghapus data.'
      );
    } finally {
      setDeleting(null);
    }
  }

  const totalsByUnit = useMemo(() => {
    const result: Record<string, number> = {};

    summary.forEach((item) => {
      result[item.unit] =
        (result[item.unit] || 0) +
        Number(item.total || 0);
    });

    return result;
  }, [summary]);

  const metrics = [
    ['Jumlah Laporan', fmt(total)],
    ['Total Meter', `${fmt(totalsByUnit.Meter || 0)} meter`],
    ['Total Kodi', `${fmt(totalsByUnit.Kodi || 0)} kodi`],
    ['Total Potong', `${fmt(totalsByUnit.Potong || 0)} potong`],
    ['Total Downtime', `${fmt(totalDowntime)} menit`],
  ];

  return (
    <AppShell username={username} role={role} isAdmin={isAdmin} fullName={fullName}>
      <div className="page-heading">
        <small>FINISHING · PRODUKSI</small>
        <h1>Rekap Produksi Finishing</h1>
        <p>
          Rekap seluruh kelompok produksi berdasarkan tanggal,
          bagian, mesin, shift, Kode Produksi, dan kendala.
        </p>
      </div>

      <div className="dash-metrics">
        {metrics.map(([label, value]) => (
          <div className="grand" key={label}>
            <span>{label}</span>
            <strong>{value}</strong>
          </div>
        ))}
      </div>

      <section className="panel">
        <h2>Filter Rekap</h2>

        <div className="grid">
          <label>
            Dari Tanggal
            <input
              type="date"
              value={filter.from}
              onChange={(event) =>
                changeFilter('from', event.target.value)
              }
            />
          </label>

          <label>
            Sampai Tanggal
            <input
              type="date"
              value={filter.to}
              onChange={(event) =>
                changeFilter('to', event.target.value)
              }
            />
          </label>

          <label>
            Bagian
            <select
              value={filter.section}
              onChange={(event) =>
                changeFilter('section', event.target.value)
              }
            >
              <option value="">Semua Bagian</option>

              {sections.map((section) => (
                <option key={section} value={section}>
                  {section}
                </option>
              ))}
            </select>
          </label>

          <label>
            Mesin
            <select
              value={filter.machine}
              onChange={(event) =>
                changeFilter('machine', event.target.value)
              }
            >
              <option value="">Semua Mesin</option>

              {machines.map((machine) => (
                <option key={machine} value={machine}>
                  {machine}
                </option>
              ))}
            </select>
          </label>

          <label>
            Shift
            <select
              value={filter.shift}
              onChange={(event) =>
                changeFilter('shift', event.target.value)
              }
            >
              <option value="">Semua Shift</option>

              {finishingShifts.map((shift) => (
                <option key={shift} value={shift}>
                  {shift}
                </option>
              ))}
            </select>
          </label>

          <label>
            Satuan
            <select
              value={filter.unit}
              onChange={(event) =>
                changeFilter('unit', event.target.value)
              }
            >
              <option value="">Semua Satuan</option>

              {finishingUnits.map((unit) => (
                <option key={unit} value={unit}>
                  {unit}
                </option>
              ))}
            </select>
          </label>

          <label>
            Kode Produksi
            <input
              type="text"
              maxLength={100}
              placeholder="Cari kode produksi..."
              value={filter.kode_produksi}
              onChange={(event) =>
                changeFilter(
                  'kode_produksi',
                  event.target.value
                )
              }
            />
          </label>
        </div>
      </section>

      <section className="panel">
        <div className="section-head">
          <h2>Daftar Produksi Finishing</h2>

          <div className="row-actions">
            <button
              type="button"
              disabled={loading}
              onClick={() => void load()}
            >
              {loading ? 'Memuat…' : 'Muat Ulang'}
            </button>

            <button
              type="button"
              disabled={exporting}
              onClick={() => void exportExcel()}
            >
              {exporting ? 'Mengunduh…' : 'Unduh Excel'}
            </button>

            <button
              type="button"
              onClick={() => location.assign('/finishing')}
            >
              Tambah Data
            </button>
          </div>
        </div>

        <div
          className="table"
          role="region"
          aria-label="Daftar Produksi Finishing"
          tabIndex={0}
        >
          <table>
            <thead>
              <tr>
                {[
                  'Tanggal',
                  'Bagian',
                  'Mesin',
                  'Shift',
                  'Jumlah Produksi',
                  'Kode Produksi',
                  'Kode Global',
                  'Konstruksi',
                  'Kecepatan Mesin',
                  'Kendala',
                  'Catatan',
                  'Aksi',
                ].map((header) => (
                  <th key={header}>{header}</th>
                ))}
              </tr>
            </thead>

            <tbody>
              {rows.map((row) => {
                const quantities = quantitiesOf(row);

                return (
                  <tr key={row.id}>
                    <td>{row.production_date}</td>
                    <td>{row.section}</td>
                    <td>{row.machine}</td>
                    <td>{row.shift}</td>

                    <td>
                      {quantities.map((item, index) => (
                        <div className="data-line" key={index}>
                          <strong>{fmt(item.quantity)}</strong>
                          {' '}
                          {item.unit}
                        </div>
                      ))}
                    </td>

                    <td>
                      {quantities.map((item, index) => (
                        <div className="data-line" key={index}>
                          {item.kode_produksi || '—'}
                        </div>
                      ))}
                    </td>

                    <td>
                      {quantities.map((item, index) => (
                        <div className="data-line" key={index}>
                          {item.kode_global || '—'}
                        </div>
                      ))}
                    </td>

                    <td>
                      {quantities.map((item, index) => (
                        <div className="data-line" key={index}>
                          {item.konstruksi || '—'}
                        </div>
                      ))}
                    </td>

                    <td>{fmt(row.machine_speed)}</td>

                    <td>
                      {(row.issues || []).map((entry, index) => (
                        <div className="data-line" key={index}>
                          <strong>{index + 1}. {entry.issue}</strong>

                          {entry.lost_minutes !== null && (
                            <div>
                              {fmt(entry.lost_minutes)} menit
                            </div>
                          )}

                          {entry.notes && (
                            <small>{entry.notes}</small>
                          )}
                        </div>
                      ))}

                      {(!row.issues || row.issues.length === 0) &&
                        (row.issue || '—')}
                    </td>

                    <td>
                      {quantities.map((item, index) => (
                        <div className="data-line" key={index}>
                          {item.notes || '—'}
                        </div>
                      ))}
                    </td>

                    <td>
                      <div className="row-actions">
                        <a
                          className="link-button"
                          href={`/finishing?edit=${encodeURIComponent(row.id)}`}
                        >
                          Edit
                        </a>

                        <button
                          className="delete-recipe"
                          type="button"
                          disabled={deleting !== null}
                          onClick={() => void remove(row)}
                        >
                          {deleting === row.id
                            ? 'Menghapus…'
                            : 'Hapus'}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>

            <tfoot>
              <tr>
                <th colSpan={4} scope="row">
                  Total ({fmt(total)} laporan)
                </th>

                <td>
                  <strong>
                    {fmt(totalsByUnit.Meter || 0)} meter
                    <br />
                    {fmt(totalsByUnit.Kodi || 0)} kodi
                    <br />
                    {fmt(totalsByUnit.Potong || 0)} potong
                  </strong>
                </td>

                <td colSpan={6}>
                  Total downtime: {fmt(totalDowntime)} menit
                </td>
              </tr>
            </tfoot>
          </table>

          {!loading && !rows.length && (
            <p className="empty">
              Belum ada catatan untuk filter ini.
            </p>
          )}

          {loading && (
            <p className="empty">
              Sedang memuat data…
            </p>
          )}
        </div>

        <div className="row-actions" style={{ marginTop: 16 }}>
          <button
            type="button"
            disabled={page <= 1 || loading}
            onClick={() =>
              setPage((current) => current - 1)
            }
          >
            Sebelumnya
          </button>

          <span>
            Halaman {page} dari {totalPages}
          </span>

          <button
            type="button"
            disabled={page >= totalPages || loading}
            onClick={() =>
              setPage((current) => current + 1)
            }
          >
            Berikutnya
          </button>
        </div>
      </section>

      {message && (
        <div role="status" className="status">
          {message}
        </div>
      )}
    </AppShell>
  );
}
