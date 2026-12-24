-- Struktur awal tabel produksi Finishing untuk Report System terbaru.
-- Jalankan setelah supabase/user_management.sql.
-- Untuk tabel lama, gunakan supabase/finishing_enhancements.sql.
begin;

create table if not exists public.finishing_production (
  id uuid primary key default gen_random_uuid(),
  production_date date not null,
  section text not null check (section in ('Bakar Bulu','Stenter','Desizing/Washing','Calendar')),
  machine text not null,
  shift text not null check (shift in ('Shift 1','Shift 2','Shift 3')),
  production_quantity numeric(14,3) not null default 0 check (production_quantity >= 0),
  unit text not null default 'Meter' check (unit in ('Meter','Kodi','Potong')),
  production_quantity_2 numeric(14,3) not null default 0 check (production_quantity_2 >= 0),
  unit_2 text not null default 'Meter' check (unit_2 in ('Meter','Kodi','Potong')),
  production_quantity_3 numeric(14,3) not null default 0 check (production_quantity_3 >= 0),
  unit_3 text not null default 'Meter' check (unit_3 in ('Meter','Kodi','Potong')),
  kode_produksi text not null default '' check (length(kode_produksi) <= 100),
  kode_global text not null default '' check (length(kode_global) <= 100),
  production_quantities jsonb not null default '[]'::jsonb check (jsonb_typeof(production_quantities) = 'array'),
  machine_speed numeric(14,3) not null default 0 check (machine_speed >= 0),
  issue text not null check (issue in ('Tidak Ada','Kebersihan','Sambung Kain','Kerusakan Mesin','Tunggu Air','Tunggu Sangan','Bikin Obat','Istirahat','Sholat','Lain Lain')),
  issues jsonb not null default '[]'::jsonb check (jsonb_typeof(issues) = 'array'),
  notes text not null default '' check (length(notes) <= 1000),
  created_by uuid references public.ppc_users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint finishing_machine_section_check check (
    (section = 'Bakar Bulu' and machine in ('Mesin 1','Mesin 2')) or
    (section = 'Stenter' and machine in ('Yamuna','Mikwang I','Mikwang II')) or
    (section = 'Desizing/Washing' and machine in ('Xian Lian','Panon','Haspel')) or
    (section = 'Calendar' and machine in ('Sando','Wakayama','Ramish'))
  )
);

create index if not exists finishing_production_filters_idx
  on public.finishing_production (production_date desc, section, machine, shift);
create index if not exists finishing_production_kode_produksi_idx
  on public.finishing_production (kode_produksi);
create index if not exists finishing_production_kode_global_idx
  on public.finishing_production (kode_global);

alter table public.finishing_production enable row level security;
revoke all on public.finishing_production from public, anon, authenticated;
grant select, insert, update, delete on public.finishing_production to service_role;

commit;
