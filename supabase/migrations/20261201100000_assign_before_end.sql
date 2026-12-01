-- A job whose window is over and that nobody checked in to did not take place: check_in already refuses it
-- (too_late) and the customer reads "Tidak terlaksana" (src/components/customer/order-stage.ts). The agency
-- could still put a cleaner on it weeks later, and the customer was emailed a cleaner who can never come
-- (the user's finding, 2026-12-01). assign_cleaner now refuses it with job_ended, at the same moment
-- (ends_at <= now()). The body is as in 20261115120000_assign_cleaner_changed.sql plus that check.

create or replace function public.assign_cleaner(p_order uuid, p_cleaner uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agency uuid;
  v_job record;
begin
  if not public.current_role_is('agency') then
    raise exception 'not_agency' using errcode = '42501';
  end if;

  select a.id into v_agency from public.agencies as a where a.user_id = (select auth.uid());

  select o.checked_in_at, o.completed_at, o.cleaner_id, o.ends_at into v_job
  from public.orders as o
  where o.id = p_order and o.agency_id = v_agency and o.status = 'paid'
  for update;
  if not found then
    raise exception 'job_not_found';
  end if;

  if not exists (select 1 from public.cleaners where user_id = p_cleaner and agency_id = v_agency) then
    raise exception 'cleaner_not_found';
  end if;
  if v_job.checked_in_at is not null or v_job.completed_at is not null then
    raise exception 'job_started';
  end if;
  if v_job.ends_at <= now() then
    raise exception 'job_ended';
  end if;

  if v_job.cleaner_id is not distinct from p_cleaner then
    return false;
  end if;

  update public.orders set cleaner_id = p_cleaner, assigned_at = now() where id = p_order;
  return true;
end;
$$;

revoke all on function public.assign_cleaner(uuid, uuid) from public, anon;
grant execute on function public.assign_cleaner(uuid, uuid) to authenticated;
