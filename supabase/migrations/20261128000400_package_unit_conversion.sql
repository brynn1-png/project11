update public.products
set package_size = 1,
    package_unit = stock_unit;

alter table public.products
add constraint products_package_size_whole check (package_size = trunc(package_size)),
add constraint products_same_unit_single_package check (
  lower(trim(package_unit)) <> lower(trim(stock_unit)) or package_size = 1
);

create or replace function public.update_inventory_product(
  p_product_id uuid,
  p_name text,
  p_description text,
  p_category_id uuid,
  p_package_size numeric,
  p_package_unit text,
  p_stock_unit text,
  p_selling_price numeric,
  p_minimum_stock integer,
  p_expiry_tracking public.expiry_tracking,
  p_barcode text default null,
  p_generate_barcode boolean default false
)
returns table (
  id uuid,
  product_code text,
  barcode text,
  name text,
  description text,
  category_id uuid,
  package_size numeric,
  package_unit text,
  stock_unit text,
  selling_price numeric,
  minimum_stock integer,
  expiry_tracking public.expiry_tracking
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old public.products%rowtype;
  v_barcode text;
  v_factor integer := 1;
  v_new_minimum integer := p_minimum_stock;
  v_convert_stock boolean := false;
begin
  if not public.has_role(array['administrator'::public.app_role, 'manager'::public.app_role]) then
    raise exception 'Manager access is required.' using errcode = '42501';
  end if;

  if p_package_size <> trunc(p_package_size) or p_package_size < 1 then
    raise exception 'Units per package must be a positive whole number.' using errcode = '22023';
  end if;

  select * into v_old from public.products where products.id = p_product_id for update;
  if v_old.id is null or v_old.archived_at is not null then
    raise exception 'Active product not found.' using errcode = 'P0002';
  end if;
  if not exists (select 1 from public.categories c where c.id = p_category_id and c.archived_at is null) then
    raise exception 'Select an active category.' using errcode = '22023';
  end if;

  v_convert_stock := lower(trim(p_stock_unit)) <> lower(v_old.stock_unit)
    and lower(trim(p_package_unit)) = lower(v_old.stock_unit)
    and p_package_size > 1;

  if v_convert_stock then
    if exists (
      select 1 from public.product_issue_reports issue
      where issue.product_id = p_product_id and issue.status = 'pending'
    ) or exists (
      select 1
      from public.sales_returns sale_return
      join public.sales_return_items return_item on return_item.return_id = sale_return.id
      join public.sale_items sale_item on sale_item.id = return_item.sale_item_id
      where sale_item.product_id = p_product_id and sale_return.status = 'pending_review'
    ) then
      raise exception 'Resolve pending product issues and returns before converting stock units.' using errcode = '55000';
    end if;

    v_factor := p_package_size::integer;
    update public.inventory_batches
    set quantity_received = quantity_received * v_factor,
        quantity_remaining = quantity_remaining * v_factor
    where product_id = p_product_id;

    update public.product_costs
    set latest_purchase_price = latest_purchase_price / v_factor,
        average_cost = average_cost / v_factor
    where product_id = p_product_id;

    v_new_minimum := p_minimum_stock * v_factor;
  end if;

  if p_generate_barcode then
    v_barcode := 'INV-' || lpad(nextval('public.internal_barcode_seq')::text, 6, '0');
  else
    v_barcode := trim(coalesce(p_barcode, ''));
  end if;
  if char_length(v_barcode) not between 4 and 64 then
    raise exception 'Barcode must contain 4 to 64 characters.' using errcode = '22023';
  end if;

  if lower(v_barcode) <> lower(v_old.barcode) then
    if exists (select 1 from public.product_barcodes pb where lower(pb.barcode) = lower(v_barcode)) then
      raise exception 'That barcode is already registered or retired.' using errcode = '23505';
    end if;

    update public.product_barcodes
    set is_active = false, retired_at = now()
    where product_id = p_product_id and is_active;

    insert into public.product_barcodes (product_id, barcode, is_active, created_by)
    values (p_product_id, v_barcode, true, (select auth.uid()));
  else
    v_barcode := v_old.barcode;
  end if;

  update public.products p
  set name = trim(p_name),
      description = nullif(trim(coalesce(p_description, '')), ''),
      category_id = p_category_id,
      package_size = p_package_size,
      package_unit = trim(p_package_unit),
      stock_unit = trim(p_stock_unit),
      selling_price = p_selling_price,
      minimum_stock = v_new_minimum,
      expiry_tracking = p_expiry_tracking,
      barcode = v_barcode
  where p.id = p_product_id;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, details)
  values (
    (select auth.uid()),
    case when v_convert_stock then 'product.stock_unit_converted' else 'product.updated' end,
    'product',
    p_product_id::text,
    jsonb_build_object(
      'old_barcode', v_old.barcode,
      'new_barcode', v_barcode,
      'old_stock_unit', v_old.stock_unit,
      'new_stock_unit', trim(p_stock_unit),
      'receiving_unit', trim(p_package_unit),
      'conversion_factor', v_factor
    )
  );

  return query
  select p.id, p.product_code, p.barcode, p.name, p.description, p.category_id,
    p.package_size, p.package_unit, p.stock_unit, p.selling_price,
    p.minimum_stock, p.expiry_tracking
  from public.products p where p.id = p_product_id;
end;
$$;

notify pgrst, 'reload schema';
