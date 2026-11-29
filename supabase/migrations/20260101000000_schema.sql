-- KIVANA CARE core schema
create extension if not exists pgcrypto;
create extension if not exists pg_trgm;

-- ---------- enums ----------
create type order_status as enum ('pending','awaiting_payment','paid','processing','shipped','delivered','cancelled','refunded');
create type payment_status as enum ('pending','initiated','succeeded','failed','cancelled','refunded');
create type payment_method as enum ('mpesa','card','cod');
create type shipping_method as enum ('standard','express','pickup');
create type product_status as enum ('draft','published','archived');
create type discount_type as enum ('percentage','fixed','free_shipping');
create type app_role as enum ('customer','admin');

-- ---------- helpers ----------
create or replace function set_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

-- ---------- identity ----------
create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text,
  phone text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table user_roles (
  user_id uuid not null references auth.users(id) on delete cascade,
  role app_role not null default 'customer',
  primary key (user_id, role)
);
create table addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  label text, full_name text not null, phone text not null,
  country char(2) not null default 'KE',
  county text, town text not null, estate text, street text, postal_code text, instructions text,
  is_default boolean not null default false,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index addresses_user_idx on addresses(user_id);

-- ---------- catalogue ----------
create table categories (
  id uuid primary key default gen_random_uuid(),
  name text not null, slug text not null unique, description text, image_url text,
  sort_order int not null default 0, is_active boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table products (
  id uuid primary key default gen_random_uuid(),
  category_id uuid references categories(id) on delete set null,
  name text not null, slug text not null unique,
  short_description text, description text,
  benefits text[] not null default '{}', directions text,
  badges text[] not null default '{}',
  is_featured boolean not null default false,
  status product_status not null default 'draft',
  is_sample_data boolean not null default false,   -- unverified placeholder info; admin must confirm
  sales_count int not null default 0,
  seo_title text, seo_description text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index products_category_idx on products(category_id);
create index products_status_idx on products(status);
create index products_name_trgm on products using gin (name gin_trgm_ops);

create table product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references products(id) on delete cascade,
  url text not null, alt text, sort_order int not null default 0,
  created_at timestamptz not null default now()
);
create index product_images_product_idx on product_images(product_id);

create table product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references products(id) on delete cascade,
  sku text not null unique, name text not null,
  price numeric(12,2) not null check (price >= 0),
  compare_at_price numeric(12,2) check (compare_at_price is null or compare_at_price >= 0),
  is_active boolean not null default true, sort_order int not null default 0,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index product_variants_product_idx on product_variants(product_id);

create table ingredients (
  id uuid primary key default gen_random_uuid(),
  name text not null unique, description text, image_url text,
  is_confirmed boolean not null default false,
  created_at timestamptz not null default now()
);
create table product_ingredients (
  product_id uuid not null references products(id) on delete cascade,
  ingredient_id uuid not null references ingredients(id) on delete cascade,
  primary key (product_id, ingredient_id)
);

create table inventory (
  variant_id uuid primary key references product_variants(id) on delete cascade,
  quantity int not null default 0 check (quantity >= 0),
  low_stock_threshold int not null default 5,
  updated_at timestamptz not null default now()
);
create table inventory_movements (
  id uuid primary key default gen_random_uuid(),
  variant_id uuid not null references product_variants(id) on delete cascade,
  delta int not null, quantity_after int not null,
  reason text not null, note text,
  order_id uuid, actor_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index inv_mov_variant_idx on inventory_movements(variant_id, created_at desc);

-- ---------- carts & wishlists ----------
create table carts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create unique index carts_user_idx on carts(user_id) where user_id is not null;
create table cart_items (
  id uuid primary key default gen_random_uuid(),
  cart_id uuid not null references carts(id) on delete cascade,
  variant_id uuid not null references product_variants(id) on delete cascade,
  quantity int not null check (quantity between 1 and 50),
  unique (cart_id, variant_id)
);
create table wishlists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create table wishlist_items (
  wishlist_id uuid not null references wishlists(id) on delete cascade,
  product_id uuid not null references products(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (wishlist_id, product_id)
);

-- ---------- shipping & discounts ----------
create table shipping_zones (
  id uuid primary key default gen_random_uuid(),
  name text not null, country text not null default 'KE',
  counties text[] not null default '{}',
  active boolean not null default true, cod_available boolean not null default false,
  created_at timestamptz not null default now()
);
create table shipping_rates (
  id uuid primary key default gen_random_uuid(),
  zone_id uuid not null references shipping_zones(id) on delete cascade,
  method shipping_method not null, label text not null,
  fee numeric(12,2) not null check (fee >= 0),
  free_threshold numeric(12,2), estimated_days text,
  active boolean not null default true
);
create table discounts (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  type discount_type not null, value numeric(12,2) not null default 0 check (value >= 0),
  min_subtotal numeric(12,2) not null default 0,
  starts_at timestamptz, expires_at timestamptz,
  usage_limit int, times_used int not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- ---------- orders & payments ----------
create sequence order_number_seq start 1001;
create table orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique default ('KV-' || nextval('order_number_seq')),
  user_id uuid references auth.users(id) on delete set null,
  idempotency_key text not null unique,
  status order_status not null default 'pending',
  payment_method payment_method not null,
  payment_status payment_status not null default 'pending',
  shipping_method shipping_method not null,
  currency char(3) not null default 'KES',
  subtotal numeric(12,2) not null, discount_total numeric(12,2) not null default 0,
  shipping_total numeric(12,2) not null default 0, tax_total numeric(12,2) not null default 0,
  grand_total numeric(12,2) not null,
  discount_code text,
  customer_name text not null, customer_email text not null, customer_phone text not null,
  shipping_address jsonb,
  tracking_number text, carrier text, delivery_notes text,
  stock_deducted boolean not null default false,
  paid_at timestamptz, shipped_at timestamptz, delivered_at timestamptz, cancelled_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index orders_user_idx on orders(user_id);
create index orders_status_idx on orders(status, created_at desc);
create index orders_created_idx on orders(created_at desc);

create table order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  variant_id uuid references product_variants(id) on delete set null,
  product_id uuid references products(id) on delete set null,
  product_name text not null, variant_name text not null, sku text not null,
  image_url text,
  unit_price numeric(12,2) not null, quantity int not null check (quantity > 0),
  line_total numeric(12,2) not null
);
create index order_items_order_idx on order_items(order_id);

create table payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  method payment_method not null, provider text not null,
  status payment_status not null default 'pending',
  amount numeric(12,2) not null,
  provider_reference text,          -- e.g. Daraja CheckoutRequestID / card tx_ref
  receipt_number text,              -- e.g. M-PESA receipt
  phone text, failure_reason text,
  refunded_amount numeric(12,2) not null default 0,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create unique index payments_provider_ref_idx on payments(provider, provider_reference) where provider_reference is not null;
create unique index payments_receipt_idx on payments(provider, receipt_number) where receipt_number is not null;
create index payments_order_idx on payments(order_id);

create table payment_events (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid references payments(id) on delete set null,
  provider text not null, event_id text not null,   -- idempotency key from provider
  event_type text not null, payload jsonb not null,
  processed boolean not null default false,
  created_at timestamptz not null default now(),
  unique (provider, event_id)
);
create table order_notes (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  author_id uuid references auth.users(id) on delete set null,
  body text not null, is_internal boolean not null default true,
  created_at timestamptz not null default now()
);
create table discount_redemptions (
  id uuid primary key default gen_random_uuid(),
  discount_id uuid not null references discounts(id) on delete cascade,
  order_id uuid not null unique references orders(id) on delete cascade,
  amount numeric(12,2) not null default 0,
  created_at timestamptz not null default now()
);

-- ---------- content ----------
create table reviews (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references products(id) on delete cascade,
  -- references profiles (1:1 with auth.users) so PostgREST can embed the reviewer's name
  user_id uuid not null references profiles(id) on delete cascade,
  rating int not null check (rating between 1 and 5),
  title text, body text not null,
  is_verified_purchase boolean not null default false,
  is_approved boolean not null default false,
  created_at timestamptz not null default now(),
  unique (product_id, user_id)
);
create table testimonials (
  id uuid primary key default gen_random_uuid(),
  author_name text not null, body text not null, rating int check (rating between 1 and 5),
  is_verified_purchase boolean not null default false,
  is_published boolean not null default false, sort_order int not null default 0,
  created_at timestamptz not null default now()
);
create table newsletter_subscribers (
  id uuid primary key default gen_random_uuid(),
  email text not null unique, created_at timestamptz not null default now()
);
create table store_settings (
  key text primary key, value jsonb not null, updated_at timestamptz not null default now()
);
create table homepage_sections (
  key text primary key, content jsonb not null default '{}'::jsonb,
  is_active boolean not null default true, sort_order int not null default 0,
  updated_at timestamptz not null default now()
);
create table faqs (
  id uuid primary key default gen_random_uuid(),
  question text not null, answer text not null,
  sort_order int not null default 0, is_published boolean not null default true
);
create table audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references auth.users(id) on delete set null,
  action text not null, entity text not null, entity_id text,
  metadata jsonb, ip text, created_at timestamptz not null default now()
);
create index audit_logs_created_idx on audit_logs(created_at desc);

-- updated_at triggers
do $$ declare t text; begin
  foreach t in array array['profiles','addresses','categories','products','product_variants','carts','inventory','orders','payments'] loop
    execute format('create trigger %I_updated before update on %I for each row execute function set_updated_at()', t, t);
  end loop; end $$;

-- new auth user -> profile + customer role
create or replace function handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into profiles(id, email, full_name, phone)
  values (new.id, new.email, new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'phone')
  on conflict do nothing;
  insert into user_roles(user_id, role) values (new.id, 'customer') on conflict do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function handle_new_user();
