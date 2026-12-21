-- Canonical baseline schema for public.quiz_packs (consolidated from 0001..0006).
-- Idempotent for both fresh databases and existing production deployments.

create table if not exists public.quiz_packs (
  id text primary key,
  slug text not null default '',
  title text not null check (char_length(trim(title)) > 0),
  description text not null default '',
  category text not null default 'general',
  difficulty text not null default 'medium' check (difficulty in ('easy', 'medium', 'hard')),
  language text not null default 'en',
  logo text not null default '',
  tags text[] not null default '{}',
  version integer not null default 1 check (version >= 1),
  question_count integer not null default 0 check (question_count >= 0),
  published boolean not null default false,
  questions jsonb not null default '[]'::jsonb,
  lessons jsonb not null default '[]'::jsonb,
  terms jsonb not null default '[]'::jsonb,
  comparisons jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Ensure columns exist when upgrading older deployments.
alter table public.quiz_packs
  add column if not exists slug text not null default '',
  add column if not exists logo text not null default '',
  add column if not exists tags text[] not null default '{}',
  add column if not exists lessons jsonb not null default '[]'::jsonb,
  add column if not exists terms jsonb not null default '[]'::jsonb,
  add column if not exists comparisons jsonb not null default '[]'::jsonb;

-- Generated boolean flag so catalog queries avoid fetching full learning JSONB.
alter table public.quiz_packs
  add column if not exists has_learning boolean generated always as (
    (case when jsonb_typeof(lessons) = 'array' then jsonb_array_length(lessons) else 0 end) > 0
    or (case when jsonb_typeof(terms) = 'array' then jsonb_array_length(terms) else 0 end) > 0
    or (case when jsonb_typeof(comparisons) = 'array' then jsonb_array_length(comparisons) else 0 end) > 0
  ) stored;

-- Align id CHECK with PACK_ID_RE in @operon/quiz-core (slug, UUID v1-v5, 21-char nanoid).
alter table public.quiz_packs
  drop constraint if exists quiz_packs_id_check;

alter table public.quiz_packs
  add constraint quiz_packs_id_check
  check (
    id ~ '^([a-z0-9][a-z0-9-]{1,63}|[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}|[A-Za-z0-9_-]{21})$'
  );

create index if not exists idx_quiz_packs_published_updated
  on public.quiz_packs (published, updated_at desc);

create index if not exists idx_quiz_packs_tags
  on public.quiz_packs using gin (tags);

create unique index if not exists quiz_packs_slug_unique
  on public.quiz_packs (lower(slug))
  where slug <> '';

alter table public.quiz_packs enable row level security;

drop policy if exists "Public can read published quiz packs" on public.quiz_packs;
create policy "Public can read published quiz packs"
  on public.quiz_packs
  for select
  to anon, authenticated
  using (published = true);
