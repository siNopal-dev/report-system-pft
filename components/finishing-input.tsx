
'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useSearchParams } from 'next/navigation';
import AppShell from './app-shell';
import productionCodes from '../data/kode-produksi.json';

import {
  finishingMachines,
  finishingShifts,
  finishingIssues,
  finishingUnits,
  type FinishingSection,
  type FinishingData,
  type ProductionQuantity,
} from '../lib/finishing';

type Form = Omit<
  FinishingData,
  'id' | 'created_at' | 'issue' | 'issues' | 'production_quantities' |
  'production_quantity_2' | 'unit_2' | 'production_quantity_3' | 'unit_3'
> & {
  production_quantities: ProductionQuantity[];
  issues: {
    issue: string;
    lost_minutes: string;
    notes: string;
  }[];
};

function today() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function limitNotes(value: string, maxLength = 1000) {
  return value.slice(0, maxLength);
}

function getKonstruksi(kodeProduksi: string) {
  const kode = kodeProduksi.trim().toLowerCase();

  if (!kode) return '';

  return (
    productionCodes.find(
      (item) => item.kode_produksi.trim().toLowerCase() === kode
    )?.konstruksi || ''
  );
}

function emptyQuantity(): ProductionQuantity {
  return {
    quantity: 0,
    unit: 'Kodi',
    kode_produksi: '',
    kode_global: '',
    konstruksi: '',
    notes: '',
  };
}

function initial(section: FinishingSection): Form {
  const first = emptyQuantity();

  return {
    production_date: today(),
    section,
    machine: finishingMachines[section][0],
    shift: 'Shift 1',
    production_quantity: 0,
    unit: 'Kodi',
    kode_produksi: '',
    kode_global: '',
    production_quantities: [first],
    machine_speed: 0,
    issues: [
      {
        issue: finishingIssues[0],
        lost_minutes: '',
        notes: '',
      },
    ],
    notes: '',
  };
}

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

  const [form, setForm] = useState<Form>(() =>
    initial(sections[0])
  );

  const [loading, setLoading] = useState(!!edit);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!edit) return;

    let active = true;

    fetch(`/api/finishing?id=${encodeURIComponent(edit)}`, {
      cache: 'no-store',
    })
      .then(async (response) => {
        const body = await response.json();

        if (!response.ok) {
          throw Error(body.error || 'Gagal membaca data.');
        }

        const saved = body.data;

        const quantities: ProductionQuantity[] =
          Array.isArray(saved.production_quantities) &&
          saved.production_quantities.length > 0
            ? saved.production_quantities.map(
                (row: ProductionQuantity) => ({
                  quantity: Number(row.quantity || 0),
                  unit: row.unit || 'Kodi',
                  kode_produksi: row.kode_produksi || '',
                  kode_global: row.kode_global || '',
                  konstruksi:
                    row.konstruksi ||
                    getKonstruksi(row.kode_produksi || ''),
                  notes: row.notes || row.description || '',
                })
              )
            : [
                {
                  quantity: Number(saved.production_quantity || 0),
                  unit: saved.unit || 'Meter',
                  kode_produksi: saved.kode_produksi || '',
                  kode_global: saved.kode_global || '',
                  konstruksi: getKonstruksi(saved.kode_produksi || ''),
                  notes: saved.notes || '',
                },
                ...(saved.production_quantity_2 !== undefined
                  ? [{ quantity: Number(saved.production_quantity_2 || 0), unit: saved.unit_2 || 'Meter', kode_produksi: '', kode_global: '', konstruksi: '', notes: '' }]
                  : []),
                ...(saved.production_quantity_3 !== undefined
                  ? [{ quantity: Number(saved.production_quantity_3 || 0), unit: saved.unit_3 || 'Meter', kode_produksi: '', kode_global: '', konstruksi: '', notes: '' }]
                  : []),
              ];

        const savedIssues = Array.isArray(saved.issues)
          ? saved.issues
          : [];

        const issues = savedIssues.length
          ? savedIssues.map(
              (row: {
                issue: string;
                lost_minutes: number | null;
                notes?: string;
              }) => ({
                issue: row.issue || finishingIssues[0],
                lost_minutes:
                  row.lost_minutes === null ||
                  row.lost_minutes === undefined
                    ? ''
                    : String(row.lost_minutes),
                notes: row.notes || '',
              })
            )
          : [
              {
                issue: saved.issue || finishingIssues[0],
                lost_minutes: '',
                notes: '',
              },
            ];

        if (active) {
          setForm({
            production_date: saved.production_date,
            section: saved.section,
            machine: saved.machine,
            shift: saved.shift,
            production_quantity: quantities[0].quantity,
            unit: quantities[0].unit,
            kode_produksi: quantities[0].kode_produksi,
            kode_global: quantities[0].kode_global || '',
            production_quantities: quantities,
            machine_speed: Number(saved.machine_speed || 0),
            issues,
            notes: saved.notes || '',
          });
        }
      })
      .catch((error) => {
        if (active) {
          setMessage(error.message);
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [edit]);

  function change<K extends keyof Form>(key: K, value: Form[K]) {
    setForm((old) => ({
      ...old,
      [key]: value,
    }));
  }

  function updateQuantity(
    index: number,
    patch: Partial<ProductionQuantity>
  ) {
    setForm((old) => ({
      ...old,
      production_quantities: old.production_quantities.map(
        (row, i) =>
          i === index
            ? { ...row, ...patch }
            : row
      ),
    }));
  }

  function addQuantity() {
    setForm((old) => {
      if (old.production_quantities.length >= 500) {
        return old;
      }

      return {
        ...old,
        production_quantities: [
          ...old.production_quantities,
          emptyQuantity(),
        ],
      };
    });
  }

  function removeQuantity(index: number) {
    setForm((old) => ({
      ...old,
      production_quantities:
        old.production_quantities.filter(
          (_, i) => i !== index
        ),
    }));
  }

  function updateIssue(
    index: number,
    patch: Partial<Form['issues'][number]>
  ) {
    setForm((old) => ({
      ...old,
      issues: old.issues.map((row, i) =>
        i === index
          ? { ...row, ...patch }
          : row
      ),
    }));
  }

  function addIssue() {
    setForm((old) => {
      if (old.issues.length >= 30) return old;

      return {
        ...old,
        issues: [
          ...old.issues,
          {
            issue: finishingIssues[0],
            lost_minutes: '',
            notes: '',
          },
        ],
      };
    });
  }

  function removeIssue(index: number) {
    setForm((old) => ({
      ...old,
      issues: old.issues.filter(
        (_, i) => i !== index
      ),
    }));
  }

  async function save(event: FormEvent) {
    event.preventDefault();

    setBusy(true);
    setMessage('');

    try {
      if (form.production_quantities.length === 0) {
        throw Error(
          'Minimal harus ada satu kelompok jumlah produksi.'
        );
      }

      if (form.production_quantities.length > 500) {
        throw Error(
          'Maksimal 500 kelompok produksi dalam satu laporan.'
        );
      }

      if (form.issues.length === 0) {
        throw Error(
          'Minimal harus ada satu baris kendala.'
        );
      }

      const totalDowntime = form.issues.reduce(
        (sum, row) =>
          sum + Number(row.lost_minutes || 0),
        0
      );

      if (totalDowntime > 1440) {
        throw Error(
          'Total downtime tidak boleh lebih dari 1.440 menit.'
        );
      }

      const quantities = form.production_quantities.map(
        (row) => ({
          quantity: Number(row.quantity),
          unit: row.unit,
          kode_produksi: row.kode_produksi.trim(),
          kode_global: (row.kode_global || '').trim(),
          konstruksi: row.konstruksi.trim(),
          notes: row.notes.trim(),
        })
      );

      for (let index = 0; index < quantities.length; index++) {
        const row = quantities[index];

        if (!Number.isFinite(row.quantity) || row.quantity < 0) {
          throw Error(
            `Jumlah produksi kelompok ${index + 1} tidak valid.`
          );
        }

        if (!row.unit) {
          throw Error(
            `Satuan kelompok ${index + 1} wajib dipilih.`
          );
        }

        if (!row.kode_produksi) {
          throw Error(
            `Kode Produksi kelompok ${index + 1} wajib diisi.`
          );
        }

        if (!row.konstruksi) {
          throw Error(
            `Konstruksi kelompok ${index + 1} wajib diisi. Pilih dari daftar atau ketik manual.`
          );
        }
      }

      const first = quantities[0];

      const issues = form.issues.map((row, index) => {
        const minutes =
          row.lost_minutes === ''
            ? null
            : Number(row.lost_minutes);

        if (
          minutes !== null &&
          (!Number.isInteger(minutes) ||
            minutes < 0 ||
            minutes > 1440)
        ) {
          throw Error(
            `Waktu downtime kendala ${index + 1} tidak valid.`
          );
        }

        return {
          issue: row.issue,
          lost_minutes: minutes,
          notes: row.notes.trim(),
        };
      });

      const data = {
        production_date: form.production_date,
        section: form.section,
        machine: form.machine,
        shift: form.shift,
        production_quantity: first.quantity,
        unit: first.unit,
        kode_produksi: first.kode_produksi,
        kode_global: first.kode_global,
        machine_speed: Number(form.machine_speed),
        issue: issues[0].issue,
        issues,
        notes: first.notes,
        production_quantities: quantities,
      };

      const response = await fetch('/api/finishing', {
        method: edit ? 'PUT' : 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(
          edit ? { id: edit, data } : data
        ),
      });

      const body = await response.json();

      if (!response.ok) {
        throw Error(
          body.error || 'Gagal menyimpan data.'
        );
      }

      if (edit) {
        location.assign('/finishing/recap');
      } else {
        setMessage(
          'Data finishing berhasil disimpan.'
        );
        setForm(initial(sections[0]));
      }
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : 'Gagal menyimpan data.'
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppShell username={username} role={role} isAdmin={isAdmin} fullName={fullName}>
      <div className="page-heading">
        <small>FINISHING · PRODUKSI</small>
        <h1>
          {edit
            ? 'Edit Produksi Finishing'
            : 'Input Produksi Finishing'}
        </h1>
        <p>
          Catat produksi setiap bagian, mesin, dan shift.
        </p>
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
                  onChange={(e) =>
                    change('production_date', e.target.value)
                  }
                />
              </label>

              <label>
                Bagian
                <select
                  required
                  value={form.section}
                  onChange={(e) => {
                    const section =
                      e.target.value as FinishingSection;

                    setForm((old) => ({
                      ...old,
                      section,
                      machine:
                        finishingMachines[section][0],
                    }));
                  }}
                >
                  {sections.map((section) => (
                    <option
                      key={section}
                      value={section}
                    >
                      {section}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Mesin
                <select
                  required
                  value={form.machine}
                  onChange={(e) =>
                    change('machine', e.target.value)
                  }
                >
                  {finishingMachines[form.section].map(
                    (machine) => (
                      <option
                        key={machine}
                        value={machine}
                      >
                        {machine}
                      </option>
                    )
                  )}
                </select>
              </label>

              <label>
                Shift
                <select
                  required
                  value={form.shift}
                  onChange={(e) =>
                    change('shift', e.target.value)
                  }
                >
                  {finishingShifts.map((shift) => (
                    <option
                      key={shift}
                      value={shift}
                    >
                      {shift}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <h2 style={{ marginTop: 24 }}>
              Jumlah Produksi
            </h2>

            {form.production_quantities.map(
              (row, index) => (
                <div
                  key={index}
                  className="quantity-card"
                >
                  <div className="card-heading">
                    <strong>
                      Kelompok Produksi {index + 1}
                    </strong>

                    <button
                      type="button"
                      disabled={
                        form.production_quantities.length === 1
                      }
                      onClick={() =>
                        removeQuantity(index)
                      }
                    >
                      Hapus
                    </button>
                  </div>

                  <div className="quantity-fields">
                    <label>
                      Jumlah Produksi
                      <input
                        type="number"
                        min="0"
                        max="1000000000"
                        step="any"
                        required
                        value={row.quantity}
                        onChange={(e) =>
                          updateQuantity(index, {
                            quantity:
                              e.target.value === ''
                                ? 0
                                : Number(e.target.value),
                          })
                        }
                      />
                    </label>

                    <label>
                      Satuan
                      <select
                        required
                        value={row.unit}
                        onChange={(e) =>
                          updateQuantity(index, {
                            unit: e.target.value,
                          })
                        }
                      >
                        {finishingUnits.map((unit) => (
                          <option
                            key={unit}
                            value={unit}
                          >
                            {unit}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label>
                      Kode Produksi
                      <input
                        type="text"
                        list={`daftar-kode-produksi-${index}`}
                        placeholder="Ketik atau pilih kode"
                        required
                        value={row.kode_produksi}
                        onChange={(e) => {
                          const kode = e.target.value;
                          const automaticConstruction = getKonstruksi(kode);
                          updateQuantity(index, {
                            kode_produksi: kode,
                            konstruksi: automaticConstruction || row.konstruksi,
                          });
                        }}
                      />

                      <datalist
                        id={`daftar-kode-produksi-${index}`}
                      >
                        {productionCodes.map(
                          (item, i) => (
                            <option
                              key={`${item.kode_produksi}-${i}`}
                              value={item.kode_produksi}
                            />
                          )
                        )}
                      </datalist>
                    </label>

                    <label>
                      Kode Global (Opsional)
                      <input
                        type="text"
                        maxLength={100}
                        value={row.kode_global || ''}
                        onChange={(e) => updateQuantity(index, {
                          kode_global: e.target.value,
                        })}
                        placeholder="Masukkan kode global jika ada"
                      />
                    </label>

                    <label>
                      Konstruksi
                      <input
                        type="text"
                        list={`daftar-konstruksi-${index}`}
                        maxLength={500}
                        required
                        value={row.konstruksi}
                        onChange={(e) => updateQuantity(index, {
                          konstruksi: e.target.value,
                        })}
                        placeholder="Pilih atau ketik konstruksi"
                      />
                      <datalist id={`daftar-konstruksi-${index}`}>
                        {productionCodes.map((item, i) => (
                          <option key={`${item.konstruksi}-${i}`} value={item.konstruksi} />
                        ))}
                      </datalist>
                    </label>
                  </div>

                  <label className="full-width-field">
                    Catatan Produksi (Opsional)
                    <textarea
                      maxLength={1000}
                      rows={2}
                      value={row.notes}
                      onChange={(e) =>
                        updateQuantity(index, {
                          notes: limitNotes(e.target.value),
                        })
                      }
                      placeholder="Isi catatan produksi jika diperlukan..."
                    />
                    <small>Maksimal 1.000 karakter.</small>
                  </label>
                </div>
              )
            )}

            <button
              type="button"
              disabled={
                form.production_quantities.length >= 500
              }
              onClick={addQuantity}
            >
              + Tambah Kelompok Produksi
            </button>

            <small className="helper">
              Kelompok produksi dapat ditambahkan hingga
              500 kelompok dalam satu laporan.
            </small>

            <div
              className="grid"
              style={{ marginTop: 24 }}
            >
              <label>
                Kecepatan Mesin
                <input
                  type="number"
                  min="0"
                  max="1000000000"
                  step="any"
                  required
                  value={form.machine_speed}
                  onChange={(e) =>
                    change(
                      'machine_speed',
                      e.target.value === ''
                        ? 0
                        : Number(e.target.value)
                    )
                  }
                />
              </label>
            </div>

            <h2 style={{ marginTop: 24 }}>
              Daftar Downtime / Kendala
            </h2>

            {form.issues.map((row, index) => (
              <div
                className="issue-card"
                key={index}
              >
                <div className="card-heading">
                  <strong>
                    Kendala {index + 1}
                  </strong>

                  <button
                    type="button"
                    disabled={form.issues.length === 1}
                    onClick={() => removeIssue(index)}
                  >
                    Hapus
                  </button>
                </div>

                <div className="grid">
                  <label>
                    Waktu Downtime (Menit)
                    <input
                      type="number"
                      min="0"
                      max="1440"
                      step="1"
                      value={row.lost_minutes}
                      onChange={(e) =>
                        updateIssue(index, {
                          lost_minutes: e.target.value,
                        })
                      }
                      placeholder="Opsional"
                    />
                  </label>

                  <label>
                    Jenis Kendala
                    <select
                      required
                      value={row.issue}
                      onChange={(e) =>
                        updateIssue(index, {
                          issue: e.target.value,
                        })
                      }
                    >
                      {finishingIssues.map((issue) => (
                        <option
                          key={issue}
                          value={issue}
                        >
                          {issue}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <label className="full-width-field">
                  Catatan Kendala (Opsional)
                  <textarea
                    rows={2}
                    maxLength={1000}
                    value={row.notes}
                    onChange={(e) =>
                      updateIssue(index, {
                        notes: limitNotes(e.target.value),
                      })
                    }
                    placeholder="Jelaskan kendala jika diperlukan..."
                  />
                  <small>Maksimal 1.000 karakter.</small>
                </label>
              </div>
            ))}

            <button
              type="button"
              disabled={form.issues.length >= 30}
              onClick={addIssue}
            >
              + Tambah Kendala
            </button>

            <div className="row-actions">
              <button
                className="primary"
                disabled={busy}
              >
                {busy
                  ? 'Menyimpan…'
                  : edit
                    ? 'Simpan Perubahan'
                    : 'Simpan Data'}
              </button>

              <a
                className="link-button"
                href="/finishing/recap"
              >
                Lihat Rekap
              </a>
            </div>
          </form>
        )}

        {message && (
          <p
            role="status"
            className="status"
          >
            {message}
          </p>
        )}
      </section>

      <style jsx>{`
        .quantity-card,
        .issue-card {
          border: 1px solid var(--border, #d5dbe5);
          border-radius: 12px;
          padding: 16px;
          margin-bottom: 16px;
        }

        .card-heading {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 12px;
          margin-bottom: 14px;
        }

        .card-heading button {
          width: fit-content;
          padding: 7px 12px;
        }

        .quantity-fields {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 12px;
          align-items: start;
        }

        .full-width-field {
          display: block;
          width: 100%;
          max-width: 100%;
          margin-top: 14px;
        }

        .full-width-field textarea {
          display: block;
          width: 100%;
          max-width: 100%;
          box-sizing: border-box;
          margin-top: 6px;
          resize: vertical;
        }

        .full-width-field small,
        .helper {
          display: block;
          margin-top: 5px;
          color: var(--muted, #64748b);
          font-size: 12px;
          font-weight: normal;
        }

        @media (max-width: 640px) {
          .quantity-fields {
            grid-template-columns: minmax(0, 1fr);
            gap: 12px;
          }

          .quantity-fields label,
          .full-width-field {
            width: 100%;
            min-width: 0;
          }

          .quantity-fields input,
          .quantity-fields select {
            width: 100%;
            min-width: 0;
            box-sizing: border-box;
            min-height: 44px;
          }

          .full-width-field textarea {
            min-height: 80px;
          }
        }
      `}</style>
    </AppShell>
  );
}
