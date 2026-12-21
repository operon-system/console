-- Align quiz_packs.id CHECK constraint with PACK_ID_RE in @operon/quiz-core:
-- accepts lowercase alias slug (2-64 chars), UUID v1-v5, or 21-char URL-safe nanoid.
alter table public.quiz_packs
  drop constraint if exists quiz_packs_id_check;

alter table public.quiz_packs
  add constraint quiz_packs_id_check
  check (
    id ~ '^([a-z0-9][a-z0-9-]{1,63}|[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}|[A-Za-z0-9_-]{21})$'
  );
