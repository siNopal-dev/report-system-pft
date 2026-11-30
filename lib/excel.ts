import { fields } from './template-fa.mjs';

const spreadsheetType =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export async function downloadRecipe(data: any) {
  const { Workbook } = await import('exceljs');
  const book = new Workbook();

  book.creator = 'Report System';

  const identity = book.addWorksheet('Identitas');
  identity.addRow(['Identitas resep', 'Nilai']);

  for (const [key, label] of Object.entries(fields)) {
    identity.addRow([label, String(data.identity[key] || '')]);
  }

  identity.addRow(['Catatan', String(data.notes || '')]);

  book.eachSheet((sheet) => {
    sheet.views = [{ state: 'frozen', ySplit: 1 }];
    sheet.columns.forEach((column) => (column.width = 30));
    sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    sheet.getRow(1).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF163B65' },
    };
  });

  const buffer = await book.xlsx.writeBuffer();
  const url = URL.createObjectURL(new Blob([buffer as BlobPart], { type: spreadsheetType }));
  const link = document.createElement('a');

  link.href = url;
  link.download = `Resep_${String(data.identity.resep || 'FA').replace(
    /[^a-zA-Z0-9_-]/g,
    '_',
  )}.xlsx`;
  link.click();

  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function downloadArchive(records: any[]) {
  const { Workbook } = await import('exceljs');
  const book = new Workbook();

  book.creator = 'Report System';

  const recap = book.addWorksheet('Semua Resep');
  recap.addRow([
    'Nomor Resep',
    'Tanggal',
    'Kode Produksi',
    'Nomor Desain',
    'Konstruksi',
    'Corak',
    'Catatan',
    'Tanggal Resep', 'Mesin', 'Motif', 'Nomor Beam', 'Isi Beam', 'Nomor Mesin',
  ]);

  for (const record of records) {
    const data = record.data;
    if (!data) continue;

    const date = new Date(record.created_at);

    recap.addRow([
      String(record.recipe_number),
      date,
      data.identity?.kode || '',
      data.identity?.desain || '',
      data.identity?.konstruksi || '',
      data.identity?.corak || '',
      data.notes || '',
      data.identity?.tanggal || '', data.identity?.mesin || '', data.identity?.motif || '',
      data.identity?.noBeam || '', data.identity?.beam || '', data.identity?.noMesin || '',
    ]);

  }

  for (const sheet of [recap]) {
    sheet.views = [{ state: 'frozen', ySplit: 1 }];
    sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    sheet.getRow(1).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF163B65' },
    };
    sheet.columns.forEach((column) => (column.width = 25));
    sheet.getColumn(2).numFmt = 'dd/mm/yyyy hh:mm';
  }

  const buffer = await book.xlsx.writeBuffer();
  const url = URL.createObjectURL(new Blob([buffer as BlobPart], { type: spreadsheetType }));
  const link = document.createElement('a');

  link.href = url;
  link.download = 'Arsip_Resep_FA.xlsx';
  link.click();

  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function downloadIdentification(records: any[], month?: string) {
  const { Workbook } = await import('exceljs');
  const book = new Workbook();
  const sheet = book.addWorksheet('Identifikasi Resep');
  sheet.addRow(['Tanggal', 'Nomor Resep', 'Nomor Desain', 'Corak / Produk', 'Konstruksi', 'Nomor Beam', 'Isi Beam', 'Nomor Mesin', 'Mesin', 'Motif']);
  for (const record of records) {
    const i = record.data?.identity || {};
    sheet.addRow([i.tanggal || record.created_at.slice(0, 10), record.recipe_number, i.desain || '', i.corak || '', i.konstruksi || '', i.noBeam || '', i.beam || '', i.noMesin || '', i.mesin || '', i.motif || '']);
  }
  sheet.views = [{ state: 'frozen', ySplit: 1 }];
  sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  sheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF163B65' } };
  sheet.columns.forEach((column) => column.width = 23);
  const buffer = await book.xlsx.writeBuffer();
  const url = URL.createObjectURL(new Blob([buffer as BlobPart], { type: spreadsheetType }));
  const link = document.createElement('a');
  link.href = url; link.download = month ? `Laporan_Scan_Resep_${month}.xlsx` : 'Identifikasi_Semua_Resep.xlsx'; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
