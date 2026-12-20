-- Add tags array column and GIN index for Quiz Hub search and tag filtering.

alter table public.quiz_packs
  add column if not exists tags text[] not null default '{}';

create index if not exists idx_quiz_packs_tags
  on public.quiz_packs using gin (tags);
