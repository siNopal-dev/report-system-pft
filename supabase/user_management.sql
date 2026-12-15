-- PPC System: user management schema
-- Keeps ppc_users.id stable so existing production/session foreign keys remain valid.
-- Run once in the Supabase SQL Editor on the PPC System project.

begin;

alter table public.ppc_users
  add column if not exists full_name text,
  add column if not exists role text not null default 'user',
  add column if not exists access_group text not null default 'all',
  add column if not exists updated_at timestamptz not null default now();

-- Backfill existing accounts without overwriting names/access groups already maintained.
update public.ppc_users
set
  full_name = coalesce(nullif(btrim(full_name), ''), username),
  role = case when username = 'admin' then 'admin' else coalesce(nullif(role, ''), 'user') end,
  access_group = case
    when username = 'admin' then 'all'
    when access_group = 'all' and access_role in ('printing', 'finishing', 'resep') then access_role
    else coalesce(nullif(access_group, ''), 'all')
  end,
  access_role = case
    when username = 'admin' then 'all'
    when access_group = 'all' and access_role in ('printing', 'finishing', 'resep') then access_role
    else coalesce(nullif(access_group, ''), 'all')
  end,
  process_stage = null,
  updated_at = now();

alter table public.ppc_users alter column full_name set not null;

alter table public.ppc_users
  drop constraint if exists ppc_users_access_role_check,
  drop constraint if exists ppc_user_stage_consistency,
  drop constraint if exists ppc_users_role_check,
  drop constraint if exists ppc_users_access_group_check,
  drop constraint if exists ppc_users_admin_access_group_check,
  drop constraint if exists ppc_users_full_name_check;

alter table public.ppc_users
  add constraint ppc_users_full_name_check check (length(btrim(full_name)) > 0),
  add constraint ppc_users_role_check check (role in ('admin', 'user')),
  add constraint ppc_users_access_group_check check (access_group in ('all', 'printing', 'finishing', 'resep')),
  add constraint ppc_users_admin_access_group_check check (role <> 'admin' or access_group = 'all'),
  add constraint ppc_users_access_role_check check (access_role in ('all', 'printing', 'finishing', 'resep')),
  add constraint ppc_user_stage_consistency check (process_stage is null);

create or replace function public.ppc_sync_user_access_fields()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.access_role := new.access_group;
  new.process_stage := null;
  new.updated_at := now();
  return new;
end;
$$;

revoke all on function public.ppc_sync_user_access_fields() from public, anon, authenticated;
grant execute on function public.ppc_sync_user_access_fields() to service_role;

drop trigger if exists ppc_sync_user_access_fields on public.ppc_users;
create trigger ppc_sync_user_access_fields
before insert or update on public.ppc_users
for each row execute function public.ppc_sync_user_access_fields();

commit;
