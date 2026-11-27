create or replace function public.remove_inventory_stock(
  p_product_id uuid,
  p_quantity integer,
  p_reason public.adjustment_type,
  p_notes text,
  p_batch_id uuid default null
)
returns table (previous_quantity bigint, resulting_quantity bigint)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_product public.products%rowtype;
  v_batch record;
  v_available bigint;
  v_remaining integer := p_quantity;
  v_take integer;
  v_previous bigint;
begin
  if not public.has_role(array['administrator'::public.app_role, 'manager'::public.app_role]) then
    raise exception 'Manager access is required to remove stock.' using errcode = '42501';
  end if;
  if p_quantity is null or p_quantity < 1 then
    raise exception 'Quantity must be at least one.' using errcode = '22023';
  end if;
  if p_reason not in ('internal_use'::public.adjustment_type, 'damage'::public.adjustment_type, 'expiration'::public.adjustment_type, 'correction'::public.adjustment_type) then
    raise exception 'Select a valid stock removal reason.' using errcode = '22023';
  end if;
  if char_length(trim(coalesce(p_notes, ''))) not between 2 and 500 then
    raise exception 'Explain why the stock is being removed.' using errcode = '22023';
  end if;

  select * into v_product
  from public.products product
  where product.id = p_product_id and product.archived_at is null
  for update;
  if v_product.id is null then
    raise exception 'Active product not found.' using errcode = 'P0002';
  end if;

  perform 1 from public.inventory_batches batch
  where batch.product_id = p_product_id and batch.quantity_remaining > 0
  for update;

  select coalesce(sum(batch.quantity_remaining), 0)::bigint into v_available
  from public.inventory_batches batch
  where batch.product_id = p_product_id
    and batch.quantity_remaining > 0
    and (p_batch_id is null or batch.id = p_batch_id);
  if v_available < p_quantity then
    raise exception 'Only % units are available to remove.', v_available using errcode = '22023';
  end if;
  v_previous := (
    select coalesce(sum(batch.quantity_remaining), 0)::bigint
    from public.inventory_batches batch
    where batch.product_id = p_product_id
  );

  for v_batch in
    select batch.id, batch.quantity_remaining
    from public.inventory_batches batch
    where batch.product_id = p_product_id
      and batch.quantity_remaining > 0
      and (p_batch_id is null or batch.id = p_batch_id)
    order by batch.expires_at asc nulls last, batch.received_at asc, batch.id asc
  loop
    exit when v_remaining = 0;
    v_take := least(v_remaining, v_batch.quantity_remaining);

    update public.inventory_batches
    set quantity_remaining = quantity_remaining - v_take
    where id = v_batch.id;

    insert into public.inventory_adjustments (
      product_id, inventory_batch_id, type, quantity,
      previous_quantity, resulting_quantity, reason, notes, performed_by
    ) values (
      p_product_id, v_batch.id, p_reason, v_take,
      v_batch.quantity_remaining, v_batch.quantity_remaining - v_take,
      'Manual stock removal', trim(p_notes), (select auth.uid())
    );
    v_remaining := v_remaining - v_take;
  end loop;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, details)
  values (
    (select auth.uid()), 'inventory.stock_removed', 'product', p_product_id::text,
    jsonb_build_object(
      'quantity', p_quantity,
      'unit', v_product.stock_unit,
      'reason', p_reason,
      'notes', trim(p_notes),
      'batch_id', p_batch_id,
      'previous_quantity', v_previous,
      'resulting_quantity', v_previous - p_quantity
    )
  );

  return query select v_previous, v_previous - p_quantity;
end;
$$;

revoke execute on function public.remove_inventory_stock(uuid, integer, public.adjustment_type, text, uuid) from public, anon;
grant execute on function public.remove_inventory_stock(uuid, integer, public.adjustment_type, text, uuid) to authenticated;

drop function if exists public.get_inventory_activity(integer);

create function public.get_inventory_activity(activity_limit integer default 100)
returns table (
  activity_id text,
  activity_group_id text,
  reference_number text,
  product_id uuid,
  product_code text,
  product_name text,
  barcode text,
  activity_type text,
  quantity integer,
  actor_name text,
  occurred_at timestamptz,
  notes text
)
language sql
stable
security definer
set search_path = ''
as $$
  select activity.*
  from (
    select
      'RCV-' || batch.id::text as activity_id,
      'RCV-' || batch.id::text as activity_group_id,
      case when batch.receiving_number is not null then 'Receiving #' || batch.receiving_number::text else 'Stock receipt' end as reference_number,
      product.id as product_id,
      product.product_code,
      product.name as product_name,
      product.barcode,
      'Stock In'::text as activity_type,
      batch.quantity_received as quantity,
      coalesce(profile.full_name, 'System') as actor_name,
      batch.received_at as occurred_at,
      case when batch.batch_number is null then 'Inventory received' else 'Batch ' || batch.batch_number end as notes
    from public.inventory_batches batch
    join public.products product on product.id = batch.product_id
    left join public.profiles profile on profile.id = batch.created_by
    where public.has_role(array['administrator'::public.app_role, 'manager'::public.app_role, 'inventory_staff'::public.app_role])

    union all

    select
      'SAL-' || item.id::text,
      'SAL-' || sale.id::text,
      'Sale #' || sale.sale_number::text,
      product.id,
      product.product_code,
      product.name,
      product.barcode,
      'Stock Out'::text,
      item.quantity,
      profile.full_name,
      sale.sold_at,
      sale.notes
    from public.sale_items item
    join public.sales sale on sale.id = item.sale_id
    join public.products product on product.id = item.product_id
    join public.profiles profile on profile.id = sale.recorded_by
    where sale.status = 'completed'
      and (sale.recorded_by = (select auth.uid()) or public.has_role(array['administrator'::public.app_role, 'manager'::public.app_role, 'inventory_staff'::public.app_role]))

    union all

    select
      'ADJ-' || adjustment.id::text,
      'ADJ-' || adjustment.product_id::text || '-' || extract(epoch from adjustment.created_at)::text || '-' || adjustment.performed_by::text,
      'Stock removal'::text,
      product.id,
      product.product_code,
      product.name,
      product.barcode,
      'Stock Removed'::text,
      adjustment.quantity,
      profile.full_name,
      adjustment.created_at,
      adjustment.notes
    from public.inventory_adjustments adjustment
    join public.products product on product.id = adjustment.product_id
    join public.profiles profile on profile.id = adjustment.performed_by
    where adjustment.resulting_quantity < adjustment.previous_quantity
      and adjustment.reason = 'Manual stock removal'
      and public.has_role(array['administrator'::public.app_role, 'manager'::public.app_role, 'inventory_staff'::public.app_role])
  ) activity
  order by activity.occurred_at desc
  limit least(greatest(activity_limit, 1), 500);
$$;

revoke execute on function public.get_inventory_activity(integer) from public, anon;
grant execute on function public.get_inventory_activity(integer) to authenticated;

notify pgrst, 'reload schema';
