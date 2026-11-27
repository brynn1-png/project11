create or replace function public.enforce_checkout_role()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.has_role(array['cashier'::public.app_role]) then
    raise exception 'Cashier access is required.' using errcode = '42501';
  end if;
  return new;
end;
$$;

create or replace function public.enforce_return_request_role()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.has_role(array['cashier'::public.app_role]) then
    raise exception 'Return-request access is required.' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists sales_returns_checkout_role on public.sales_returns;
drop trigger if exists sales_returns_request_role on public.sales_returns;
create trigger sales_returns_request_role
before insert on public.sales_returns
for each row execute function public.enforce_return_request_role();

revoke execute on function public.enforce_return_request_role() from public, anon, authenticated;

notify pgrst, 'reload schema';
