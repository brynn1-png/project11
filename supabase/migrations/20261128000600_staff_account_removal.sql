alter table public.profiles
add column archived_at timestamptz,
add column archived_by uuid references public.profiles (id) on delete set null;

create function public.prevent_archived_staff_changes()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.archived_at is not null
    and (new.role is distinct from old.role or new.status is distinct from old.status) then
    raise exception 'Archived staff accounts cannot be reactivated or changed.' using errcode = '55000';
  end if;
  return new;
end;
$$;

create trigger profiles_prevent_archived_changes
before update of role, status on public.profiles
for each row execute function public.prevent_archived_staff_changes();

create function public.prepare_staff_account_removal(
  p_profile_id uuid,
  p_confirmation_email text
)
returns table (action text, full_name text, email text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_target public.profiles%rowtype;
  v_has_history boolean;
begin
  if not public.has_role(array['administrator'::public.app_role]) then
    raise exception 'Administrator access is required to remove staff accounts.' using errcode = '42501';
  end if;
  perform public.enforce_endpoint_rate_limit('staff_write');
  if p_profile_id = v_actor then
    raise exception 'You cannot remove your own account.' using errcode = '22023';
  end if;

  select profile.* into v_target
  from public.profiles profile
  where profile.id = p_profile_id
  for update;
  if v_target.id is null then
    raise exception 'That staff account was not found.' using errcode = 'P0002';
  end if;
  if v_target.archived_at is not null then
    raise exception 'That staff account is already archived.' using errcode = '55000';
  end if;
  if v_target.status <> 'inactive'::public.account_status then
    raise exception 'Deactivate the staff account before removing it.' using errcode = '55000';
  end if;
  if lower(trim(coalesce(p_confirmation_email, ''))) <> lower(v_target.email) then
    raise exception 'Enter the employee email address exactly to confirm removal.' using errcode = '22023';
  end if;

  v_has_history :=
    exists (select 1 from public.products where created_by = p_profile_id or archived_by = p_profile_id)
    or exists (select 1 from public.inventory_batches where created_by = p_profile_id)
    or exists (select 1 from public.sales where recorded_by = p_profile_id)
    or exists (select 1 from public.inventory_adjustments where performed_by = p_profile_id)
    or exists (select 1 from public.business_days where opened_by = p_profile_id or submitted_by = p_profile_id or verified_by = p_profile_id)
    or exists (select 1 from public.sales_returns where requested_by = p_profile_id or reviewed_by = p_profile_id)
    or exists (select 1 from public.product_barcodes where created_by = p_profile_id)
    or exists (select 1 from public.cashier_remittances where cashier_id = p_profile_id)
    or exists (select 1 from public.product_issue_reports where reported_by = p_profile_id or resolved_by = p_profile_id)
    or exists (select 1 from public.failure_logs where actor_id = p_profile_id)
    or exists (select 1 from public.inventory_units where created_by = p_profile_id)
    or exists (select 1 from public.audit_logs where actor_id = p_profile_id)
    or exists (select 1 from public.profiles where archived_by = p_profile_id);

  if v_has_history then
    update public.profiles
    set archived_at = now(), archived_by = v_actor
    where id = p_profile_id;

    insert into public.audit_logs (actor_id, action, entity_type, entity_id, details)
    values (
      v_actor, 'staff.archived', 'profile', p_profile_id::text,
      jsonb_build_object('email', v_target.email, 'full_name', v_target.full_name, 'role', v_target.role)
    );
    return query select 'archive'::text, v_target.full_name, v_target.email;
    return;
  end if;

  return query select 'delete'::text, v_target.full_name, v_target.email;
end;
$$;

revoke execute on function public.prepare_staff_account_removal(uuid, text) from public, anon;
grant execute on function public.prepare_staff_account_removal(uuid, text) to authenticated;

notify pgrst, 'reload schema';
