-- Which windows a customer can still book (the user's decisions, 2026-12-01).
-- 1. A window is free only while the agency has a cleaner for it: the orders it already holds in any
--    overlapping window (over all its areas) must be fewer than its cleaners. Since assign_cleaner refuses
--    overlapping jobs, a place sold beyond that could be paid for but never given to a cleaner.
-- 2. Ordering closes 1.5 hours before the window (order_cutoff), the moment a job without a cleaner fails.
-- The bodies are otherwise as in 20261114230000_agency_services.sql; the return types are unchanged, so
-- create or replace keeps the grants.

create function public.order_cutoff()
returns interval
language sql
immutable
set search_path = ''
as $$
  select interval '90 minutes';
$$;

revoke all on function public.order_cutoff() from public, anon, authenticated;

-- Whether the agency has a cleaner left for one more job between these times.
create function public.agency_has_cleaner(p_agency uuid, p_starts_at timestamptz, p_ends_at timestamptz)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (
    select count(*) from public.orders as o
    where o.agency_id = p_agency and o.status in ('pending_payment', 'paid') and o.completed_at is null
      and o.starts_at < p_ends_at and o.ends_at > p_starts_at
  ) < (select count(*) from public.cleaners as c where c.agency_id = p_agency);
$$;

revoke all on function public.agency_has_cleaner(uuid, timestamptz, timestamptz) from public, anon, authenticated;

create or replace function public.free_slots(p_area text, p_from timestamptz, p_to timestamptz, p_service text default null)
returns table (starts_at timestamptz, ends_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select slot.starts_at, slot.ends_at
  from public.availability_slots as slot
  join public.agencies as agency on agency.id = slot.agency_id
  where slot.area_id = p_area
    and agency.status = 'active'
    and (p_service is null or public.agency_offers(agency.id, p_service))
    and slot.booked < slot.capacity
    and slot.starts_at >= p_from
    and slot.starts_at > now() + public.order_cutoff()
    and slot.starts_at < least(p_to, now() + interval '60 days')
    and public.agency_has_cleaner(slot.agency_id, slot.starts_at, slot.ends_at)
  group by slot.starts_at, slot.ends_at
  order by slot.starts_at, slot.ends_at;
$$;

-- A window that cannot be booked stays listed, marked full, until it starts; the page tells "full" from
-- "no longer open" by the time (src/lib/jobs/order-cutoff.ts).
create or replace function public.slot_windows(p_area text, p_from timestamptz, p_to timestamptz, p_service text default null)
returns table (starts_at timestamptz, ends_at timestamptz, is_full boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select slot.starts_at, slot.ends_at,
    bool_and(
      slot.booked >= slot.capacity
      or slot.starts_at <= now() + public.order_cutoff()
      or not public.agency_has_cleaner(slot.agency_id, slot.starts_at, slot.ends_at)
    )
  from public.availability_slots as slot
  join public.agencies as agency on agency.id = slot.agency_id
  where slot.area_id = p_area
    and agency.status = 'active'
    and (p_service is null or public.agency_offers(agency.id, p_service))
    and slot.starts_at >= greatest(p_from, now())
    and slot.starts_at < least(p_to, now() + interval '60 days')
  group by slot.starts_at, slot.ends_at
  order by slot.starts_at, slot.ends_at;
$$;

create or replace function public.book_slot(
  p_service text,
  p_area text,
  p_starts_at timestamptz,
  p_address text,
  p_phone text,
  p_consent boolean,
  p_note text default ''
)
returns table (
  order_id uuid,
  service_id text,
  starts_at timestamptz,
  ends_at timestamptz,
  price_idr integer,
  status public.order_status
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_customer uuid := (select auth.uid());
  v_price integer;
  v_candidate record;
  v_slot public.availability_slots%rowtype;
  v_order uuid;
  v_address text := btrim(coalesce(p_address, ''));
  v_phone text := btrim(coalesce(p_phone, ''));
  v_note text := btrim(coalesce(p_note, ''));
begin
  if v_customer is null or not exists (
    select 1 from public.profiles where id = v_customer and role = 'customer'
  ) then
    raise exception 'not_customer' using errcode = '42501';
  end if;

  if p_consent is not true then
    raise exception 'consent_required';
  end if;

  if char_length(v_address) not between 10 and 300 then
    raise exception 'address_invalid';
  end if;

  if v_phone !~ '^\+628[0-9]{7,11}$' then
    raise exception 'phone_invalid';
  end if;

  -- B7: checked before any place is taken, so a refused note books nothing.
  if char_length(v_note) > 300 then
    raise exception 'note_invalid';
  end if;

  -- T34 (M2): free the places of orders nobody paid for, then allow at most 3 unpaid orders each.
  perform public.release_unpaid_orders();
  if (select count(*) from public.orders as unpaid where unpaid.customer_id = v_customer and unpaid.status = 'pending_payment') >= 3 then
    raise exception 'too_many_unpaid';
  end if;

  select service.price_idr into v_price
  from public.services as service
  where service.id = p_service and service.is_active;
  if v_price is null then
    raise exception 'service_unavailable';
  end if;

  -- The emptiest window first, as before. The agency's row is locked before its cleaners are counted, so
  -- two customers booking different windows of one agency are counted one after the other.
  for v_candidate in
    select candidate.id, candidate.agency_id, candidate.ends_at
    from public.availability_slots as candidate
    join public.agencies as agency on agency.id = candidate.agency_id
    where candidate.area_id = p_area
      and candidate.starts_at = p_starts_at
      and candidate.starts_at > now() + public.order_cutoff()
      and candidate.booked < candidate.capacity
      and agency.status = 'active'
      and public.agency_offers(candidate.agency_id, p_service)
    order by candidate.booked::numeric / candidate.capacity, random()
  loop
    perform 1 from public.agencies where id = v_candidate.agency_id for no key update;
    continue when not public.agency_has_cleaner(v_candidate.agency_id, p_starts_at, v_candidate.ends_at);
    update public.availability_slots as slot
    set booked = slot.booked + 1
    where slot.id = v_candidate.id and slot.booked < slot.capacity
    returning slot.* into v_slot;
    exit when found;
  end loop;

  if v_slot.id is null then
    raise exception 'slot_unavailable';
  end if;

  insert into public.orders
    (customer_id, service_id, area_id, agency_id, slot_id, starts_at, ends_at, address, contact_phone, price_idr, stream_consent, customer_note)
  values
    (v_customer, p_service, p_area, v_slot.agency_id, v_slot.id, p_starts_at, v_slot.ends_at, v_address, v_phone, v_price, true, v_note)
  returning id into v_order;

  return query
    select o.id, o.service_id, o.starts_at, o.ends_at, o.price_idr, o.status
    from public.orders as o
    where o.id = v_order;
end;
$$;
