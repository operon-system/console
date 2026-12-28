-- Idempotent daily rollup download tracking and ranking RPCs for public.quiz_packs.
-- Uses rolling windows (1d / 7d / 30d / 365d) evaluated in Asia/Ho_Chi_Minh (UTC+7).

alter table public.quiz_packs
  add column if not exists downloads_total integer not null default 0 check (downloads_total >= 0);

create table if not exists public.quiz_pack_download_daily (
  pack_id text not null references public.quiz_packs(id) on delete cascade,
  day date not null,
  downloads integer not null default 0 check (downloads >= 0),
  primary key (pack_id, day)
);

create index if not exists idx_quiz_pack_download_daily_day
  on public.quiz_pack_download_daily (day desc);

alter table public.quiz_pack_download_daily enable row level security;

-- No direct INSERT/UPDATE/DELETE policies for anon/authenticated.
-- All writes and rolling-window aggregates go through SECURITY DEFINER RPCs below.

create or replace function public.increment_quiz_pack_download(p_pack_id text)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_today date := (now() at time zone 'Asia/Ho_Chi_Minh')::date;
  v_total integer;
begin
  if p_pack_id is null or char_length(trim(p_pack_id)) = 0 then
    return null;
  end if;

  update public.quiz_packs
  set downloads_total = downloads_total + 1
  where id = p_pack_id
    and published = true
  returning downloads_total into v_total;

  if v_total is null then
    return null;
  end if;

  insert into public.quiz_pack_download_daily (pack_id, day, downloads)
  values (p_pack_id, v_today, 1)
  on conflict (pack_id, day)
  do update set downloads = public.quiz_pack_download_daily.downloads + 1;

  return v_total;
end;
$$;

revoke all on function public.increment_quiz_pack_download(text) from public;
grant execute on function public.increment_quiz_pack_download(text) to anon, authenticated;

create or replace function public.get_quiz_pack_download_stats()
returns table (
  pack_id text,
  day_downloads integer,
  week_downloads integer,
  month_downloads integer,
  year_downloads integer,
  total_downloads integer
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with bounds as (
    select (now() at time zone 'Asia/Ho_Chi_Minh')::date as today
  )
  select
    p.id as pack_id,
    coalesce(sum(d.downloads) filter (where d.day = b.today), 0)::integer as day_downloads,
    coalesce(sum(d.downloads) filter (where d.day >= b.today - 6), 0)::integer as week_downloads,
    coalesce(sum(d.downloads) filter (where d.day >= b.today - 29), 0)::integer as month_downloads,
    coalesce(sum(d.downloads) filter (where d.day >= b.today - 364), 0)::integer as year_downloads,
    p.downloads_total::integer as total_downloads
  from public.quiz_packs p
  cross join bounds b
  left join public.quiz_pack_download_daily d
    on d.pack_id = p.id
   and d.day >= b.today - 364
  where p.published = true
  group by p.id, p.downloads_total, b.today;
$$;

revoke all on function public.get_quiz_pack_download_stats() from public;
grant execute on function public.get_quiz_pack_download_stats() to anon, authenticated;
