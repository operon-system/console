# @operon/account

Reusable Operon ID and Account Center micro-app designed to run both embedded inside `@operon/workbench` and standalone (e.g. `account.tuquet.com`).

## Architecture (SOLID)

- **Single Responsibility**: handles identity, profile editing, password security, and active workspace summary; app-specific commerce or quiz views stay in their own apps.
- **Open/Closed**: hosts register extra tabs through `createAccountManifest({ extraTabs })` or `ACCOUNT_EXTENSION_TABS_KEY`.
- **Interface Segregation & Dependency Inversion**: views consume only `useKernel().account` (`KernelAccountContext`) and shared packages; the zero-dependency Supabase Auth REST adapter in `src/adapters/supabase-account.ts` is wired strictly in standalone `src/bootstrap.ts`.

## Standalone Development

```sh
pnpm dev:account
pnpm build:account
```

Configure `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (see `.env.example`) to enable cloud authentication in standalone mode. Leave them empty to run against the mock kernel adapter.
