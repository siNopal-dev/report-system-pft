-- Migrasi Finishing untuk Report System terbaru.
-- Aman dijalankan pada tabel lama maupun tabel yang baru dibuat.
-- Mempertahankan kolom kompatibilitas dan seluruh riwayat produksi.

begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

-- Pastikan semua kolom lama dan baru tersedia. Nilai default menjaga baris existing.
alter table public.finishing_production
  add column if not exists production_quantity_2 numeric(14,3) not null default 0,
  add column if not exists unit_2 text not null default 'Meter',
  add column if not exists production_quantity_3 numeric(14,3) not null default 0,
  add column if not exists unit_3 text not null default 'Meter',
  add column if not exists production_quantities jsonb not null default '[]'::jsonb,
  add column if not exists issues jsonb not null default '[]'::jsonb,
  add column if not exists kode_produksi text not null default '',
  add column if not exists kode_global text not null default '';

-- Normalisasi NULL dari instalasi/perubahan skema terdahulu.
update public.finishing_production
set production_quantity_2 = coalesce(production_quantity_2, 0),
    unit_2 = coalesce(nullif(unit_2, ''), 'Meter'),
    production_quantity_3 = coalesce(production_quantity_3, 0),
    unit_3 = coalesce(nullif(unit_3, ''), 'Meter'),
    production_quantities = coalesce(production_quantities, '[]'::jsonb),
    issues = coalesce(issues, '[]'::jsonb),
    kode_produksi = coalesce(kode_produksi, ''),
    kode_global = coalesce(kode_global, '');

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
  alter column issues set default '[]'::jsonb,
  alter column issues set not null,
  alter column kode_produksi set default '',
  alter column kode_produksi set not null,
  alter column kode_global set default '',
  alter column kode_global set not null;

-- Pindahkan data lama ke format multi-kelompok hanya bila JSON masih kosong.
update public.finishing_production p
set production_quantities = jsonb_build_array(
  jsonb_build_object('quantity', p.production_quantity, 'unit', p.unit,
    'kode_produksi', coalesce(p.kode_produksi, ''), 'kode_global', coalesce(p.kode_global, ''),
    'konstruksi', '', 'notes', coalesce(p.notes, '')),
  jsonb_build_object('quantity', p.production_quantity_2, 'unit', p.unit_2,
    'kode_produksi', '', 'kode_global', '', 'konstruksi', '', 'notes', ''),
  jsonb_build_object('quantity', p.production_quantity_3, 'unit', p.unit_3,
    'kode_produksi', '', 'kode_global', '', 'konstruksi', '', 'notes', '')
)
where jsonb_array_length(coalesce(p.production_quantities, '[]'::jsonb)) = 0;

-- Lengkapi kelompok kedua/ketiga bila JSON dari migrasi antara hanya berisi sebagian data.
update public.finishing_production p
set production_quantities = p.production_quantities ||
  case when jsonb_array_length(p.production_quantities) < 2 and p.production_quantity_2 <> 0
    then jsonb_build_array(jsonb_build_object('quantity', p.production_quantity_2,
      'unit', p.unit_2, 'kode_produksi', '', 'kode_global', '', 'konstruksi', '', 'notes', ''))
    else '[]'::jsonb end ||
  case when jsonb_array_length(p.production_quantities) < 3 and p.production_quantity_3 <> 0
    then jsonb_build_array(jsonb_build_object('quantity', p.production_quantity_3,
      'unit', p.unit_3, 'kode_produksi', '', 'kode_global', '', 'konstruksi', '', 'notes', ''))
    else '[]'::jsonb end
where (jsonb_array_length(p.production_quantities) < 2 and p.production_quantity_2 <> 0)
   or (jsonb_array_length(p.production_quantities) < 3 and p.production_quantity_3 <> 0);

-- Lengkapi properti setiap kelompok tanpa menghapus properti lama.
-- description lama dipertahankan dan juga disalin ke notes jika notes belum ada.
update public.finishing_production p
set production_quantities = (
  select coalesce(jsonb_agg(
    item || jsonb_build_object(
      'kode_produksi', coalesce(nullif(item ->> 'kode_produksi', ''),
        case when ord = 1 then p.kode_produksi else '' end, ''),
      'kode_global', coalesce(nullif(item ->> 'kode_global', ''),
        case when ord = 1 then p.kode_global else '' end, ''),
      'konstruksi', coalesce(item ->> 'konstruksi', ''),
      'notes', coalesce(nullif(item ->> 'notes', ''), item ->> 'description', '')
    ) order by ord), '[]'::jsonb)
  from jsonb_array_elements(p.production_quantities) with ordinality as expanded(item, ord)
)
where jsonb_array_length(p.production_quantities) > 0;

-- Isi kolom header dari kelompok pertama bila kosong.
update public.finishing_production
set kode_produksi = coalesce(nullif(kode_produksi, ''), production_quantities -> 0 ->> 'kode_produksi', ''),
    kode_global = coalesce(nullif(kode_global, ''), production_quantities -> 0 ->> 'kode_global', '');

-- Migrasikan kendala lama ke struktur array dan tambahkan notes tanpa mengganti durasi.
update public.finishing_production
set issues = jsonb_build_array(jsonb_build_object('issue', issue, 'lost_minutes', null, 'notes', ''))
where jsonb_array_length(issues) = 0 and coalesce(issue, '') <> '';

update public.finishing_production p
set issues = (
  select coalesce(jsonb_agg(item || jsonb_build_object('notes', coalesce(item ->> 'notes', ''))
    order by ord), '[]'::jsonb)
  from jsonb_array_elements(p.issues) with ordinality as expanded(item, ord)
)
where jsonb_typeof(p.issues) = 'array';

-- Lepas constraint lama yang berbeda nama antarversi sebelum rename data.
alter table public.finishing_production
  drop constraint if exists finishing_production_quantities_array_check,
  drop constraint if exists finishing_production_quantities_shape,
  drop constraint if exists finishing_production_kode_produksi_length,
  drop constraint if exists finishing_production_kode_global_length,
  drop constraint if exists finishing_production_section_check,
  drop constraint if exists finishing_machine_section_check;

do $$
declare c record;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'public.finishing_production'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%section%'
  loop
    execute format('alter table public.finishing_production drop constraint %I', c.conname);
  end loop;
end $$;

-- Normalisasi label bagian dan nama mesin lama.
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
  add constraint finishing_production_quantities_shape check (
    jsonb_typeof(production_quantities) = 'array'
    and jsonb_array_length(production_quantities) between 1 and 500
  ),
  add constraint finishing_production_kode_produksi_length check (length(kode_produksi) <= 100),
  add constraint finishing_production_kode_global_length check (length(kode_global) <= 100),
  add constraint finishing_production_section_check check (
    section in ('Bakar Bulu','Stenter','Desizing/Washing','Calendar')
  ),
  add constraint finishing_machine_section_check check (
    (section = 'Bakar Bulu' and machine in ('Mesin 1','Mesin 2')) or
    (section = 'Stenter' and machine in ('Yamuna','Mikwang I','Mikwang II')) or
    (section = 'Desizing/Washing' and machine in ('Xian Lian','Panon','Haspel')) or
    (section = 'Calendar' and machine in ('Sando','Wakayama','Ramish'))
  );

create index if not exists finishing_production_kode_produksi_idx
  on public.finishing_production (kode_produksi);
create index if not exists finishing_production_kode_global_idx
  on public.finishing_production (kode_global);

alter table public.finishing_production enable row level security;
revoke all on public.finishing_production from public, anon, authenticated;
grant select, insert, update, delete on public.finishing_production to service_role;

commit;
