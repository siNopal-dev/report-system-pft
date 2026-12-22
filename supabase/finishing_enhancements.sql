-- Report System: pengembangan input, rekap, dan ekspor Finishing.
-- Jalankan satu kali di Supabase SQL Editor setelah finishing_production.sql
-- dan finishing_multiple_issues.sql. Aman dijalankan ulang.
-- Migrasi ini mempertahankan kolom jumlah produksi lama dan data JSON yang sudah ada.

begin;

-- Kolom lama tetap dipertahankan untuk kompatibilitas dengan riwayat dan API versi sebelumnya.
alter table public.finishing_production
  add column if not exists production_quantity_2 numeric(14,3) not null default 0,
  add column if not exists unit_2 text not null default 'Meter',
  add column if not exists production_quantity_3 numeric(14,3) not null default 0,
  add column if not exists unit_3 text not null default 'Meter',
  add column if not exists production_quantities jsonb not null default '[]'::jsonb,
  add column if not exists kode_produksi text not null default '';

-- Normalisasi nilai NULL dari migrasi lama sebelum kolom dibuat NOT NULL.
update public.finishing_production
set
  production_quantity_2 = coalesce(production_quantity_2, 0),
  unit_2 = coalesce(nullif(unit_2, ''), 'Meter'),
  production_quantity_3 = coalesce(production_quantity_3, 0),
  unit_3 = coalesce(nullif(unit_3, ''), 'Meter'),
  production_quantities = coalesce(production_quantities, '[]'::jsonb),
  kode_produksi = coalesce(kode_produksi, '');

alter table public.finishing_production
  alter column production_quantity_2 set default 0,
  alter column production_quantity_2 set not null,
  alter column unit_2 set default 'Meter',
  alter column unit_2 set not null,
  alter column production_quantity_3 set default 0,
  alter column production_quantity_3 set not null,
  alter column unit_3 set default 'Meter',
  alter column unit_3 set not null,
  alter column production_quantities set default '[]'::jsonb,
  alter column production_quantities set not null,
  alter column kode_produksi set default '',
  alter column kode_produksi set not null;

-- Pastikan batasan data tambahan ada dan konsisten.
alter table public.finishing_production
  drop constraint if exists finishing_production_quantity_2_check,
  drop constraint if exists finishing_production_production_quantity_2_check,
  drop constraint if exists finishing_production_unit_2_check,
  drop constraint if exists finishing_production_quantity_3_check,
  drop constraint if exists finishing_production_production_quantity_3_check,
  drop constraint if exists finishing_production_unit_3_check,
  drop constraint if exists finishing_production_quantities_array_check,
  drop constraint if exists finishing_production_kode_produksi_length;

alter table public.finishing_production
  add constraint finishing_production_quantity_2_check check (production_quantity_2 >= 0),
  add constraint finishing_production_unit_2_check check (unit_2 in ('Meter','Kodi','Potong')),
  add constraint finishing_production_quantity_3_check check (production_quantity_3 >= 0),
  add constraint finishing_production_unit_3_check check (unit_3 in ('Meter','Kodi','Potong')),
  add constraint finishing_production_quantities_array_check check (jsonb_typeof(production_quantities) = 'array'),
  add constraint finishing_production_kode_produksi_length check (length(kode_produksi) <= 100);

-- Migrasikan tiga kolom jumlah lama ketika JSON belum pernah terisi.
-- Ketiga angka dan satuannya disalin; tidak ada nilai produksi yang dibuang.
update public.finishing_production p
set production_quantities = jsonb_build_array(
  jsonb_build_object(
    'quantity', p.production_quantity,
    'unit', p.unit,
    'kode_produksi', coalesce(nullif(p.kode_produksi, ''), ''),
    'konstruksi', '',
    'notes', coalesce(p.notes, '')
  ),
  jsonb_build_object(
    'quantity', p.production_quantity_2,
    'unit', p.unit_2,
    'kode_produksi', '',
    'konstruksi', '',
    'notes', ''
  ),
  jsonb_build_object(
    'quantity', p.production_quantity_3,
    'unit', p.unit_3,
    'kode_produksi', '',
    'konstruksi', '',
    'notes', ''
  )
)
where jsonb_array_length(coalesce(p.production_quantities, '[]'::jsonb)) = 0;

-- Perbaiki kasus migrasi perantara yang hanya menyalin kolom produksi pertama.
-- Kolom ke-2 dan ke-3 hanya ditambahkan bila masih menyimpan nilai non-nol.
update public.finishing_production p
set production_quantities = p.production_quantities ||
  (case when p.production_quantity_2 <> 0 then
    jsonb_build_array(jsonb_build_object(
      'quantity', p.production_quantity_2,
      'unit', p.unit_2,
      'kode_produksi', '',
      'konstruksi', '',
      'notes', ''
    )) else '[]'::jsonb end) ||
  (case when p.production_quantity_3 <> 0 then
    jsonb_build_array(jsonb_build_object(
      'quantity', p.production_quantity_3,
      'unit', p.unit_3,
      'kode_produksi', '',
      'konstruksi', '',
      'notes', ''
    )) else '[]'::jsonb end)
where (
  jsonb_array_length(coalesce(p.production_quantities, '[]'::jsonb)) < 2
  and p.production_quantity_2 <> 0
) or (
  jsonb_array_length(coalesce(p.production_quantities, '[]'::jsonb)) < 3
  and p.production_quantity_3 <> 0
);

-- Tambahkan atribut baru ke semua kelompok yang sudah ada.
-- Nilai description lama disalin ke notes (description juga tetap dipertahankan).
update public.finishing_production p
set production_quantities = (
  select coalesce(
    jsonb_agg(
      item || jsonb_build_object(
        'kode_produksi', coalesce(nullif(item ->> 'kode_produksi', ''), case when ord = 1 then p.kode_produksi else '' end, ''),
        'konstruksi', coalesce(item ->> 'konstruksi', ''),
        'notes', coalesce(nullif(item ->> 'notes', ''), item ->> 'description', '')
      ) order by ord
    ),
    '[]'::jsonb
  )
  from jsonb_array_elements(p.production_quantities) with ordinality as rows(item, ord)
)
where jsonb_array_length(coalesce(p.production_quantities, '[]'::jsonb)) > 0;

-- Sinkronkan kode produksi pada kolom kompatibilitas dengan kelompok pertama.
update public.finishing_production p
set kode_produksi = coalesce(
  nullif(p.kode_produksi, ''),
  p.production_quantities -> 0 ->> 'kode_produksi',
  ''
)
where coalesce(p.kode_produksi, '') = '';

-- Tambahkan catatan kosong ke objek kendala lama tanpa mengubah issue/durasi.
update public.finishing_production p
set issues = (
  select coalesce(
    jsonb_agg(item || jsonb_build_object('notes', coalesce(item ->> 'notes', '')) order by ord),
    '[]'::jsonb
  )
  from jsonb_array_elements(coalesce(p.issues, '[]'::jsonb)) with ordinality as rows(item, ord)
)
where jsonb_typeof(coalesce(p.issues, '[]'::jsonb)) = 'array';

-- Seragamkan label bagian dan mesin mengikuti pilihan baru di aplikasi.
-- Constraint lama dilepas sementara agar nama dapat diperbarui.
-- Hapus sementara seluruh CHECK constraint yang merujuk kolom section.
-- Nama constraint dapat berbeda antarversi migrasi sebelumnya.
do $$
declare
  constraint_row record;
begin
  for constraint_row in
    select conname
    from pg_constraint
    where conrelid = 'public.finishing_production'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%section%'
  loop
    execute format(
      'alter table public.finishing_production drop constraint %I',
      constraint_row.conname
    );
  end loop;
end $$;

update public.finishing_production
set section = 'Desizing/Washing'
where section = 'Washing';

update public.finishing_production
set machine = case
  when section = 'Stenter' and machine = 'Yamuma' then 'Yamuna'
  when section = 'Stenter' and machine = 'MW1' then 'Mikwang I'
  when section = 'Stenter' and machine = 'MW2' then 'Mikwang II'
  when section = 'Desizing/Washing' and machine = 'Xilian' then 'Xian Lian'
  when section = 'Calendar' and machine = 'Sadhu' then 'Sando'
  else machine
end;

alter table public.finishing_production
  add constraint finishing_production_section_allowed_check
    check (section in ('Bakar Bulu','Stenter','Desizing/Washing','Calendar')),
  add constraint finishing_production_machine_section_check check (
    (section = 'Bakar Bulu' and machine in ('Mesin 1','Mesin 2')) or
    (section = 'Stenter' and machine in ('Yamuna','Mikwang I','Mikwang II')) or
    (section = 'Desizing/Washing' and machine in ('Xian Lian','Panon','Haspel')) or
    (section = 'Calendar' and machine in ('Sando','Wakayama','Ramish'))
  );

create index if not exists finishing_production_kode_produksi_idx
  on public.finishing_production (kode_produksi);

commit;
