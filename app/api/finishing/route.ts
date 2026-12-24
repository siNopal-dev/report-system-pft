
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
  p.id,
  p.production_date::text,
  p.section,
  p.machine,
  p.shift,
  p.production_quantity::float8,
  p.unit,
  p.production_quantity_2::float8,
  p.unit_2,
  p.production_quantity_3::float8,
  p.unit_3,
  p.kode_produksi,
  p.kode_global,
  p.machine_speed::float8,
  p.issue,
  p.issues,
  p.notes,
  p.production_quantities,
  p.created_at
`;

async function bodyOf(request: NextRequest) {
  const text = await request.text();

  if (text.length > 1024 * 1024) return null;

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

      const { rows } = await database().query(
        `
        select ${columns}
        from public.finishing_production p
        where p.id = $1
          and p.section = any($2::text[])
        `,
        [id, allowedSections(user)]
      );

      return rows.length
        ? NextResponse.json({ data: rows[0] })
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

    // DATA LAPORAN
    const { rows } = await database().query(
      `
      select ${columns}
      from public.finishing_production p
      where ${where.sql}
      order by
        p.production_date desc,
        p.created_at desc,
        p.id desc
      limit 100
      offset $${where.values.length + 1}
      `,
      [...where.values, (page - 1) * 100]
    );

    // RINGKASAN PRODUKSI PER BAGIAN DAN SATUAN
    const summaryValues: unknown[] = [...where.values];
    let summaryGroupFilter = '';

    const selectedUnit =
      request.nextUrl.searchParams.get('unit') || '';

    if (selectedUnit) {
      summaryValues.push(selectedUnit);
      summaryGroupFilter = `
        and q.item ->> 'unit' = $${summaryValues.length}
      `;
    }

    const summary = await database().query(
      `
      select
        p.section,
        q.item ->> 'unit' as unit,
        count(*)::int as entries,
        coalesce(
          sum(
            coalesce(
              (q.item ->> 'quantity')::numeric,
              0
            )
          ),
          0
        )::float8 as total
      from public.finishing_production p
      cross join lateral jsonb_array_elements(
        case
          when jsonb_array_length(
            coalesce(p.production_quantities, '[]'::jsonb)
          ) > 0
          then p.production_quantities
          else jsonb_build_array(
            jsonb_build_object(
              'quantity', p.production_quantity,
              'unit', p.unit,
              'kode_produksi', p.kode_produksi,
              'kode_global', p.kode_global,
              'konstruksi', '',
              'notes', p.notes
            ),
            jsonb_build_object(
              'quantity', p.production_quantity_2,
              'unit', p.unit_2,
              'kode_produksi', '',
              'kode_global', '',
              'konstruksi', '',
              'notes', ''
            ),
            jsonb_build_object(
              'quantity', p.production_quantity_3,
              'unit', p.unit_3,
              'kode_produksi', '',
              'kode_global', '',
              'konstruksi', '',
              'notes', ''
            )
          )
        end
      ) as q(item)
      where ${where.sql}
      ${summaryGroupFilter}
      group by
        p.section,
        q.item ->> 'unit'
      order by
        p.section,
        q.item ->> 'unit'
      `,
      summaryValues
    );

    // JUMLAH LAPORAN DAN TOTAL DOWNTIME
    const count = await database().query(
      `
      select
        count(*)::int as total,
        coalesce(
          sum(
            coalesce(
              (
                select sum(
                  coalesce(
                    (issue_row.item ->> 'lost_minutes')::numeric,
                    0
                  )
                )
                from jsonb_array_elements(
                  coalesce(p.issues, '[]'::jsonb)
                ) as issue_row(item)
              ),
              0
            )
          ),
          0
        )::float8 as total_downtime
      from public.finishing_production p
      where ${where.sql}
      `,
      where.values
    );

    return NextResponse.json(
      {
        data: rows,
        summary: summary.rows,
        total: count.rows[0].total,
        totalDowntime: count.rows[0].total_downtime,
        page,
      },
      {
        headers: {
          'Cache-Control': 'no-store',
        },
      }
    );
  } catch (error) {
    console.error('Finishing GET error:', error);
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
    if (!finishingAllowed(user)) {
      return fail('Akses ditolak.', 403);
    }

    const data = validateFinishing(await bodyOf(request));

    if (!data) {
      return fail(
        'Periksa tanggal, pilihan, dan angka formulir.',
        400
      );
    }

    if (!allowedSections(user).includes(data.section)) {
      return fail(
        'Bagian ini terkunci untuk akun Anda.',
        403
      );
    }

    const first = data.production_quantities[0];

    const { rows } = await database().query(
      `
      insert into public.finishing_production (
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
        kode_produksi,
        kode_global,
        machine_speed,
        issue,
        issues,
        notes,
        production_quantities,
        created_by
      )
      values (
        $1, $2, $3, $4, $5, $6, $7, $8,
        $9, $10, $11, $12, $13, $14, $15::jsonb, $16, $17::jsonb, $18
      )
      returning id
      `,
      [
        data.production_date,
        data.section,
        data.machine,
        data.shift,
        first.quantity,
        first.unit,
        data.production_quantity_2,
        data.unit_2,
        data.production_quantity_3,
        data.unit_3,
        first.kode_produksi,
        first.kode_global,
        data.machine_speed,
        data.issue,
        JSON.stringify(data.issues),
        data.notes,
        JSON.stringify(data.production_quantities),
        user.id,
      ]
    );

    return NextResponse.json(
      { id: rows[0].id },
      { status: 201 }
    );
  } catch (error) {
    console.error('Finishing POST error:', error);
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
    if (!finishingAllowed(user)) {
      return fail('Akses ditolak.', 403);
    }

    const raw = await bodyOf(request);

    if (!uuid(raw?.id)) {
      return fail('ID tidak valid.', 400);
    }

    const data = validateFinishing(raw?.data);

    if (!data) {
      return fail('Data tidak valid.', 400);
    }

    if (!allowedSections(user).includes(data.section)) {
      return fail(
        'Bagian ini terkunci untuk akun Anda.',
        403
      );
    }

    const first = data.production_quantities[0];

    const { rows } = await database().query(
      `
      update public.finishing_production
      set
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
        kode_produksi = $11,
        kode_global = $12,
        machine_speed = $13,
        issue = $14,
        issues = $15::jsonb,
        notes = $16,
        production_quantities = $17::jsonb,
        updated_at = now()
      where id = $18
        and section = any($19::text[])
      returning id
      `,
      [
        data.production_date,
        data.section,
        data.machine,
        data.shift,
        first.quantity,
        first.unit,
        data.production_quantity_2,
        data.unit_2,
        data.production_quantity_3,
        data.unit_3,
        first.kode_produksi,
        first.kode_global,
        data.machine_speed,
        data.issue,
        JSON.stringify(data.issues),
        data.notes,
        JSON.stringify(data.production_quantities),
        raw.id,
        allowedSections(user),
      ]
    );

    return rows.length
      ? NextResponse.json({ id: rows[0].id })
      : fail('Data tidak ditemukan.', 404);
  } catch (error) {
    console.error('Finishing PUT error:', error);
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
    if (!finishingAllowed(user)) {
      return fail('Akses ditolak.', 403);
    }

    const id = request.nextUrl.searchParams.get('id');

    if (!uuid(id)) {
      return fail('ID tidak valid.', 400);
    }

    const { rowCount } = await database().query(
      `
      delete from public.finishing_production
      where id = $1
        and section = any($2::text[])
      `,
      [id, allowedSections(user)]
    );

    return rowCount
      ? NextResponse.json({ ok: true })
      : fail('Data tidak ditemukan.', 404);
  } catch (error) {
    console.error('Finishing DELETE error:', error);
    return fail('Gagal menghapus data finishing.', 500);
  }
}
