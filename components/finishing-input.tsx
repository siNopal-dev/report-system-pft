
'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useSearchParams } from 'next/navigation';
import AppShell from './app-shell';
import {
  finishingMachines,
  finishingShifts,
  finishingUnits,
  finishingIssues,
  type FinishingSection,
  type ProductionQuantity,
} from '../lib/finishing';

type Form = {
  production_date: string;
  section: FinishingSection;
  machine: string;
  shift: string;
  production_quantities: ProductionQuantity[];
  machine_speed: number;
  issues: { issue: string; lost_minutes: string }[];
  notes: string;
};

function today() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

const initial = (section: FinishingSection): Form => ({
  production_date: today(),
  section,
  machine: finishingMachines[section][0],
  shift: 'Shift 1',
  production_quantities: [
    { quantity: 0, unit: 'Meter', description: '' },
  ],
  machine_speed: 0,
  issues: [{ issue: finishingIssues[0], lost_minutes: '' }],
  notes: '',
});

export default function FinishingInput({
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
  const edit = useSearchParams().get('edit');
  const [form, setForm] = useState<Form>(() => initial(sections[0]));
  const [loading, setLoading] = useState(!!edit);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!edit) return;

    let active = true;

    fetch(`/api/finishing?id=${encodeURIComponent(edit)}`, {
      cache: 'no-store',
    })
      .then(async response => {
        const body = await response.json();

        if (!response.ok) {
          throw Error(body.error || 'Gagal membaca data.');
        }

        if (active) {
          const old = body.data;

          const quantities: ProductionQuantity[] =
            Array.isArray(old.production_quantities)
              ? old.production_quantities.map(
                  (item: {
                    quantity: number;
                    unit: string;
                    description?: string;
                  }) => ({
                    quantity: Number(item.quantity ?? 0),
                    unit: finishingUnits.includes(item.unit)
                      ? item.unit
                      : 'Meter',
                    description: String(item.description ?? ''),
                  })
                )
              : [
                  {
                    quantity: Number(old.production_quantity ?? 0),
                    unit: old.unit || 'Meter',
                    description: '',
                  },
                  {
                    quantity: Number(old.production_quantity_2 ?? 0),
                    unit: old.unit_2 || 'Meter',
                    description: '',
                  },
                  {
                    quantity: Number(old.production_quantity_3 ?? 0),
                    unit: old.unit_3 || 'Meter',
                    description: '',
                  },
                ];

          setForm({
            production_date: old.production_date,
            section: old.section,
            machine: old.machine,
            shift: old.shift,
            production_quantities:
              quantities.length > 0
                ? quantities
                : initial(old.section).production_quantities,
            machine_speed: Number(old.machine_speed ?? 0),
            issues: (
              old.issues?.length
                ? old.issues
                : [{ issue: old.issue, lost_minutes: null }]
            ).map(
              (row: {
                issue: string;
                lost_minutes: number | null;
              }) => ({
                issue: row.issue,
                lost_minutes:
                  row.lost_minutes === null
                    ? ''
                    : String(row.lost_minutes),
              })
            ),
            notes: old.notes || '',
          });
        }
      })
      .catch(error => active && setMessage(error.message))
      .finally(() => active && setLoading(false));

    return () => {
      active = false;
    };
  }, [edit]);

  function change<K extends keyof Form>(key: K, value: Form[K]) {
    setForm(old => ({ ...old, [key]: value }));
  }

  function updateQuantity(
    index: number,
    changes: Partial<ProductionQuantity>
  ) {
    setForm(old => ({
      ...old,
      production_quantities: old.production_quantities.map((item, i) =>
        i === index ? { ...item, ...changes } : item
      ),
    }));
  }

  function updateIssue(
    index: number,
    changes: Partial<Form['issues'][number]>
  ) {
    setForm(old => ({
      ...old,
      issues: old.issues.map((row, i) =>
        i === index ? { ...row, ...changes } : row
      ),
    }));
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage('');

    try {
      if (
        form.issues.reduce(
          (sum, row) => sum + Number(row.lost_minutes || 0),
          0
        ) > 1440
      ) {
        throw Error('Total downtime tidak boleh lebih dari 1.440 menit.');
      }

      const data = {
        ...form,
        production_quantities: form.production_quantities.map(item => ({
          quantity: item.quantity,
          unit: item.unit,
          description: (item.description ?? '').trim(),
        })),
        issues: form.issues.map(row => ({
          issue: row.issue,
          lost_minutes:
            row.lost_minutes === '' ? null : Number(row.lost_minutes),
        })),
      };

      const response = await fetch('/api/finishing', {
        method: edit ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(edit ? { id: edit, data } : data),
      });

      const body = await response.json();

      if (!response.ok) {
        throw Error(body.error || 'Gagal menyimpan.');
      }

      if (edit) {
        location.assign('/finishing/recap');
      } else {
        setMessage('Data finishing berhasil disimpan.');
        setForm(initial(sections[0]));
      }
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : 'Gagal menyimpan.'
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppShell username={username} role={role} isAdmin={isAdmin} fullName={fullName}>
      <div className="page-heading">
        <small>FINISHING · PRODUKSI</small>
        <h1>{edit ? 'Edit Produksi Finishing' : 'Input Produksi Finishing'}</h1>
        <p>Catat produksi setiap bagian, mesin, dan shift.</p>
      </div>

      <section className="panel">
        <h2>Data Produksi</h2>

        {loading ? (
          <p>Memuat data…</p>
        ) : (
          <form onSubmit={save}>
            <div className="grid">
              <label>
                Tanggal
                <input
                  type="date"
                  required
                  value={form.production_date}
                  onChange={e => change('production_date', e.target.value)}
                />
              </label>

              <label>
                Bagian
                <select
                  required
                  value={form.section}
                  onChange={e => {
                    const section = e.target.value as FinishingSection;
                    setForm(old => ({
                      ...old,
                      section,
                      machine: finishingMachines[section][0],
                    }));
                  }}
                >
                  {sections.map(section => (
                    <option key={section}>{section}</option>
                  ))}
                </select>
              </label>

              <label>
                Mesin
                <select
                  required
                  value={form.machine}
                  onChange={e => change('machine', e.target.value)}
                >
                  {finishingMachines[form.section].map(machine => (
                    <option key={machine}>{machine}</option>
                  ))}
                </select>
              </label>

              <label>
                Shift
                <select
                  required
                  value={form.shift}
                  onChange={e => change('shift', e.target.value)}
                >
                  {finishingShifts.map(shift => (
                    <option key={shift}>{shift}</option>
                  ))}
                </select>
              </label>
            </div>

            <h2 style={{ marginTop: 24 }}>Jumlah Produksi</h2>

            {form.production_quantities.map((item, index) => (
              <div
                key={index}
                className="grid"
                style={{
                  marginBottom: 16,
                  padding: 14,
                  border: '1px solid #dce1e8',
                  borderRadius: 8,
                  alignItems: 'end',
                }}
              >
                <label>
                  Jumlah Produksi {index + 1}
                  <input
                    type="number"
                    min="0"
                    max="1000000000"
                    step="any"
                    required
                    value={item.quantity}
                    onChange={e =>
                      updateQuantity(index, {
                        quantity: Number(e.target.value),
                      })
                    }
                  />
                </label>

                <label>
                  Satuan
                  <select
                    required
                    value={item.unit}
                    onChange={e =>
                      updateQuantity(index, { unit: e.target.value })
                    }
                  >
                    {finishingUnits.map(unit => (
                      <option key={unit}>{unit}</option>
                    ))}
                  </select>
                </label>

                <label>
                  Keterangan (opsional)
                  <input
                    type="text"
                    maxLength={100}
                    placeholder="Contoh: BM/HP"
                    value={item.description ?? ''}
                    onChange={e =>
                      updateQuantity(index, {
                        description: e.target.value,
                      })
                    }
                  />
                </label>

                {index >= 1 && (
                  <button
                    type="button"
                    onClick={() =>
                      setForm(old => ({
                        ...old,
                        production_quantities:
                          old.production_quantities.filter(
                            (_, i) => i !== index
                          ),
                      }))
                    }
                    style={{
                      width: 'fit-content',
                      padding: '7px 12px',
                      marginTop: 6,
                    }}
                  >
                    Hapus jumlah produksi
                  </button>
                )}
              </div>
            ))}

            <button
              type="button"
              disabled={form.production_quantities.length >= 100}
              onClick={() =>
                setForm(old => ({
                  ...old,
                  production_quantities: [
                    ...old.production_quantities,
                    {
                      quantity: 0,
                      unit: 'Meter',
                      description: '',
                    },
                  ],
                }))
              }
              style={{ marginTop: 4 }}
            >
              + Tambah Jumlah Produksi
            </button>

            <label style={{ marginTop: 24 }}>
              Kecepatan Mesin
              <input
                type="number"
                min="0"
                max="1000000000"
                step="any"
                required
                value={form.machine_speed}
                onChange={e =>
                  change('machine_speed', Number(e.target.value))
                }
              />
            </label>

            <h2 style={{ marginTop: 24 }}>
              Daftar Downtime / Kendala
            </h2>

            {form.issues.map((row, index) => (
              <div
                className="grid"
                key={index}
                style={{ marginBottom: 14, alignItems: 'end' }}
              >
                <label>
                  Downtime {index + 1} (menit, opsional)
                  <input
                    type="number"
                    min="0"
                    max="1440"
                    step="1"
                    value={row.lost_minutes}
                    onChange={e =>
                      updateIssue(index, { lost_minutes: e.target.value })
                    }
                  />
                </label>

                <label>
                  Kendala {index + 1}
                  <select
                    required
                    value={row.issue}
                    onChange={e =>
                      updateIssue(index, { issue: e.target.value })
                    }
                  >
                    {finishingIssues.map(issue => (
                      <option key={issue}>{issue}</option>
                    ))}
                  </select>
                </label>

                <button
                  type="button"
                  disabled={form.issues.length === 1}
                  onClick={() =>
                    setForm(old => ({
                      ...old,
                      issues: old.issues.filter((_, i) => i !== index),
                    }))
                  }
                  style={{
                    width: 'fit-content',
                    padding: '7px 12px',
                    justifySelf: 'start',
                  }}
                >
                  Hapus
                </button>
              </div>
            ))}

            <button
              type="button"
              disabled={form.issues.length >= 30}
              onClick={() =>
                setForm(old => ({
                  ...old,
                  issues: [
                    ...old.issues,
                    { issue: finishingIssues[0], lost_minutes: '' },
                  ],
                }))
              }
            >
              + Tambah Kendala
            </button>

            <label style={{ marginTop: 18 }}>
              Keterangan Umum (opsional)
              <textarea
                maxLength={1000}
                rows={3}
                value={form.notes}
                onChange={e => change('notes', e.target.value)}
              />
            </label>

            <div className="row-actions">
              <button className="primary" disabled={busy}>
                {busy
                  ? 'Menyimpan…'
                  : edit
                    ? 'Simpan Perubahan'
                    : 'Simpan Data'}
              </button>

              <a className="link-button" href="/finishing/recap">
                Lihat Rekap
              </a>
            </div>
          </form>
        )}

        {message && (
          <p role="status" className="status">
            {message}
          </p>
        )}
      </section>
    </AppShell>
  );
}
