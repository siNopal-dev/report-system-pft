-- Update pilihan kendala Printing pada public.printing_lost_time.
-- Nilai kendala lama tetap diperbolehkan agar riwayat tidak perlu diubah.

begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';

alter table public.printing_lost_time
  drop constraint if exists printing_lost_time_issue_check;

alter table public.printing_lost_time
  add constraint printing_lost_time_issue_check check (issue in (
    -- Daftar kendala terbaru pada form Input Produksi Printing.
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

    -- Label terdahulu: dipertahankan untuk kompatibilitas data historis.
    'Tidak Ada',
    'Ganti Motif/Warna',
    'Pasta Saring',
    'Mesin Trouble',
    'Kain Trouble',
    'Air Mati',
    'perbaikan Screen',
    'Perbaikan Rakhel'
  ));

commit;
