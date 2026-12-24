
import { NextRequest, NextResponse } from 'next/server';
import ExcelJS from 'exceljs';
import productionCodes from '../../../../data/kode-produksi.json';
import { currentUser } from '../../../../lib/auth';
import { database } from '../../../../lib/server-db';
import { finishingAllowed } from '../../../../lib/finishing';
import { finishingWhere } from '../../../../lib/finishing-query';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type ProductionQuantity = {
  quantity: number;
  unit: string;
  kode_produksi: string;
  kode_global: string;
  konstruksi: string;
  notes: string;
  description?: string;
};

type FinishingIssue = {
  issue: string;
  lost_minutes: number | null;
  notes?: string;
};

type FinishingRow = {
  id: string;
  production_date: string;
  section: string;
  machine: string;
  shift: string;
  production_quantity: number;
  unit: string;
  production_quantity_2: number;
  unit_2: string;
  production_quantity_3: number;
  unit_3: string;
  kode_produksi: string;
  kode_global: string;
  machine_speed: number;
  issue: string;
  issues: FinishingIssue[] | null;
  notes: string;
  production_quantities: ProductionQuantity[] | null;
  created_at: string;
};

export async function GET(request: NextRequest) {
  try {
    const user = await currentUser();

    if (!user) {
      return NextResponse.json(
        { error: 'Silakan login.' },
        { status: 401 }
      );
    }

    if (!finishingAllowed(user)) {
      return NextResponse.json(
        { error: 'Akses ditolak.' },
        { status: 403 }
      );
    }

    const where = finishingWhere(
      request.nextUrl.searchParams,
      user
    );

    if (!where) {
      return NextResponse.json(
        { error: 'Filter tidak valid.' },
        { status: 400 }
      );
    }

    const workbook = new ExcelJS.Workbook();

    workbook.creator = 'Report System';
    workbook.subject = 'Rekap Produksi Finishing';
    workbook.created = new Date();

    // SHEET 1: PRODUKSI
    const productionSheet = workbook.addWorksheet('Produksi');

    productionSheet.columns = [
      { header: 'Tanggal', key: 'date', width: 16 },
      { header: 'Bagian', key: 'section', width: 23 },
      { header: 'Mesin', key: 'machine', width: 18 },
      { header: 'Shift', key: 'shift', width: 12 },
      { header: 'Jumlah Produksi', key: 'quantity', width: 20 },
      { header: 'Satuan', key: 'unit', width: 12 },
      { header: 'Kode Produksi', key: 'kode_produksi', width: 22 },
      { header: 'Kode Global', key: 'kode_global', width: 22 },
      { header: 'Konstruksi', key: 'konstruksi', width: 22 },
      { header: 'Catatan Produksi', key: 'notes', width: 40 },
      { header: 'Kecepatan Mesin', key: 'speed', width: 20 },
    ];

    // SHEET 2: KENDALA
    const issueSheet = workbook.addWorksheet('Kendala');

    issueSheet.columns = [
      { header: 'Tanggal', key: 'date', width: 16 },
      { header: 'Bagian', key: 'section', width: 23 },
      { header: 'Mesin', key: 'machine', width: 18 },
      { header: 'Shift', key: 'shift', width: 12 },
      { header: 'Kendala', key: 'issue', width: 30 },
      { header: 'Downtime (Menit)', key: 'lost_minutes', width: 20 },
      { header: 'Catatan Kendala', key: 'notes', width: 40 },
    ];

    function styleHeader(sheet: ExcelJS.Worksheet) {
      const header = sheet.getRow(1);

      header.font = {
        bold: true,
        color: { argb: 'FFFFFFFF' },
      };

      header.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FF15315B' },
      };

      header.alignment = {
        vertical: 'middle',
        horizontal: 'center',
      };

      header.height = 24;
    }

    styleHeader(productionSheet);
    styleHeader(issueSheet);

    const pageSize = 1000;

    let cursor: {
      production_date: string;
      created_at: string;
      id: string;
    } | null = null;

    do {
      const params: unknown[] = [...where.values];
      let seek = '';

      if (cursor) {
        params.push(
          cursor.production_date,
          cursor.created_at,
          cursor.id
        );

        seek = `
          and (
            p.production_date,
            p.created_at,
            p.id
          ) < (
            $${params.length - 2}::date,
            $${params.length - 1}::timestamptz,
            $${params.length}::uuid
          )
        `;
      }

      const { rows } = await database().query<FinishingRow>(
        `
          select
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
            kode_produksi,
            kode_global,
            machine_speed::float8,
            issue,
            issues,
            notes,
            production_quantities,
            created_at
          from public.finishing_production p
          where ${where.sql}
          ${seek}
          order by
            p.production_date desc,
            p.created_at desc,
            p.id desc
          limit ${pageSize}
        `,
        params
      );

      for (const row of rows) {
        // Ambil seluruh kelompok produksi.
        // Jika data lama belum memiliki JSONB, gunakan kolom lama.
        const quantities: ProductionQuantity[] =
          Array.isArray(row.production_quantities) &&
          row.production_quantities.length > 0
            ? row.production_quantities
            : [
                {
                  quantity: Number(row.production_quantity) || 0,
                  unit: row.unit || '',
                  kode_produksi: row.kode_produksi || '',
                  kode_global: row.kode_global || '',
                  konstruksi: '',
                  notes: row.notes || '',
                },
                ...(Object.prototype.hasOwnProperty.call(row, 'production_quantity_2')
                  ? [{ quantity: Number(row.production_quantity_2) || 0, unit: row.unit_2 || '', kode_produksi: '', kode_global: '', konstruksi: '', notes: '' }]
                  : []),
                ...(Object.prototype.hasOwnProperty.call(row, 'production_quantity_3')
                  ? [{ quantity: Number(row.production_quantity_3) || 0, unit: row.unit_3 || '', kode_produksi: '', kode_global: '', konstruksi: '', notes: '' }]
                  : []),
              ];

        for (const item of quantities) {
          const construction = item.konstruksi || productionCodes.find(
            (code) => code.kode_produksi.trim().toLowerCase() === (item.kode_produksi || '').trim().toLowerCase()
          )?.konstruksi || '';

          productionSheet.addRow({
            date: row.production_date,
            section: row.section,
            machine: row.machine,
            shift: row.shift,
            quantity: Number(item.quantity) || 0,
            unit: item.unit || '',
            kode_produksi: item.kode_produksi || '',
            kode_global: item.kode_global || (item === quantities[0] ? row.kode_global || '' : ''),
            konstruksi: item.konstruksi || construction,
            notes: item.notes || item.description || '',
            speed: Number(row.machine_speed) || 0,
          });
        }

        // Ambil seluruh kendala beserta catatannya.
        const issues: FinishingIssue[] =
          Array.isArray(row.issues) && row.issues.length > 0
            ? row.issues
            : row.issue
              ? [
                  {
                    issue: row.issue,
                    lost_minutes: null,
                    notes: row.notes || '',
                  },
                ]
              : [];

        for (const item of issues) {
          issueSheet.addRow({
            date: row.production_date,
            section: row.section,
            machine: row.machine,
            shift: row.shift,
            issue: item.issue || '',
            lost_minutes: item.lost_minutes ?? '',
            notes: item.notes || '',
          });
        }
      }

      cursor =
        rows.length === pageSize
          ? {
              production_date: rows[rows.length - 1].production_date,
              created_at: rows[rows.length - 1].created_at,
              id: rows[rows.length - 1].id,
            }
          : null;
    } while (cursor);

    productionSheet.autoFilter = {
      from: 'A1',
      to: 'J1',
    };

    issueSheet.autoFilter = {
      from: 'A1',
      to: 'G1',
    };

    productionSheet.getColumn('quantity').numFmt = '#,##0.###';
    productionSheet.getColumn('speed').numFmt = '#,##0.###';
    issueSheet.getColumn('lost_minutes').numFmt = '#,##0';

    productionSheet.views = [{ state: 'frozen', ySplit: 1 }];
    issueSheet.views = [{ state: 'frozen', ySplit: 1 }];

    const buffer = await workbook.xlsx.writeBuffer();

    return new NextResponse(
      new Uint8Array(buffer as ArrayBuffer),
      {
        headers: {
          'Content-Type':
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'Content-Disposition':
            'attachment; filename="rekap-finishing.xlsx"',
          'Cache-Control': 'no-store',
        },
      }
    );
  } catch (error) {
    console.error('Finishing export error:', error);

    return NextResponse.json(
      { error: 'Gagal membuat file Excel.' },
      { status: 500 }
    );
  }
}
