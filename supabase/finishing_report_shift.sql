-- Jalankan satu kali pada database Report System sebelum memakai laporan dengan shift.
-- Data lama tidak diubah: baris tanpa shift tetap NULL dan tampil sebagai "Tanpa Shift".
begin;
alter table public.finishing_daily_report add column if not exists shift text;
alter table public.finishing_daily_report drop constraint if exists finishing_daily_report_shift_check;
alter table public.finishing_daily_report add constraint finishing_daily_report_shift_check
  check (shift in ('Shift 1','Shift 2','Shift 3'));
alter table public.finishing_daily_report drop constraint if exists finishing_daily_report_pkey;
create unique index if not exists finishing_daily_report_section_shift_key
  on public.finishing_daily_report(report_date,section,shift);
commit;
