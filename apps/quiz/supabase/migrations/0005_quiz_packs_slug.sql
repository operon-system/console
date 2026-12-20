-- SEO alias slug for quiz packs (supports opaque UUID/nanoid ids).
alter table public.quiz_packs
  add column if not exists slug text not null default '';

create unique index if not exists quiz_packs_slug_unique
  on public.quiz_packs (lower(slug))
  where slug <> '';
