-- Row Level Security. The API uses the service role (bypasses RLS) and enforces roles itself;
-- these policies protect any direct access with the anon / authenticated keys.

create or replace function is_admin() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from user_roles where user_id = auth.uid() and role = 'admin')
$$;

do $$ declare t text; begin
  foreach t in array array[
    'profiles','user_roles','addresses','categories','products','product_images','product_variants','ingredients',
    'product_ingredients','inventory','inventory_movements','carts','cart_items','wishlists','wishlist_items',
    'orders','order_items','payments','payment_events','shipping_zones','shipping_rates','discounts',
    'discount_redemptions','reviews','testimonials','newsletter_subscribers','store_settings','homepage_sections',
    'faqs','order_notes','audit_logs'] loop
    execute format('alter table %I enable row level security', t);
    -- admins can do everything
    execute format('create policy %I on %I for all to authenticated using (is_admin()) with check (is_admin())', t || '_admin_all', t);
  end loop; end $$;

-- profiles / roles / addresses: own rows only
create policy profiles_self_read on profiles for select to authenticated using (id = auth.uid());
create policy profiles_self_update on profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid() and is_active);
create policy roles_self_read on user_roles for select to authenticated using (user_id = auth.uid());
create policy addresses_own on addresses for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- public catalogue reads
create policy categories_public on categories for select to anon, authenticated using (is_active);
create policy products_public on products for select to anon, authenticated using (status = 'published');
create policy product_images_public on product_images for select to anon, authenticated
  using (exists (select 1 from products p where p.id = product_id and p.status = 'published'));
create policy variants_public on product_variants for select to anon, authenticated
  using (is_active and exists (select 1 from products p where p.id = product_id and p.status = 'published'));
create policy ingredients_public on ingredients for select to anon, authenticated using (true);
create policy product_ingredients_public on product_ingredients for select to anon, authenticated using (true);
create policy shipping_zones_public on shipping_zones for select to anon, authenticated using (active);
create policy shipping_rates_public on shipping_rates for select to anon, authenticated using (active);
create policy testimonials_public on testimonials for select to anon, authenticated using (is_published);
create policy faqs_public on faqs for select to anon, authenticated using (is_published);
create policy homepage_public on homepage_sections for select to anon, authenticated using (is_active);
create policy reviews_public on reviews for select to anon, authenticated using (is_approved);
create policy reviews_insert_own on reviews for insert to authenticated with check (user_id = auth.uid() and is_approved = false);
-- store_settings: only keys that are safe to publish are exposed via the API (no direct anon read)

-- carts & wishlists: own
create policy carts_own on carts for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy cart_items_own on cart_items for all to authenticated
  using (exists (select 1 from carts c where c.id = cart_id and c.user_id = auth.uid()))
  with check (exists (select 1 from carts c where c.id = cart_id and c.user_id = auth.uid()));
create policy wishlists_own on wishlists for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy wishlist_items_own on wishlist_items for all to authenticated
  using (exists (select 1 from wishlists w where w.id = wishlist_id and w.user_id = auth.uid()))
  with check (exists (select 1 from wishlists w where w.id = wishlist_id and w.user_id = auth.uid()));

-- orders: customers read their own, never write directly (writes go through API / SQL functions)
create policy orders_own_read on orders for select to authenticated using (user_id = auth.uid());
create policy order_items_own_read on order_items for select to authenticated
  using (exists (select 1 from orders o where o.id = order_id and o.user_id = auth.uid()));
create policy payments_own_read on payments for select to authenticated
  using (exists (select 1 from orders o where o.id = order_id and o.user_id = auth.uid()));
-- payment_events, discounts, inventory*, audit_logs, order_notes, newsletter: admin only (policy above)

-- storage: product images bucket (public read, admin write)
insert into storage.buckets (id, name, public) values ('product-images', 'product-images', true) on conflict do nothing;
create policy "product images public read" on storage.objects for select using (bucket_id = 'product-images');
create policy "product images admin write" on storage.objects for insert to authenticated with check (bucket_id = 'product-images' and is_admin());
create policy "product images admin update" on storage.objects for update to authenticated using (bucket_id = 'product-images' and is_admin());
create policy "product images admin delete" on storage.objects for delete to authenticated using (bucket_id = 'product-images' and is_admin());
