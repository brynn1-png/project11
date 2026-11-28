drop trigger if exists sales_prevent_after_cashier_remittance on public.sales;
drop function if exists public.prevent_sale_after_cashier_remittance();

create function public.refresh_cashier_remittance_on_sale()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role public.app_role;
  v_status public.account_status;
begin
  select profile.role, profile.status into v_role, v_status
  from public.profiles profile
  where profile.id = new.recorded_by
  for update;

  if v_status is distinct from 'active'::public.account_status then
    raise exception 'An active account is required.' using errcode = '42501';
  end if;

  if v_role = 'cashier'::public.app_role then
    if new.business_day_id is null then
      raise exception 'A cashier sale requires a business day.' using errcode = '22023';
    end if;

    insert into public.cashier_remittances (business_day_id, cashier_id)
    values (new.business_day_id, new.recorded_by)
    on conflict do nothing;

    update public.cashier_remittances
    set remitted_at = null
    where business_day_id = new.business_day_id
      and cashier_id = new.recorded_by
      and remitted_at is not null;

    if found then
      insert into public.audit_logs (actor_id, action, entity_type, entity_id, details)
      values (
        new.recorded_by,
        'cashier_remittance.reopened_by_sale',
        'business_day',
        new.business_day_id::text,
        jsonb_build_object('sale_id', new.id)
      );
    end if;
  end if;

  return new;
end;
$$;

create trigger sales_refresh_cashier_remittance
before insert on public.sales
for each row execute function public.refresh_cashier_remittance_on_sale();

revoke execute on function public.refresh_cashier_remittance_on_sale() from public, anon, authenticated;

notify pgrst, 'reload schema';
