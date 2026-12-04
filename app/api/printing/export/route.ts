import { NextResponse } from 'next/server';
import ExcelJS from 'exceljs';
import { currentUser } from '../../../../lib/auth';
import { database } from '../../../../lib/server-db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const user = await currentUser();
    if (!user) return NextResponse.json({ error: 'Silakan login.' }, { status: 401 });
    if (user.access_role !== 'printing' && user.access_role !== 'all') {
      return NextResponse.json({ error: 'Akses printing belum diberikan.' }, { status: 403 });
    }
    const { rows } = await database().query(`select production_date::text,shift,mc_flat,
      production_quantity::float8,unit,lost_minutes,issue,issues,notes
      from public.printing_lost_time order by production_date asc,mc_flat asc,shift asc,created_at asc,id asc`);
    const book = new ExcelJS.Workbook();
    book.creator = 'Report System';
    const sheet = book.addWorksheet('Produksi Printing');
    sheet.columns = [
      { header: 'Tanggal', key: 'date', width: 16 },
      { header: 'MC Flat', key: 'machine', width: 14 },
      { header: 'Shift', key: 'shift', width: 14 },
      { header: 'Jumlah Produksi', key: 'quantity', width: 22 },
      { header: 'Satuan', key: 'unit', width: 14 },
      { header: 'Downtime (menit)', key: 'minutes', width: 22 },
      { header: 'Kendala', key: 'issues', width: 48 },
      { header: 'Keterangan', key: 'notes', width: 48 },
    ];
    const detail = book.addWorksheet('Detail Kendala');
    detail.columns = [
      { header: 'Tanggal', key: 'date', width: 16 },
      { header: 'MC Flat', key: 'machine', width: 14 },
      { header: 'Shift', key: 'shift', width: 14 },
      { header: 'Kendala', key: 'issue', width: 34 },
      { header: 'Downtime (menit)', key: 'minutes', width: 22 },
      { header: 'Frekuensi', key: 'frequency', width: 15 },
      { header: 'Keterangan', key: 'notes', width: 48 },
    ];
    for (const row of rows) {
      const entries: { issue: string; lost_minutes: number | null }[] = Array.isArray(row.issues) && row.issues.length
        ? row.issues : [{ issue: row.issue, lost_minutes: row.lost_minutes }];
      const date = new Date(`${row.production_date}T00:00:00Z`);
      sheet.addRow({ date, shift: row.shift,
        machine: row.mc_flat, quantity: row.production_quantity, unit: row.unit, minutes: row.lost_minutes,
        issues: entries.map(entry => `${entry.issue}${entry.lost_minutes == null ? '' : ` (${entry.lost_minutes} menit)`}`).join('\n'), notes: row.notes });
      const quantityCell = sheet.getRow(sheet.rowCount).getCell('quantity');
      quantityCell.numFmt = Number.isInteger(row.production_quantity) ? '#,##0' : '#,##0.000';
      for (const entry of entries) {
        if (!entry.issue || entry.issue.trim().toLowerCase() === 'tidak ada') continue;
        detail.addRow({ date, machine: row.mc_flat, shift: row.shift,
          issue: entry.issue, minutes: entry.lost_minutes ?? null, frequency: 1, notes: row.notes });
      }
    }
    sheet.views = [{ state: 'frozen', ySplit: 1 }];
    sheet.autoFilter = { from: 'A1', to: `H${Math.max(1, sheet.rowCount)}` };
    sheet.getColumn('date').numFmt = 'dd/mm/yyyy';
    sheet.getColumn('minutes').numFmt = '#,##0';
    sheet.getColumn('issues').alignment = { wrapText: true, vertical: 'top' };
    sheet.getColumn('notes').alignment = { wrapText: true, vertical: 'top' };
    detail.views = [{ state: 'frozen', ySplit: 1 }];
    detail.autoFilter = { from: 'A1', to: `G${Math.max(1, detail.rowCount)}` };
    detail.getColumn('date').numFmt = 'dd/mm/yyyy';
    detail.getColumn('minutes').numFmt = '#,##0';
    detail.getColumn('frequency').numFmt = '0';
    detail.getColumn('notes').alignment = { wrapText: true, vertical: 'top' };
    for (const ws of [sheet, detail]) {
      ws.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
      ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF15315B' } };
    }
    const buffer = await book.xlsx.writeBuffer();
    return new NextResponse(new Uint8Array(buffer as ArrayBuffer), { headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': 'attachment; filename="rekap-produksi-printing.xlsx"',
      'Cache-Control': 'no-store',
    } });
  } catch {
    return NextResponse.json({ error: 'Gagal membuat file Excel.' }, { status: 500 });
  }
}
