-- Add optional logo column (local /logos/*.svg path or safe data:image/* URI) to quiz_packs.

alter table public.quiz_packs
  add column if not exists logo text not null default '';
