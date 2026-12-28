-- Jalankan sekali pada database PPC yang sudah berisi tabel printing_lost_time.
-- Data lama tetap dipertahankan dan diberi satuan Meter.
begin;
alter table public.printing_lost_time add column if not exists production_quantity numeric;
alter table public.printing_lost_time add column if not exists unit text not null default 'Meter';
update public.printing_lost_time set production_quantity=production_meters where production_quantity is null;
alter table public.printing_lost_time alter column production_meters drop not null;
alter table public.printing_lost_time add constraint printing_production_quantity_check check (production_quantity >= 0);
alter table public.printing_lost_time add constraint printing_unit_check check (unit in ('Meter','Kodi'));
alter table public.printing_lost_time drop constraint if exists printing_lost_time_issue_check;
alter table public.printing_lost_time add constraint printing_lost_time_issue_check check (issue in (
 'Ganti Motif','Cuci Plangkan','Persiapan Produksi','Ganti Warna','Boiler Thouble',
 'Perbaikan Screen','Mesin Throuble','Uap Down','Couting Blanket','Perbaikan Rakel',
 'Screen Sobek/Bocor','Tunggu Pasta','Tunggu Kain','Cuci Washer','Cuci Spray',
 'Kain Throuble','Air Habis','Listrik Padam','Kebersihan Mesin','Screen Kotor','Lain-lain',
 -- Nilai lama tetap diizinkan untuk mempertahankan riwayat.
 'Tidak Ada','Ganti Motif/Warna','Pasta Saring','Mesin Trouble','Kain Trouble',
 'Air Mati','perbaikan Screen','Perbaikan Rakhel'));
commit;
