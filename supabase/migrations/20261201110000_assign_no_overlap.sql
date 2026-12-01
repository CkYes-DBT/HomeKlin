-- One cleaner could be put on two jobs at the same time (the user's decision, 2026-12-01). assign_cleaner
-- now refuses a cleaner who has another unfinished paid job overlapping this window (cleaner_busy); windows
-- that only touch (10.00-12.00 and 12.00-14.00) are fine. Assignments already made are left as they are.
-- The body is as in 20261201100000_assign_before_end.sql plus that check.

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

  select o.checked_in_at, o.completed_at, o.cleaner_id, o.starts_at, o.ends_at into v_job
  from public.orders as o
  where o.id = p_order and o.agency_id = v_agency and o.status = 'paid'
  for update;
  if not found then
    raise exception 'job_not_found';
  end if;

  -- Locked, so two assignments of the same cleaner at the same moment are checked one after the other.
  perform 1 from public.cleaners where user_id = p_cleaner and agency_id = v_agency for update;
  if not found then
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

  if exists (
    select 1 from public.orders as other
    where other.cleaner_id = p_cleaner and other.id <> p_order
      and other.status = 'paid' and other.completed_at is null
      and other.starts_at < v_job.ends_at and other.ends_at > v_job.starts_at
  ) then
    raise exception 'cleaner_busy';
  end if;

  update public.orders set cleaner_id = p_cleaner, assigned_at = now() where id = p_order;
  return true;
end;
$$;

revoke all on function public.assign_cleaner(uuid, uuid) from public, anon;
grant execute on function public.assign_cleaner(uuid, uuid) to authenticated;
