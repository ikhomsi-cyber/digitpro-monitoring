-- Existing rows remain full days. The calendar replacement is atomic and keeps RLS.
alter table public.billable_work_days
  add column if not exists day_fraction numeric not null default 1 check (day_fraction in (0.5, 1));

create or replace function public.replace_workday_selection(p_days jsonb, p_tjm_ht numeric)
returns void language plpgsql security invoker set search_path = '' as $$
declare
  owner_id uuid := auth.uid();
begin
  if owner_id is null or p_days is null or jsonb_typeof(p_days) <> 'array'
     or p_tjm_ht is null or p_tjm_ht <= 0 or p_tjm_ht > 1000000
  then raise exception 'Invalid activity selection'; end if;
  -- Lock this owner's settings row; preserve the other settings and existing IDs for unchanged days.
  insert into public.user_billable_settings(user_id,tjm_ht) values (owner_id,p_tjm_ht)
    on conflict (user_id) do update set tjm_ht = excluded.tjm_ht;
  delete from public.billable_work_days as w where w.user_id=owner_id
    and not exists (select 1 from jsonb_to_recordset(p_days) as d(work_date date,day_fraction numeric)
      where d.work_date=w.work_date and d.day_fraction=w.day_fraction);
  insert into public.billable_work_days(user_id,work_date,day_fraction)
    select owner_id,d.work_date,d.day_fraction from jsonb_to_recordset(p_days) as d(work_date date,day_fraction numeric)
    where not exists (select 1 from public.billable_work_days as w where w.user_id=owner_id and w.work_date=d.work_date);
end;
$$;
revoke all on function public.replace_workday_selection(jsonb,numeric) from public, anon;
grant execute on function public.replace_workday_selection(jsonb,numeric) to authenticated;
