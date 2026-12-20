# @operon/quiz

Quiz micro-app (`quiz:*` Pinia stores, `src/manifest.ts` routes, `useKernel()` host kernel), also deployed standalone at [quiz.tuquet.com](https://quiz.tuquet.com).

```sh
pnpm dev:quiz      # Standalone mock-host sandbox (port 5331)
pnpm dev:workbench # Embedded at /quiz
```

## Quiz Packs & Supabase

- `packs/*.json` — Public quiz packs synced to Supabase `public.quiz_packs` (auto-bumped `version + 1` on change).
- `supabase/migrations/0001_quiz_packs.sql` — Table schema, index, and public read RLS policy.

```sh
# Validate packs locally (from console/)
node scripts/quiz-hub-mcp/server.mjs validate apps/quiz/packs/*.json

# Publish changed packs (requires SUPABASE_URL & SUPABASE_SECRET_KEY)
node scripts/quiz-hub-mcp/server.mjs publish apps/quiz/packs/*.json
```
