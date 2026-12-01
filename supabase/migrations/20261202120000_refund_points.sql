-- Refund points (the user's decision, 2026-12-01). A paid order that did not take place, because nobody was
-- assigned by the cutoff or nobody checked in by the window's end, gives the customer its price as points
-- (1 point = Rp 1) for a later order. The order's payment status stays "paid" (markdown/SPEC.md).
-- Nothing is written when an order fails: the points follow from the orders themselves, so they can be
-- neither lost nor given twice. Both reasons are final (assign_cleaner and check_in refuse from then on).
-- Points used are kept on the order that used them (orders.points_used) and count while it waits for payment
-- or is paid, so a cancelled order gives them back. Only windows from 1 December 2026, 16.00 WIB on count.

alter table public.orders add column points_used integer not null default 0;
alter table public.orders add constraint orders_points_used_check check (points_used between 0 and price_idr);

create function public.points_history(p_customer uuid)
returns table (order_id uuid, order_code text, kind text, points integer, happened_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select o.id, o.code, 'earned', o.price_idr,
    case when o.cleaner_id is null then o.starts_at - public.order_cutoff() else o.ends_at end
  from public.orders as o
  where o.customer_id = p_customer and o.status = 'paid'
    and o.checked_in_at is null and o.completed_at is null
    and (o.ends_at <= now() or (o.cleaner_id is null and o.starts_at <= now() + public.order_cutoff()))
    and o.starts_at >= timestamptz '2026-12-01 16:00:00+07'
  union all
  select o.id, o.code, 'used', o.points_used, coalesce(o.payment_result_at, o.created_at)
  from public.orders as o
  where o.customer_id = p_customer and o.points_used > 0
    and (o.status = 'paid' or (o.status = 'pending_payment' and o.starts_at > now() + public.order_cutoff()));
$$;

create function public.points_balance(p_customer uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select greatest(0, coalesce(sum(case when h.kind = 'earned' then h.points else -h.points end), 0))::integer
  from public.points_history(p_customer) as h;
$$;

revoke all on function public.points_history(uuid) from public, anon, authenticated;
revoke all on function public.points_balance(uuid) from public, anon, authenticated;

-- The signed-in customer's own points, newest first.
create function public.my_points()
returns table (order_id uuid, order_code text, kind text, points integer, happened_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select h.order_id, h.order_code, h.kind, h.points, h.happened_at
  from public.points_history((select auth.uid())) as h
  order by h.happened_at desc;
$$;

revoke all on function public.my_points() from public, anon;
grant execute on function public.my_points() to authenticated;

-- Uses the customer's points on their own waiting order, once, before a method is charged. Enough points pay
-- it at once; otherwise the rest is paid at Midtrans, and is kept at Rp 10.000 or more (a bank's least amount).
create function public.use_points(p_order uuid)
returns table (status public.order_status, points_used integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_customer uuid := (select auth.uid());
  v_order record;
  v_balance integer;
  v_use integer;
begin
  -- Locked, so the same points cannot be used on two orders at the same moment.
  perform 1 from public.profiles where id = v_customer for no key update;

  select o.price_idr, o.points_used, o.payment_details, o.starts_at into v_order
  from public.orders as o
  where o.id = p_order and o.customer_id = v_customer and o.status = 'pending_payment'
  for update;
  if not found then
    raise exception 'order_not_payable';
  end if;
  if v_order.starts_at <= now() + public.order_cutoff() then
    raise exception 'order_closed';
  end if;
  if v_order.payment_details is not null or v_order.points_used > 0 then
    raise exception 'points_refused';
  end if;

  v_balance := public.points_balance(v_customer);
  v_use := case when v_balance >= v_order.price_idr then v_order.price_idr else least(v_balance, v_order.price_idr - 10000) end;
  if v_use <= 0 then
    raise exception 'no_points';
  end if;

  if v_use = v_order.price_idr then
    update public.orders as o
    set points_used = v_use, status = 'paid', payment_result_at = now(), payment_type = 'points'
    where o.id = p_order;
    return query select 'paid'::public.order_status, v_use;
  else
    update public.orders as o set points_used = v_use where o.id = p_order;
    return query select 'pending_payment'::public.order_status, v_use;
  end if;
end;
$$;

revoke all on function public.use_points(uuid) from public, anon;
grant execute on function public.use_points(uuid) to authenticated;

-- What is left to pay is charged: the price less the points used. Otherwise as before.
create or replace function public.order_for_payment(p_order uuid)
returns table (order_id uuid, service_id text, service_name_id text, service_name_en text, starts_at timestamptz, ends_at timestamptz, price_idr integer, contact_phone text, status public.order_status, payment_url text)
language sql
stable
security definer
set search_path = ''
as $$
  select o.id, o.service_id, s.name_id, s.name_en, o.starts_at, o.ends_at, o.price_idr - o.points_used, o.contact_phone, o.status, o.payment_url
  from public.orders as o
  join public.services as s on s.id = o.service_id
  where o.id = p_order and o.customer_id = (select auth.uid());
$$;

-- The amount must be what is left to pay, or the whole price (a method charged before the points were used:
-- the points are then given back). Money that comes after a cancellation takes the place again only when the
-- points and a cleaner are still there. Otherwise as in 20261116090000_payment_on_our_page.sql.
create or replace function public.apply_payment_result(
  p_order uuid,
  p_status public.order_status,
  p_amount integer,
  p_payment_type text default null,
  p_attempt integer default 0
)
returns public.order_status
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order record;
  v_points integer;
  v_type text := case when p_payment_type ~ '^[a-z][a-z0-9_]{0,31}$' then p_payment_type end;
begin
  if p_status is null or p_status not in ('paid', 'failed', 'cancelled') then
    raise exception 'status_invalid';
  end if;

  -- The order use_points locks in: the customer first, then the order.
  perform 1 from public.profiles where id = (select o.customer_id from public.orders as o where o.id = p_order) for no key update;
  select o.status, o.price_idr, o.points_used, o.slot_id, o.payment_attempt, o.customer_id, o.agency_id, o.starts_at, o.ends_at into v_order
  from public.orders as o
  where o.id = p_order
  for update;

  if not found then
    raise exception 'order_not_found';
  end if;

  if p_amount is null or p_amount not in (v_order.price_idr - v_order.points_used, v_order.price_idr) then
    raise exception 'amount_mismatch';
  end if;
  v_points := v_order.price_idr - p_amount;

  if p_status <> 'paid' and coalesce(p_attempt, 0) < v_order.payment_attempt then
    return v_order.status;
  end if;

  if v_order.status = 'pending_payment' then
    update public.orders
    set status = p_status, payment_result_at = now(),
        payment_type = case when p_status = 'paid' then v_type end,
        points_used = case when p_status = 'paid' then v_points else points_used end
    where id = p_order;

    if p_status in ('failed', 'cancelled') then
      update public.availability_slots
      set booked = booked - 1
      where id = v_order.slot_id and booked > 0;
    end if;

    return p_status;
  end if;

  if p_status = 'paid' and v_order.status in ('failed', 'cancelled') then
    if v_points > public.points_balance(v_order.customer_id) then
      return v_order.status;
    end if;
    perform 1 from public.agencies where id = v_order.agency_id for no key update;
    if not public.agency_has_cleaner(v_order.agency_id, v_order.starts_at, v_order.ends_at) then
      return v_order.status;
    end if;

    update public.availability_slots
    set booked = booked + 1
    where id = v_order.slot_id and booked < capacity;

    if found then
      update public.orders
      set status = 'paid', payment_result_at = now(), payment_type = v_type, points_used = v_points
      where id = p_order;
      return 'paid';
    end if;
  end if;

  return v_order.status;
end;
$$;
