create or replace function public.get_inventory_profit_potential()
returns table (
  product_id uuid,
  product_code text,
  product_name text,
  stock_unit text,
  sellable_quantity bigint,
  potential_revenue numeric,
  inventory_cost numeric,
  potential_gross_profit numeric
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    product.id as product_id,
    product.product_code,
    product.name as product_name,
    product.stock_unit,
    sum(batch.quantity_remaining)::bigint as sellable_quantity,
    round(sum(batch.quantity_remaining * product.selling_price), 2) as potential_revenue,
    round(sum(batch.quantity_remaining * batch.unit_cost), 2) as inventory_cost,
    round(sum(batch.quantity_remaining * (product.selling_price - batch.unit_cost)), 2) as potential_gross_profit
  from public.products product
  join public.inventory_batches batch on batch.product_id = product.id
  where public.has_role(array['administrator'::public.app_role, 'manager'::public.app_role])
    and product.archived_at is null
    and batch.quantity_remaining > 0
    and (batch.expires_at is null or batch.expires_at >= current_date)
  group by product.id
  order by potential_gross_profit desc, product.name;
$$;

revoke execute on function public.get_inventory_profit_potential() from public, anon;
grant execute on function public.get_inventory_profit_potential() to authenticated;

notify pgrst, 'reload schema';
