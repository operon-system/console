-- Learning content for quiz packs: step-by-step lessons, term cards and comparisons.
alter table public.quiz_packs
  add column if not exists lessons jsonb not null default '[]'::jsonb,
  add column if not exists terms jsonb not null default '[]'::jsonb,
  add column if not exists comparisons jsonb not null default '[]'::jsonb;
