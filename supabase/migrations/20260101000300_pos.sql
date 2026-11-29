-- In-store point of sale (POS): cashier role, sales channel, barcodes, atomic POS sale + void.

alter type app_role add value if not exists 'cashier';
alter type payment_method add value if not exists 'cash';

alter table product_variants add column if not exists barcode text;
create unique index if not exists product_variants_barcode_key on product_variants (barcode) where barcode is not null;

alter table orders add column if not exists channel text not null default 'online' check (channel in ('online', 'pos'));
alter table orders add column if not exists served_by uuid references auth.users(id) on delete set null;
alter table orders add column if not exists cash_tendered numeric(12,2);
alter table orders add column if not exists cash_change numeric(12,2);
create index if not exists orders_channel_created_idx on orders (channel, created_at desc);

-- Confirmed payment on a POS order means the goods were handed over, so it completes immediately.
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
  if v_order.channel = 'pos' and v_order.status in ('pending', 'awaiting_payment') then
    update orders set status = 'delivered', payment_status = 'succeeded', paid_at = now(), delivered_at = now() where id = v_order.id;
  elsif v_order.status in ('pending', 'awaiting_payment') then
    update orders set status = 'paid', payment_status = 'succeeded', paid_at = now() where id = v_order.id;
  else
    update orders set payment_status = 'succeeded', paid_at = coalesce(paid_at, now()) where id = v_order.id;
  end if;
  perform deduct_order_stock(v_order.id);
  return jsonb_build_object('order_id', v_order.id, 'confirmed', true);
end $$;

-- Create an in-store sale. Prices were computed server-side by the API from the database.
-- cash / card (external terminal): staff confirms receipt, so the sale completes and stock is deducted here.
-- mpesa: stays awaiting payment; the verified Daraja result completes it via confirm_payment().
create or replace function create_pos_sale(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_order orders; v_item jsonb; v_pay payments; v_stock int; v_existing orders; v_disc discounts;
  v_method text := p->>'payment_method';
  v_total numeric := (p->>'grand_total')::numeric;
  v_tendered numeric := nullif(p->>'cash_tendered', '')::numeric;
begin
  if v_method not in ('cash', 'mpesa', 'card') then raise exception 'INVALID_METHOD' using errcode = 'P0004'; end if;

  select * into v_existing from orders where idempotency_key = p->>'idempotency_key';
  if found then
    select * into v_pay from payments where order_id = v_existing.id order by created_at desc limit 1;
    return jsonb_build_object('order', to_jsonb(v_existing), 'payment', to_jsonb(v_pay), 'replayed', true);
  end if;

  if v_method = 'cash' and (v_tendered is null or v_tendered < v_total) then
    raise exception 'CASH_SHORT' using errcode = 'P0005';
  end if;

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
    customer_name, customer_email, customer_phone, channel, served_by, cash_tendered, cash_change)
  values (null, p->>'idempotency_key', 'awaiting_payment', v_method::payment_method, 'pending', 'pickup',
    (p->>'subtotal')::numeric, (p->>'discount_total')::numeric, 0, (p->>'tax_total')::numeric, v_total, p->>'discount_code',
    coalesce(nullif(p->>'customer_name', ''), 'Walk-in customer'), coalesce(p->>'customer_email', ''), coalesce(p->>'customer_phone', ''),
    'pos', nullif(p->>'served_by', '')::uuid, case when v_method = 'cash' then v_tendered end,
    case when v_method = 'cash' then v_tendered - v_total end)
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
  values (v_order.id, v_method::payment_method,
    case v_method when 'mpesa' then 'daraja' when 'card' then 'pos_terminal' else 'pos_cash' end,
    'pending', v_total, nullif(p->>'mpesa_phone', ''))
  returning * into v_pay;

  if v_method in ('cash', 'card') then
    perform confirm_payment(v_pay.id, nullif(p->>'card_reference', ''), null);
  end if;

  select * into v_order from orders where id = v_order.id;
  select * into v_pay from payments where id = v_pay.id;
  return jsonb_build_object('order', to_jsonb(v_order), 'payment', to_jsonb(v_pay), 'replayed', false);
end $$;

-- Void a completed POS sale: restore stock and mark the order and payment refunded. Cash refund is handled at the till.
create or replace function void_pos_sale(p_order uuid, p_actor uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare v_o orders;
begin
  select * into v_o from orders where id = p_order for update;
  if not found or v_o.channel <> 'pos' then raise exception 'Not a POS sale'; end if;
  if v_o.status not in ('paid', 'delivered') then raise exception 'Sale cannot be voided from %', v_o.status; end if;
  perform restore_order_stock(p_order, 'pos_void');
  update orders set status = 'refunded', payment_status = 'refunded' where id = p_order;
  update payments set status = 'refunded', refunded_amount = amount where order_id = p_order and status = 'succeeded';
  if v_o.discount_code is not null then
    update discounts set times_used = greatest(times_used - 1, 0) where code = v_o.discount_code;
  end if;
  insert into order_notes(order_id, author_id, body) values (p_order, p_actor, 'POS sale voided: ' || coalesce(nullif(p_reason, ''), 'no reason given'));
end $$;

revoke execute on function create_pos_sale, void_pos_sale from public, anon, authenticated;
grant execute on function create_pos_sale, void_pos_sale to service_role;
