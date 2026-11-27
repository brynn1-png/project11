create table public.inventory_units (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 24),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create unique index inventory_units_name_unique on public.inventory_units (lower(name));

alter table public.inventory_units enable row level security;

create policy inventory_units_select on public.inventory_units for select to authenticated
using (public.current_app_role() is not null);

create policy inventory_units_insert on public.inventory_units for insert to authenticated
with check (
  created_by = (select auth.uid())
  and public.has_role(array['administrator'::public.app_role, 'manager'::public.app_role])
);

insert into public.inventory_units (name)
values
  ('bag'),
  ('bar'),
  ('bottle'),
  ('box'),
  ('can'),
  ('g'),
  ('jar'),
  ('kg'),
  ('L'),
  ('ml'),
  ('pack'),
  ('pair'),
  ('piece'),
  ('roll'),
  ('sachet'),
  ('set'),
  ('tray'),
  ('tube')
on conflict do nothing;

insert into public.inventory_units (name)
select unit_name
from (
  select trim(stock_unit) as unit_name from public.products
  union
  select trim(package_unit) as unit_name from public.products
) existing_units
where unit_name <> ''
on conflict do nothing;

create function public.require_registered_inventory_units()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.inventory_units where lower(name) = lower(trim(new.stock_unit)))
    or not exists (select 1 from public.inventory_units where lower(name) = lower(trim(new.package_unit))) then
    raise exception 'Select a registered unit of measure.' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger products_registered_units
before insert or update of stock_unit, package_unit on public.products
for each row execute function public.require_registered_inventory_units();

revoke execute on function public.require_registered_inventory_units() from public, anon, authenticated;

grant select, insert on public.inventory_units to authenticated;

notify pgrst, 'reload schema';
