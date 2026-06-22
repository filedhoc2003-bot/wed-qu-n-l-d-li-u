create extension if not exists pgcrypto;

create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text not null unique,
  address text,
  facebook_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  product_code text not null unique,
  name text not null,
  image_url text,
  cost_price numeric(14,2) not null default 0,
  sale_price numeric(14,2) not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  sku text not null unique,
  color text not null,
  size text not null,
  stock integer not null default 0,
  cost_price numeric(14,2) not null default 0,
  sale_price numeric(14,2) not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(product_id, color, size)
);

create table if not exists public.inventory (
  id uuid primary key default gen_random_uuid(),
  product_variant_id uuid not null unique references public.product_variants(id) on delete cascade,
  quantity_available integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_code text not null unique,
  order_date date not null default current_date,
  customer_id uuid references public.customers(id) on delete set null,
  customer_name text not null,
  phone text not null,
  address text not null default '',
  facebook_url text not null default '',
  product_name text not null default '',
  color text not null default '',
  size text not null default '',
  quantity integer not null default 1,
  sale_price numeric(14,2) not null default 0,
  shipping_fee numeric(14,2) not null default 0,
  total_amount numeric(14,2) not null default 0,
  status text not null default 'Chờ xác nhận' check (status in ('Chờ xác nhận', 'Đang giao', 'Hoàn thành', 'Hoàn đơn', 'Hủy đơn')),
  note text not null default '',
  product_variant_id uuid references public.product_variants(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_variant_id uuid references public.product_variants(id) on delete set null,
  product_name text not null,
  color text not null default '',
  size text not null default '',
  quantity integer not null default 1,
  unit_price numeric(14,2) not null default 0,
  line_total numeric(14,2) not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.settings (
  id uuid primary key default gen_random_uuid(),
  shop_name text not null default 'Shop quần áo nữ',
  shop_phone text,
  shop_address text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_orders_order_date on public.orders(order_date desc);
create index if not exists idx_orders_status on public.orders(status);
create index if not exists idx_orders_phone on public.orders(phone);
create index if not exists idx_orders_customer_name on public.orders(customer_name);
create index if not exists idx_order_items_order_id on public.order_items(order_id);
create index if not exists idx_product_variants_product_id on public.product_variants(product_id);
create index if not exists idx_inventory_variant_id on public.inventory(product_variant_id);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create or replace function public.generate_order_code()
returns trigger
language plpgsql
as $$
declare
  next_number integer;
begin
  if new.order_code is null or new.order_code = '' then
    select coalesce(max((regexp_replace(order_code, '[^0-9]', '', 'g'))::integer), 0) + 1
    into next_number
    from public.orders
    where order_code ~ '[0-9]+';

    new.order_code := 'DH' || lpad(next_number::text, 6, '0');
  end if;
  return new;
end;
$$;

create or replace function public.is_stock_counting_status(status_value text)
returns boolean
language sql
immutable
as $$
  select status_value in ('Chờ xác nhận', 'Đang giao', 'Hoàn thành');
$$;

create or replace function public.adjust_inventory(variant_id uuid, qty integer)
returns void
language plpgsql
as $$
begin
  if variant_id is null or qty = 0 then
    return;
  end if;

  update public.inventory
  set quantity_available = quantity_available + qty,
      updated_at = now()
  where product_variant_id = variant_id;

  update public.product_variants
  set stock = stock + qty,
      updated_at = now()
  where id = variant_id;
end;
$$;

create or replace function public.handle_order_item_stock()
returns trigger
language plpgsql
as $$
declare
  current_status text;
  previous_status text;
begin
  if tg_op = 'INSERT' then
    select status into current_status from public.orders where id = new.order_id;
    if public.is_stock_counting_status(current_status) then
      perform public.adjust_inventory(new.product_variant_id, -new.quantity);
    end if;
    return new;
  elsif tg_op = 'DELETE' then
    select status into current_status from public.orders where id = old.order_id;
    if public.is_stock_counting_status(coalesce(current_status, 'Chờ xác nhận')) then
      perform public.adjust_inventory(old.product_variant_id, old.quantity);
    end if;
    return old;
  else
    select status into current_status from public.orders where id = new.order_id;
    if public.is_stock_counting_status(current_status) then
      perform public.adjust_inventory(old.product_variant_id, old.quantity);
      perform public.adjust_inventory(new.product_variant_id, -new.quantity);
    end if;
    return new;
  end if;
end;
$$;

create or replace function public.handle_order_status_stock()
returns trigger
language plpgsql
as $$
declare
  item record;
begin
  if public.is_stock_counting_status(old.status) = public.is_stock_counting_status(new.status) then
    return new;
  end if;

  for item in select product_variant_id, quantity from public.order_items where order_id = new.id loop
    if public.is_stock_counting_status(old.status) and not public.is_stock_counting_status(new.status) then
      perform public.adjust_inventory(item.product_variant_id, item.quantity);
    elsif not public.is_stock_counting_status(old.status) and public.is_stock_counting_status(new.status) then
      perform public.adjust_inventory(item.product_variant_id, -item.quantity);
    end if;
  end loop;

  return new;
end;
$$;

drop trigger if exists trg_customers_updated_at on public.customers;
create trigger trg_customers_updated_at before update on public.customers for each row execute function public.set_updated_at();
drop trigger if exists trg_products_updated_at on public.products;
create trigger trg_products_updated_at before update on public.products for each row execute function public.set_updated_at();
drop trigger if exists trg_variants_updated_at on public.product_variants;
create trigger trg_variants_updated_at before update on public.product_variants for each row execute function public.set_updated_at();
drop trigger if exists trg_inventory_updated_at on public.inventory;
create trigger trg_inventory_updated_at before update on public.inventory for each row execute function public.set_updated_at();
drop trigger if exists trg_orders_updated_at on public.orders;
create trigger trg_orders_updated_at before update on public.orders for each row execute function public.set_updated_at();
drop trigger if exists trg_order_items_updated_at on public.order_items;
create trigger trg_order_items_updated_at before update on public.order_items for each row execute function public.set_updated_at();
drop trigger if exists trg_settings_updated_at on public.settings;
create trigger trg_settings_updated_at before update on public.settings for each row execute function public.set_updated_at();

drop trigger if exists trg_generate_order_code on public.orders;
create trigger trg_generate_order_code before insert on public.orders for each row execute function public.generate_order_code();

drop trigger if exists trg_order_item_stock on public.order_items;
create trigger trg_order_item_stock after insert or update or delete on public.order_items for each row execute function public.handle_order_item_stock();

drop trigger if exists trg_order_status_stock on public.orders;
create trigger trg_order_status_stock after update of status on public.orders for each row execute function public.handle_order_status_stock();

alter table public.customers replica identity full;
alter table public.orders replica identity full;
alter table public.order_items replica identity full;
alter table public.products replica identity full;
alter table public.product_variants replica identity full;
alter table public.inventory replica identity full;
alter table public.settings replica identity full;

alter publication supabase_realtime add table public.customers;
alter publication supabase_realtime add table public.orders;
alter publication supabase_realtime add table public.order_items;
alter publication supabase_realtime add table public.products;
alter publication supabase_realtime add table public.product_variants;
alter publication supabase_realtime add table public.inventory;
alter publication supabase_realtime add table public.settings;

alter table public.customers enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.products enable row level security;
alter table public.product_variants enable row level security;
alter table public.inventory enable row level security;
alter table public.settings enable row level security;

create policy "public full access customers" on public.customers for all using (true) with check (true);
create policy "public full access orders" on public.orders for all using (true) with check (true);
create policy "public full access order_items" on public.order_items for all using (true) with check (true);
create policy "public full access products" on public.products for all using (true) with check (true);
create policy "public full access product_variants" on public.product_variants for all using (true) with check (true);
create policy "public full access inventory" on public.inventory for all using (true) with check (true);
create policy "public full access settings" on public.settings for all using (true) with check (true);

insert into public.settings (shop_name)
select 'Shop quần áo nữ'
where not exists (select 1 from public.settings);

insert into storage.buckets (id, name, public)
select 'product-images', 'product-images', true
where not exists (select 1 from storage.buckets where id = 'product-images');

create policy "public upload product images"
on storage.objects
for all
using (bucket_id = 'product-images')
with check (bucket_id = 'product-images');
