drop function if exists public.get_inventory_profit_potential();

create function public.get_sales_profit_summary()
returns table (
  units_sold bigint,
  sales_revenue numeric,
  supplier_cost numeric,
  gross_profit numeric
)
language sql
stable
security definer
set search_path = ''
as $$
  with totals as (
    select
      coalesce(sum(item.quantity), 0)::bigint as units_sold,
      round(coalesce(sum(item.line_total), 0), 2) as sales_revenue,
      round(coalesce(sum(item.quantity * cost.unit_cost), 0), 2) as supplier_cost
    from public.sales sale
    join public.sale_items item on item.sale_id = sale.id
    join public.sale_item_costs cost on cost.sale_item_id = item.id
    where sale.status = 'completed'
  )
  select
    totals.units_sold,
    totals.sales_revenue,
    totals.supplier_cost,
    round(totals.sales_revenue - totals.supplier_cost, 2) as gross_profit
  from totals
  where public.has_role(array['administrator'::public.app_role, 'manager'::public.app_role]);
$$;

revoke execute on function public.get_sales_profit_summary() from public, anon;
grant execute on function public.get_sales_profit_summary() to authenticated;

notify pgrst, 'reload schema';
