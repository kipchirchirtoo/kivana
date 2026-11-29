-- Transactional business functions. Called by the API with the service role only.

-- Atomic stock change with movement log. Never lets stock go below zero.
create or replace function apply_stock_movement(
  p_variant uuid, p_delta int, p_reason text, p_note text default null, p_order uuid default null, p_actor uuid default null
) returns int language plpgsql security definer set search_path = public as $$
declare v_qty int;
begin
  insert into inventory(variant_id, quantity) values (p_variant, 0) on conflict do nothing;
  select quantity into v_qty from inventory where variant_id = p_variant for update;
  if v_qty + p_delta < 0 then
    if p_reason = 'sale' then p_delta := -v_qty;            -- oversold: clamp, order note records it
    else raise exception 'Insufficient stock (have %, change %)', v_qty, p_delta using errcode = 'P0001'; end if;
  end if;
  update inventory set quantity = quantity + p_delta where variant_id = p_variant returning quantity into v_qty;
  insert into inventory_movements(variant_id, delta, quantity_after, reason, note, order_id, actor_id)
  values (p_variant, p_delta, v_qty, p_reason, p_note, p_order, p_actor);
  return v_qty;
end $$;

-- Create an order atomically. The API has already priced everything from the database; this
-- re-verifies stock under lock and writes order + items + payment in one transaction.
create or replace function create_order(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_order orders; v_item jsonb; v_pay payments; v_stock int; v_existing orders;
  v_method payment_method := (p->>'payment_method')::payment_method;
  v_disc discounts;
begin
  -- idempotency: same key returns same order
  select * into v_existing from orders where idempotency_key = p->>'idempotency_key';
  if found then
    select * into v_pay from payments where order_id = v_existing.id order by created_at desc limit 1;
    return jsonb_build_object('order', to_jsonb(v_existing), 'payment', to_jsonb(v_pay), 'replayed', true);
  end if;

  -- lock + verify stock
  for v_item in select * from jsonb_array_elements(p->'items') loop
    select quantity into v_stock from inventory where variant_id = (v_item->>'variant_id')::uuid for update;
    if coalesce(v_stock, 0) < (v_item->>'quantity')::int then
      raise exception 'OUT_OF_STOCK:%', v_item->>'variant_id' using errcode = 'P0002';
    end if;
  end loop;

  if p->>'discount_code' is not null then
    select * into v_disc from discounts where code = p->>'discount_code' for update;
    if not found or (v_disc.usage_limit is not null and v_disc.times_used >= v_disc.usage_limit) then
      raise exception 'DISCOUNT_UNAVAILABLE' using errcode = 'P0003';
    end if;
  end if;

  insert into orders(user_id, idempotency_key, status, payment_method, payment_status, shipping_method,
    subtotal, discount_total, shipping_total, tax_total, grand_total, discount_code,
    customer_name, customer_email, customer_phone, shipping_address)
  values (nullif(p->>'user_id','')::uuid, p->>'idempotency_key',
    case when v_method = 'cod' then 'pending' else 'awaiting_payment' end::order_status,
    v_method, 'pending', (p->>'shipping_method')::shipping_method,
    (p->>'subtotal')::numeric, (p->>'discount_total')::numeric, (p->>'shipping_total')::numeric,
    (p->>'tax_total')::numeric, (p->>'grand_total')::numeric, p->>'discount_code',
    p->>'customer_name', p->>'customer_email', p->>'customer_phone', p->'shipping_address')
  returning * into v_order;

  for v_item in select * from jsonb_array_elements(p->'items') loop
    insert into order_items(order_id, variant_id, product_id, product_name, variant_name, sku, image_url, unit_price, quantity, line_total)
    values (v_order.id, (v_item->>'variant_id')::uuid, (v_item->>'product_id')::uuid, v_item->>'product_name',
      v_item->>'variant_name', v_item->>'sku', v_item->>'image_url', (v_item->>'unit_price')::numeric,
      (v_item->>'quantity')::int, (v_item->>'unit_price')::numeric * (v_item->>'quantity')::int);
  end loop;

  if v_disc.id is not null then
    update discounts set times_used = times_used + 1 where id = v_disc.id;
    insert into discount_redemptions(discount_id, order_id, amount) values (v_disc.id, v_order.id, v_order.discount_total);
  end if;

  insert into payments(order_id, method, provider, status, amount, phone)
  values (v_order.id, v_method,
    case v_method when 'mpesa' then 'daraja' when 'card' then coalesce(p->>'card_provider','flutterwave') else 'cod' end,
    'pending', v_order.grand_total, p->>'mpesa_phone')
  returning * into v_pay;

  -- COD reserves stock immediately (no later payment event); online methods deduct on confirmed payment
  if v_method = 'cod' then perform deduct_order_stock(v_order.id); end if;

  return jsonb_build_object('order', to_jsonb(v_order), 'payment', to_jsonb(v_pay), 'replayed', false);
end $$;

create or replace function deduct_order_stock(p_order uuid) returns void language plpgsql security definer set search_path = public as $$
declare r record; v_done boolean;
begin
  select stock_deducted into v_done from orders where id = p_order for update;
  if v_done then return; end if;
  for r in select variant_id, product_id, quantity from order_items where order_id = p_order and variant_id is not null loop
    perform apply_stock_movement(r.variant_id, -r.quantity, 'sale', null, p_order, null);
    update products set sales_count = sales_count + r.quantity where id = r.product_id;
  end loop;
  update orders set stock_deducted = true where id = p_order;
end $$;

create or replace function restore_order_stock(p_order uuid, p_reason text default 'order_cancelled') returns void
language plpgsql security definer set search_path = public as $$
declare r record; v_done boolean;
begin
  select stock_deducted into v_done from orders where id = p_order for update;
  if not v_done then return; end if;
  for r in select variant_id, product_id, quantity from order_items where order_id = p_order and variant_id is not null loop
    perform apply_stock_movement(r.variant_id, r.quantity, p_reason, null, p_order, null);
    update products set sales_count = greatest(sales_count - r.quantity, 0) where id = r.product_id;
  end loop;
  update orders set stock_deducted = false where id = p_order;
end $$;

-- Confirm payment (idempotent). Only call after verifying the provider's result server-side.
create or replace function confirm_payment(p_payment uuid, p_receipt text default null, p_paid_amount numeric default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_pay payments; v_order orders;
begin
  select * into v_pay from payments where id = p_payment for update;
  if not found then raise exception 'payment not found'; end if;
  if v_pay.status = 'succeeded' then return jsonb_build_object('already', true); end if;
  if p_paid_amount is not null and p_paid_amount < v_pay.amount then
    update payments set status = 'failed', failure_reason = 'Amount mismatch: paid ' || p_paid_amount where id = p_payment;
    insert into order_notes(order_id, body) values (v_pay.order_id, 'Payment amount mismatch. Paid ' || p_paid_amount || ' expected ' || v_pay.amount || '. Needs manual review.');
    return jsonb_build_object('mismatch', true);
  end if;
  update payments set status = 'succeeded', receipt_number = coalesce(p_receipt, receipt_number) where id = p_payment;
  select * into v_order from orders where id = v_pay.order_id for update;
  if v_order.status in ('pending','awaiting_payment') then
    update orders set status = 'paid', payment_status = 'succeeded', paid_at = now() where id = v_order.id;
  else
    update orders set payment_status = 'succeeded', paid_at = coalesce(paid_at, now()) where id = v_order.id;
  end if;
  perform deduct_order_stock(v_order.id);
  return jsonb_build_object('order_id', v_order.id, 'confirmed', true);
end $$;

-- Cancel an order and restore stock if it had been deducted.
create or replace function cancel_order(p_order uuid, p_actor uuid default null) returns void
language plpgsql security definer set search_path = public as $$
declare v_o orders;
begin
  select * into v_o from orders where id = p_order for update;
  if v_o.status in ('cancelled','refunded','delivered') then raise exception 'Order cannot be cancelled from %', v_o.status; end if;
  perform restore_order_stock(p_order, 'order_cancelled');
  update orders set status = 'cancelled', cancelled_at = now() where id = p_order;
  update payments set status = case when status = 'succeeded' then status else 'cancelled' end where order_id = p_order;
  if v_o.discount_code is not null then
    update discounts set times_used = greatest(times_used - 1, 0) where code = v_o.discount_code;
  end if;
end $$;

revoke execute on function apply_stock_movement, create_order, deduct_order_stock, restore_order_stock, confirm_payment, cancel_order from public, anon, authenticated;
grant execute on function apply_stock_movement, create_order, deduct_order_stock, restore_order_stock, confirm_payment, cancel_order to service_role;
