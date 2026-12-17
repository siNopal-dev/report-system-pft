
import { NextRequest, NextResponse } from 'next/server';
import { currentUser, sameOrigin } from '../../../lib/auth';
import { database } from '../../../lib/server-db';
import {
  finishingAllowed,
  allowedSections,
  validateFinishing,
} from '../../../lib/finishing';
import { finishingWhere } from '../../../lib/finishing-query';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const fail = (error: string, status: number) =>
  NextResponse.json({ error }, { status });

const uuid = (value: unknown) =>
  typeof value === 'string' &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);

const columns = `
  id,
  production_date::text,
  section,
  machine,
  shift,
  production_quantity::float8,
  unit,
  production_quantity_2::float8,
  unit_2,
  production_quantity_3::float8,
  unit_3,
  production_quantities,
  machine_speed::float8,
  issue,
  issues,
  notes,
  created_at
`;

function logError(label: string, error: unknown) {
  console.error(label, error);
}

async function bodyOf(request: NextRequest) {
  const text = await request.text();

  if (text.length > 12000) return null;

  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export async function GET(request: NextRequest) {
  try {
    const user = await currentUser();

    if (!user) return fail('Silakan login.', 401);
    if (!finishingAllowed(user)) return fail('Akses ditolak.', 403);

    const id = request.nextUrl.searchParams.get('id');

    if (id) {
      if (!uuid(id)) return fail('ID tidak valid.', 400);

      const result = await database().query(
        `SELECT ${columns}
         FROM public.finishing_production
         WHERE id = $1
         AND section = ANY($2::text[])`,
        [id, allowedSections(user)]
      );

      return result.rows.length
        ? NextResponse.json({ data: result.rows[0] })
        : fail('Data tidak ditemukan.', 404);
    }

    const where = finishingWhere(
      request.nextUrl.searchParams,
      user
    );

    if (!where) return fail('Filter tidak valid.', 400);

    const page = Number(
      request.nextUrl.searchParams.get('page') || 1
    );

    if (
      !Number.isSafeInteger(page) ||
      page < 1 ||
      page > 100000
    ) {
      return fail('Halaman tidak valid.', 400);
    }

    const result = await database().query(
      `SELECT ${columns}
       FROM public.finishing_production
       WHERE ${where.sql}
       ORDER BY production_date DESC, created_at DESC, id DESC
       LIMIT 100
       OFFSET $${where.values.length + 1}`,
      [...where.values, (page - 1) * 100]
    );

    // Ringkasan produksi menggunakan filter yang sama dengan daftar produksi.
    // JSON produksi baru dipakai jika berisi data; selain itu gunakan tiga kolom lama.
    // Filter satuan diterapkan juga ke setiap rincian agar KPI tidak menampilkan
    // satuan lain dari formulir yang kebetulan memiliki satuan terpilih.
    const selectedUnit = request.nextUrl.searchParams.get('unit') || null;
    const summaryUnitParam = where.values.length + 1;

    const summary = await database().query(
      `SELECT
         p.section,
         q.item->>'unit' AS unit,
         COALESCE(q.item->>'description', '') AS description,
         COALESCE(
           SUM(NULLIF(q.item->>'quantity', '')::numeric),
           0
         )::float8 AS total
       FROM public.finishing_production p
       CROSS JOIN LATERAL jsonb_array_elements(
         CASE
           WHEN jsonb_array_length(
             CASE
               WHEN jsonb_typeof(p.production_quantities) = 'array'
               THEN p.production_quantities
               ELSE '[]'::jsonb
             END
           ) > 0
           THEN p.production_quantities
           ELSE jsonb_build_array(
             jsonb_build_object(
               'quantity', p.production_quantity,
               'unit', p.unit,
               'description', ''
             ),
             jsonb_build_object(
               'quantity', p.production_quantity_2,
               'unit', p.unit_2,
               'description', ''
             ),
             jsonb_build_object(
               'quantity', p.production_quantity_3,
               'unit', p.unit_3,
               'description', ''
             )
           )
         END
       ) AS q(item)
       WHERE ${where.sql}
         AND ($${summaryUnitParam}::text IS NULL OR q.item->>'unit' = $${summaryUnitParam}::text)
       GROUP BY
         p.section,
         q.item->>'unit',
         COALESCE(q.item->>'description', '')
       ORDER BY
         p.section,
         q.item->>'unit',
         COALESCE(q.item->>'description', '')`,
      [...where.values, selectedUnit]
    );

    // Jumlah input dihitung dari jumlah formulir unik per bagian,
    // bukan dari jumlah kelompok satuan/keterangan pada rincian JSON.
    const count = await database().query(
      `SELECT
         COUNT(*)::int AS total,
         COALESCE(
           SUM(
             COALESCE(
               (
                 SELECT SUM((issue_row->>'lost_minutes')::numeric)
                 FROM jsonb_array_elements(
                   COALESCE(issues, '[]'::jsonb)
                 ) AS issue_row
               ),
               0
             )
           ),
           0
         )::float8 AS total_downtime,
         COALESCE(
           (
             SELECT jsonb_object_agg(section, entries)
             FROM (
               SELECT section, COUNT(*)::int AS entries
               FROM public.finishing_production
               WHERE ${where.sql}
               GROUP BY section
             ) AS section_totals
           ),
           '{}'::jsonb
         ) AS section_counts
       FROM public.finishing_production
       WHERE ${where.sql}`,
      where.values
    );

    return NextResponse.json(
      {
        data: result.rows,
        summary: summary.rows,
        total: count.rows[0].total,
        totalDowntime: count.rows[0].total_downtime,
        sectionCounts: count.rows[0].section_counts || {},
        page,
      },
      {
        headers: {
          'Cache-Control': 'no-store',
        },
      }
    );
  } catch (error) {
    logError('ERROR GET FINISHING:', error);
    return fail('Gagal memuat data finishing.', 500);
  }
}

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) {
    return fail('Permintaan tidak diizinkan.', 403);
  }

  try {
    const user = await currentUser();

    if (!user) return fail('Silakan login.', 401);
    if (!finishingAllowed(user)) return fail('Akses ditolak.', 403);

    const data = validateFinishing(await bodyOf(request));

    if (!data) {
      return fail(
        'Periksa tanggal, pilihan, dan angka formulir.',
        400
      );
    }

    if (!allowedSections(user).includes(data.section)) {
      return fail('Bagian ini terkunci untuk akun Anda.', 403);
    }

    const result = await database().query(
      `INSERT INTO public.finishing_production (
        production_date,
        section,
        machine,
        shift,
        production_quantity,
        unit,
        production_quantity_2,
        unit_2,
        production_quantity_3,
        unit_3,
        production_quantities,
        machine_speed,
        issue,
        issues,
        notes,
        created_by
      )
      VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8,
        $9, $10, $11::jsonb, $12, $13, $14::jsonb,
        $15, $16
      )
      RETURNING id`,
      [
        data.production_date,
        data.section,
        data.machine,
        data.shift,
        data.production_quantity,
        data.unit,
        data.production_quantity_2,
        data.unit_2,
        data.production_quantity_3,
        data.unit_3,
        JSON.stringify(data.production_quantities),
        data.machine_speed,
        data.issue,
        JSON.stringify(data.issues),
        data.notes,
        user.id,
      ]
    );

    return NextResponse.json(
      { id: result.rows[0].id },
      { status: 201 }
    );
  } catch (error) {
    logError('ERROR POST FINISHING:', error);
    return fail('Gagal menyimpan data finishing.', 500);
  }
}

export async function PUT(request: NextRequest) {
  if (!sameOrigin(request)) {
    return fail('Permintaan tidak diizinkan.', 403);
  }

  try {
    const user = await currentUser();

    if (!user) return fail('Silakan login.', 401);
    if (!finishingAllowed(user)) return fail('Akses ditolak.', 403);

    const raw = await bodyOf(request);

    if (!uuid(raw?.id)) {
      return fail('ID tidak valid.', 400);
    }

    const data = validateFinishing(raw?.data);

    if (!data) return fail('Data tidak valid.', 400);

    if (!allowedSections(user).includes(data.section)) {
      return fail('Bagian ini terkunci untuk akun Anda.', 403);
    }

    const result = await database().query(
      `UPDATE public.finishing_production
       SET
         production_date = $1,
         section = $2,
         machine = $3,
         shift = $4,
         production_quantity = $5,
         unit = $6,
         production_quantity_2 = $7,
         unit_2 = $8,
         production_quantity_3 = $9,
         unit_3 = $10,
         production_quantities = $11::jsonb,
         machine_speed = $12,
         issue = $13,
         issues = $14::jsonb,
         notes = $15,
         updated_at = NOW()
       WHERE id = $16
       AND section = ANY($17::text[])
       RETURNING id`,
      [
        data.production_date,
        data.section,
        data.machine,
        data.shift,
        data.production_quantity,
        data.unit,
        data.production_quantity_2,
        data.unit_2,
        data.production_quantity_3,
        data.unit_3,
        JSON.stringify(data.production_quantities),
        data.machine_speed,
        data.issue,
        JSON.stringify(data.issues),
        data.notes,
        raw.id,
        allowedSections(user),
      ]
    );

    return result.rows.length
      ? NextResponse.json({ id: result.rows[0].id })
      : fail('Data tidak ditemukan.', 404);
  } catch (error) {
    logError('ERROR PUT FINISHING:', error);
    return fail('Gagal memperbarui data finishing.', 500);
  }
}

export async function DELETE(request: NextRequest) {
  if (!sameOrigin(request)) {
    return fail('Permintaan tidak diizinkan.', 403);
  }

  try {
    const user = await currentUser();

    if (!user) return fail('Silakan login.', 401);
    if (!finishingAllowed(user)) return fail('Akses ditolak.', 403);

    const id = request.nextUrl.searchParams.get('id');

    if (!uuid(id)) return fail('ID tidak valid.', 400);

    const result = await database().query(
      `DELETE FROM public.finishing_production
       WHERE id = $1
       AND section = ANY($2::text[])`,
      [id, allowedSections(user)]
    );

    return result.rowCount
      ? NextResponse.json({ ok: true })
      : fail('Data tidak ditemukan.', 404);
  } catch (error) {
    logError('ERROR DELETE FINISHING:', error);
    return fail('Gagal menghapus data finishing.', 500);
  }
}
