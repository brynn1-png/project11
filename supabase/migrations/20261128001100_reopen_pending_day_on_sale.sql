create or replace function public.record_sale(
  p_idempotency_key uuid,
  p_items jsonb,
  p_notes text,
  p_cash_received numeric
)
returns table (
  sale_id uuid,
  sale_number bigint,
  total_amount numeric,
  payment_method text,
  cash_received numeric,
  change_due numeric,
  sold_at timestamptz,
  cashier_name text,
  notes text,
  items jsonb
)
language plpgsql
security definer
set search_path = ''
set timezone = 'Asia/Manila'
as $$
declare
  v_sale record;
  v_payment_method text;
  v_cash_received numeric(14, 2);
  v_change_due numeric(14, 2);
  v_sold_at timestamptz;
  v_cashier_name text;
  v_notes text;
  v_items jsonb;
  v_business_day_id uuid;
begin
  if p_cash_received is null or p_cash_received <= 0 or p_cash_received > 100000000 then
    raise exception 'Enter a valid cash amount.' using errcode = '22023';
  end if;
  v_cash_received := round(p_cash_received, 2);

  if public.current_app_role() = 'cashier'::public.app_role
    and not exists (select 1 from public.sales sale where sale.idempotency_key = p_idempotency_key) then
    select day.id into v_business_day_id
    from public.business_days day
    where day.business_date = current_date
      and day.status = 'pending_review'::public.business_day_status
    for update;

    if found then
      update public.business_days
      set status = 'open'::public.business_day_status,
          submitted_by = null,
          submitted_at = null
      where id = v_business_day_id;

      insert into public.audit_logs (actor_id, action, entity_type, entity_id)
      values ((select auth.uid()), 'business_day.reopened_by_sale', 'business_day', v_business_day_id::text);
    end if;
  end if;

  select * into strict v_sale
  from public.record_sale(p_idempotency_key, p_items, p_notes);

  select sale.payment_method, sale.cash_received, sale.change_due
  into v_payment_method, v_cash_received, v_change_due
  from public.sales sale
  where sale.id = v_sale.sale_id
  for update;

  if v_payment_method is null then
    v_cash_received := round(p_cash_received, 2);
    if v_cash_received < v_sale.total_amount then
      raise exception 'Cash received is less than the sale total.' using errcode = '22023';
    end if;
    v_change_due := round(v_cash_received - v_sale.total_amount, 2);
    v_payment_method := 'cash';

    update public.sales
    set payment_method = v_payment_method,
        cash_received = v_cash_received,
        change_due = v_change_due
    where id = v_sale.sale_id;

    insert into public.audit_logs (actor_id, action, entity_type, entity_id, details)
    values ((select auth.uid()), 'sale.payment_recorded', 'sale', v_sale.sale_id::text,
      jsonb_build_object('payment_method', v_payment_method, 'cash_received', v_cash_received, 'change_due', v_change_due));
  end if;

  select
    sale.sold_at,
    profile.full_name,
    sale.notes,
    coalesce(jsonb_agg(jsonb_build_object(
      'product_name', product.name,
      'barcode', product.barcode,
      'quantity', item.quantity,
      'unit_price', item.unit_price,
      'line_total', item.line_total
    ) order by product.name), '[]'::jsonb)
  into v_sold_at, v_cashier_name, v_notes, v_items
  from public.sales sale
  join public.profiles profile on profile.id = sale.recorded_by
  join public.sale_items item on item.sale_id = sale.id
  join public.products product on product.id = item.product_id
  where sale.id = v_sale.sale_id
  group by sale.id, profile.full_name;

  return query select
    v_sale.sale_id::uuid,
    v_sale.sale_number::bigint,
    v_sale.total_amount::numeric,
    v_payment_method,
    v_cash_received,
    v_change_due,
    v_sold_at,
    v_cashier_name,
    v_notes,
    v_items;
end;
$$;

notify pgrst, 'reload schema';
