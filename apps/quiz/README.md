# @operon/quiz

Quiz micro-app (`quiz:*` Pinia stores, `src/manifest.ts` routes, `useKernel()` host kernel), also deployed standalone at [quiz.tuquet.com](https://quiz.tuquet.com).

```sh
pnpm dev:quiz      # Standalone mock-host sandbox (port 5331)
pnpm dev:workbench # Embedded at /quiz
```

## Quiz Packs & Supabase

- `packs/*.json` — Public quiz packs synced to Supabase `public.quiz_packs` (auto-bumped `version + 1` on change).
- `packs/quiz-pack.schema.json` — JSON Schema used by editors and CI validation.
- `supabase/migrations/0001_quiz_packs.sql` — Table schema, index, and public read RLS policy.

```sh
# Validate all packs locally (from console/)
pnpm quiz:validate

# Preview which packs will be created or bumped (needs SUPABASE_URL & SUPABASE_SECRET_KEY)
pnpm quiz:publish:dry

# Verify live public Supabase catalog (needs VITE_QUIZ_HUB_URL & VITE_QUIZ_HUB_KEY)
pnpm quiz:verify-remote
```

## How to Edit & Auto-Publish a Pack to Cloud

GitHub Actions (`.github/workflows/deploy-quiz-packs.yml` in `operon-system/console`) automatically validates and uploads changed packs to Supabase whenever you push to `main` under `apps/quiz/packs/**`.

1. Edit or add `console/apps/quiz/packs/<slug>.json` (`id` must match the filename without `.json`).
2. Validate locally before committing:
   ```sh
   pnpm --dir console quiz:validate
   ```
3. Commit and push inside the `console/` repo (`main` branch) to trigger cloud upload:
   ```sh
   git -C console add apps/quiz/packs
   git -C console commit -m "feat(quiz-packs): update <slug> questions"
   git -C console push origin main
   ```
   > Use Conventional Commits (`feat(quiz-packs): ...` or `fix(quiz-packs): ...`). Once pushed, CI automatically increments `version + 1` in Supabase and verifies [quiz.tuquet.com/hub](https://quiz.tuquet.com/hub).
4. Optional — update the `console` submodule pointer in `operon`:
   ```sh
   git add console
   git commit -m "chore(console): bump quiz packs submodule"
   git push origin main
   ```
