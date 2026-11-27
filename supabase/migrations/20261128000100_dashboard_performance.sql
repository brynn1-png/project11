create function public.get_dashboard_performance(
  p_start_date date,
  p_end_date date,
  p_bucket text default 'day'
)
returns table (
  bucket_start date,
  sales_total numeric,
  receipt_count bigint,
  items_sold bigint,
  units_received bigint,
  units_released bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  with bounds as (
    select p_start_date as start_date, p_end_date as end_date, p_bucket as bucket
    where public.current_app_role() is not null
      and p_end_date >= p_start_date
      and p_end_date - p_start_date <= 365
      and p_bucket in ('day', 'month')
  ),
  buckets as (
    select series::date as bucket_start
    from bounds
    cross join lateral generate_series(
      date_trunc(bounds.bucket, bounds.start_date::timestamp),
      date_trunc(bounds.bucket, bounds.end_date::timestamp),
      case when bounds.bucket = 'month' then interval '1 month' else interval '1 day' end
    ) series
  ),
  sales as (
    select
      date_trunc(bounds.bucket, sale.sold_at at time zone 'Asia/Manila')::date as bucket_start,
      coalesce(sum(sale.total_amount), 0)::numeric as sales_total,
      count(*)::bigint as receipt_count,
      coalesce(sum(items.item_count), 0)::bigint as items_sold
    from bounds
    join public.sales sale
      on (sale.sold_at at time zone 'Asia/Manila')::date between bounds.start_date and bounds.end_date
    left join lateral (
      select coalesce(sum(item.quantity), 0)::bigint as item_count
      from public.sale_items item
      where item.sale_id = sale.id
    ) items on true
    where sale.status = 'completed'
      and (
        sale.recorded_by = (select auth.uid())
        or public.has_role(array['administrator'::public.app_role, 'manager'::public.app_role])
      )
    group by 1
  ),
  received as (
    select
      date_trunc(bounds.bucket, batch.received_at at time zone 'Asia/Manila')::date as bucket_start,
      coalesce(sum(batch.quantity_received), 0)::bigint as units_received
    from bounds
    join public.inventory_batches batch
      on (batch.received_at at time zone 'Asia/Manila')::date between bounds.start_date and bounds.end_date
    where public.has_role(array[
      'administrator'::public.app_role,
      'manager'::public.app_role,
      'inventory_staff'::public.app_role
    ])
    group by 1
  ),
  released as (
    select
      date_trunc(bounds.bucket, sale.sold_at at time zone 'Asia/Manila')::date as bucket_start,
      coalesce(sum(item.quantity), 0)::bigint as units_released
    from bounds
    join public.sales sale
      on (sale.sold_at at time zone 'Asia/Manila')::date between bounds.start_date and bounds.end_date
    join public.sale_items item on item.sale_id = sale.id
    where sale.status = 'completed'
      and (
        sale.recorded_by = (select auth.uid())
        or public.has_role(array[
          'administrator'::public.app_role,
          'manager'::public.app_role,
          'inventory_staff'::public.app_role
        ])
      )
    group by 1
  )
  select
    bucket.bucket_start,
    coalesce(sales.sales_total, 0),
    coalesce(sales.receipt_count, 0),
    coalesce(sales.items_sold, 0),
    coalesce(received.units_received, 0),
    coalesce(released.units_released, 0)
  from buckets bucket
  left join sales on sales.bucket_start = bucket.bucket_start
  left join received on received.bucket_start = bucket.bucket_start
  left join released on released.bucket_start = bucket.bucket_start
  order by bucket.bucket_start;
$$;

revoke execute on function public.get_dashboard_performance(date, date, text) from public, anon;
grant execute on function public.get_dashboard_performance(date, date, text) to authenticated;

notify pgrst, 'reload schema';
