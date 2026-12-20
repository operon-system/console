-- Supabase schema for quiz-packs
-- Exposes published packs via PostgREST (/rest/v1/quiz_packs) for frontend integration.

create table if not exists public.quiz_packs (
  id text primary key check (id ~ '^[a-z0-9][a-z0-9-]{1,63}$'),
  title text not null check (char_length(trim(title)) > 0),
  description text not null default '',
  category text not null default 'general',
  difficulty text not null default 'medium' check (difficulty in ('easy', 'medium', 'hard')),
  language text not null default 'en',
  version integer not null default 1 check (version >= 1),
  question_count integer not null default 0 check (question_count >= 0),
  published boolean not null default false,
  questions jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_quiz_packs_published_updated
  on public.quiz_packs (published, updated_at desc);

alter table public.quiz_packs enable row level security;

drop policy if exists "Public can read published quiz packs" on public.quiz_packs;
create policy "Public can read published quiz packs"
  on public.quiz_packs
  for select
  to anon, authenticated
  using (published = true);
