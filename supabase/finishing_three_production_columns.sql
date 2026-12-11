-- Tambahan tiga kolom jumlah produksi Finishing.
-- Data lama tetap dipertahankan; kolom kedua dan ketiga otomatis bernilai 0.
begin;
alter table public.finishing_production
  add column if not exists production_quantity_2 numeric(14,3) not null default 0 check (production_quantity_2 >= 0),
  add column if not exists unit_2 text not null default 'Meter' check (unit_2 in ('Meter','Kodi','Potong')),
  add column if not exists production_quantity_3 numeric(14,3) not null default 0 check (production_quantity_3 >= 0),
  add column if not exists unit_3 text not null default 'Meter' check (unit_3 in ('Meter','Kodi','Potong'));
commit;
