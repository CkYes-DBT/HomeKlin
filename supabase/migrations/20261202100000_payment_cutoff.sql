-- A payment can no longer be started once ordering for the window has closed (the user's decision,
-- 2026-12-01): until now a customer could pay for a window that was over. An order nobody paid for by then
-- is cancelled and its place given back, instead of waiting for the 2 hours. Otherwise as before.

create or replace function public.begin_payment_attempt(p_order uuid)
returns table (attempt integer, previous_attempt integer, previous_charge boolean)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order record;
begin
  select o.payment_attempt, o.payment_details, o.payment_url, o.starts_at into v_order
  from public.orders as o
  where o.id = p_order and o.customer_id = (select auth.uid()) and o.status = 'pending_payment'
  for update;

  if not found then
    raise exception 'order_not_payable';
  end if;
  if v_order.starts_at <= now() + public.order_cutoff() then
    raise exception 'order_closed';
  end if;
  if v_order.payment_attempt >= 10 then
    raise exception 'attempts_exhausted';
  end if;

  update public.orders
  set payment_attempt = v_order.payment_attempt + 1, payment_details = null, payment_started_at = now()
  where id = p_order;

  return query select v_order.payment_attempt + 1, v_order.payment_attempt,
    (v_order.payment_details is not null or v_order.payment_url is not null);
end;
$$;

create or replace function public.release_unpaid_orders(p_older_than interval default interval '2 hours')
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order record;
  v_released integer := 0;
begin
  for v_order in
    select o.id, o.slot_id from public.orders as o
    where o.status = 'pending_payment'
      and (o.created_at < now() - p_older_than or o.starts_at <= now() + public.order_cutoff())
    for update skip locked
  loop
    update public.orders set status = 'cancelled', payment_result_at = now() where id = v_order.id;
    update public.availability_slots set booked = booked - 1 where id = v_order.slot_id and booked > 0;
    v_released := v_released + 1;
  end loop;
  return v_released;
end;
$$;
