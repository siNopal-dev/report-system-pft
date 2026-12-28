/** Pilihan kendala aktif pada form Input Produksi Printing. */
export const printingIssues = [
  'Ganti Motif',
  'Cuci Plangkan',
  'Persiapan Produksi',
  'Ganti Warna',
  'Boiler Thouble',
  'Perbaikan Screen',
  'Mesin Throuble',
  'Uap Down',
  'Couting Blanket',
  'Perbaikan Rakel',
  'Screen Sobek/Bocor',
  'Tunggu Pasta',
  'Tunggu Kain',
  'Cuci Washer',
  'Cuci Spray',
  'Kain Throuble',
  'Air Habis',
  'Listrik Padam',
  'Kebersihan Mesin',
  'Screen Kotor',
  'Lain-lain',
] as const;

/**
 * Nilai lama tetap diterima oleh API agar riwayat bisa diedit/disimpan ulang.
 * Nilai ini tidak ditampilkan pada dropdown baru, kecuali saat mengedit
 * catatan lama yang memang masih memakai nilai tersebut.
 */
export const legacyPrintingIssues = [
  'Tidak Ada',
  'Ganti Motif/Warna',
  'Pasta Saring',
  'Mesin Trouble',
  'Kain Trouble',
  'Air Mati',
  'perbaikan Screen',
  'Perbaikan Rakhel',
] as const;

export const allPrintingIssueValues = [
  ...printingIssues,
  ...legacyPrintingIssues,
] as const;
