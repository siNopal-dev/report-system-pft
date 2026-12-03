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
      from public.printing_lost_time order by production_date desc,created_at desc,id desc`);
    const book = new ExcelJS.Workbook();
    book.creator = 'Report System';
    const sheet = book.addWorksheet('Produksi Printing');
    sheet.columns = [
      { header: 'Tanggal', key: 'date', width: 16 },
      { header: 'Shift', key: 'shift', width: 14 },
      { header: 'MC Flat', key: 'machine', width: 14 },
      { header: 'Jumlah Produksi', key: 'quantity', width: 22 },
      { header: 'Satuan', key: 'unit', width: 14 },
      { header: 'Downtime (menit)', key: 'minutes', width: 22 },
      { header: 'Kendala', key: 'issues', width: 48 },
      { header: 'Keterangan', key: 'notes', width: 48 },
    ];
    let meters = 0, kodi = 0, downtime = 0;
    for (const row of rows) {
      const entries: { issue: string; lost_minutes: number | null }[] = Array.isArray(row.issues) && row.issues.length
        ? row.issues : [{ issue: row.issue, lost_minutes: null }];
      sheet.addRow({ date: new Date(`${row.production_date}T00:00:00Z`), shift: row.shift,
        machine: row.mc_flat, quantity: row.production_quantity, unit: row.unit, minutes: row.lost_minutes,
        issues: entries.map(entry => `${entry.issue}${entry.lost_minutes == null ? '' : ` (${entry.lost_minutes} menit)`}`).join('\n'), notes: row.notes });
      if (row.unit === 'Meter') meters += Number(row.production_quantity || 0);
      if (row.unit === 'Kodi') kodi += Number(row.production_quantity || 0);
      downtime += Number(row.lost_minutes || 0);
    }
    sheet.views = [{ state: 'frozen', ySplit: 1 }];
    sheet.autoFilter = { from: 'A1', to: `H${Math.max(1, sheet.rowCount)}` };
    sheet.getColumn('date').numFmt = 'dd/mm/yyyy';
    sheet.getColumn('quantity').numFmt = '#,##0.###';
    sheet.getColumn('minutes').numFmt = '#,##0';
    sheet.getColumn('issues').alignment = { wrapText: true, vertical: 'top' };
    sheet.getColumn('notes').alignment = { wrapText: true, vertical: 'top' };
    const summary = book.addWorksheet('Ringkasan');
    summary.columns = [{ header: 'Keterangan', width: 30 }, { header: 'Total', width: 22 }, { header: 'Satuan', width: 15 }];
    summary.addRows([['Jumlah Input', rows.length, 'input'], ['Total Meter', meters, 'Meter'], ['Total Kodi', kodi, 'Kodi'], ['Total Downtime', downtime, 'menit']]);
    summary.getColumn(2).numFmt = '#,##0.###';
    for (const ws of [sheet, summary]) {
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
