-- Migrasi tambahan Kode Global untuk database Finishing yang sudah memakai
-- finishing_enhancements.sql versi sebelumnya.
-- Diterapkan pada project Supabase ppc-system.
-- Aman dijalankan ulang; tidak mengubah jumlah, satuan, kode produksi,
-- konstruksi, catatan, maupun kendala yang telah tersimpan.

begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

alter table public.finishing_production
  add column if not exists kode_global text not null default '';

-- Pastikan setiap kelompok produksi memiliki properti kode_global.
-- Jika nilai header sudah ada, nilai itu hanya dipakai untuk kelompok pertama.
update public.finishing_production p
set production_quantities = (
  select coalesce(
    jsonb_agg(
      item || jsonb_build_object(
        'kode_global', coalesce(
          item ->> 'kode_global',
          case when ord = 1 then p.kode_global else '' end,
          ''
        )
      ) order by ord
    ),
    '[]'::jsonb
  )
  from jsonb_array_elements(
    coalesce(p.production_quantities, '[]'::jsonb)
  ) with ordinality as expanded(item, ord)
)
where jsonb_typeof(coalesce(p.production_quantities, '[]'::jsonb)) = 'array'
  and jsonb_array_length(coalesce(p.production_quantities, '[]'::jsonb)) > 0;

-- Sinkronkan kolom header dari kelompok pertama jika masih kosong.
update public.finishing_production
set kode_global = coalesce(
  nullif(kode_global, ''),
  production_quantities -> 0 ->> 'kode_global',
  ''
);

alter table public.finishing_production
  alter column kode_global set default '',
  alter column kode_global set not null,
  drop constraint if exists finishing_production_kode_global_length,
  add constraint finishing_production_kode_global_length
    check (length(kode_global) <= 100);

create index if not exists finishing_production_kode_global_idx
  on public.finishing_production (kode_global);

commit;
