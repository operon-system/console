# Quiz pack IDs, slugs & SEO

<!-- cspell:ignore phep RDBMS mvcc hieu chinh tinh -->

Every pack has a canonical `id` and an optional SEO alias `slug`.

## 1. Two ID families

| Family | Format | When to use |
| --- | --- | --- |
| Alias slug (curated) | lowercase kebab-case: `^[a-z0-9][a-z0-9-]{1,63}$` | Curated packs in this folder. Human-readable, immutable, doubles as `slug`. |
| Opaque ID | lowercase UUID v4 (`xxxxxxxx-xxxx-4xxx-[89ab]xxx-xxxxxxxxxxxx`) or 21-char nanoid (`[A-Za-z0-9_-]{21}`) | Generated/imported/user-created packs where the id must not carry meaning. Pair with `slug` for SEO. |

Rules that apply to both:

- `id` is immutable. Never rename a published `id` (local installs key on `quiz_pack_<id>`).
- File name must be `<id>.json` **or** `<slug>.json` (that allows opaque-ID packs to keep a readable file name).
- `slug` is lowercase kebab-case, globally unique, and is what public URLs use: `https://quiz.tuquet.com/pack/<slug>`.
- If `id` is an alias slug, set `slug` to the same value (explicit is better than implicit).
- If `id` is opaque and the pack is public, `slug` is strongly recommended (it is the SEO/share handle). Without it the pack URL falls back to the opaque id.

## 2. Naming recipe for curated alias slugs

`<subject>-<level|grade>-<topic>[-<scope|count>][-<lang>]`

- `java-core-co-ban-vi` — subject `java`, level `core-co-ban`, `vi`
- `java-jvm-concurrency-vi` — subject `java`, topic `jvm-concurrency`, `vi`
- `java-tim-loi-co-ban-vi` — subject `java`, skill `tim-loi-co-ban`, `vi`
- `toan-lop-1-phep-cong-10` — subject `toan`, grade `lop-1`, topic `phep-cong`, scope `10`
- `toan-lop-9-on-thi-vao-10-ha-noi` — subject `toan`, grade `lop-9`, topic `on-thi-vao-10-ha-noi`

Conventions:

- ASCII lowercase only; words separated by single `-`; no underscore, no spaces, no trailing dash; max 64 chars.
- Language suffix `-<lang>` is required for new packs whenever more than one language exists for the same subject; legacy Vietnamese-only grade packs (`toan-lop-1-*`, `tap-lam-van-lop-1-*`, `toan-lop-7-*`, `toan-lop-9-*`) are grandfathered and keep their ids/slugs to avoid breaking links.
- Prefer topic words users actually search for (e.g. `java-core`, `on-thi-vao-10`, `tim-loi`) over internal codes (`v2`, `pack-01`).
- Keep scope suffixes meaningful: `-10`, `-100` for number range/total count where the pack uses them consistently.

## 3. SEO behavior

- Share URL: `https://quiz.tuquet.com/pack/<slug>` (SPA fallback rewrites unknown paths to `index.html`).
- `?pack=<id|slug>` on `/hub` remains supported for old links and resolves by `id` **or** `slug`.
- Hub meta tags (`title`, `description`, `og:url`, canonical) use the `/pack/<slug>` URL.
- `fetchHubPack(key)` accepts both `id` and `slug`.

## 4. Schema fields

- `id` — see families above.
- `slug` — optional in schema, required by convention for opaque IDs that need SEO; unique index `quiz_packs_slug_unique` (case-insensitive, non-empty only).

## 5. Taxonomy v2 & Supabase-first workflow

### Canonical English categories (allowlist)

Use only these 8 domain-level English categories (`general` is reserved for fallback/manual quizzes):

| Category | Scope | Example tags |
| --- | --- | --- |
| `backend` | Caching, API, distributed systems, containers | `redis`, `caching`, `rate-limit`, `docker` |
| `chinese` | Chinese language learning | `hsk-1`, `hsk-2`, `hsk-3`, `pinyin` |
| `database` | SQL, RDBMS, NoSQL, storage engines | `postgresql`, `sql`, `mysql`, `indexing`, `mvcc` |
| `java` | Java language & JVM internals | `java`, `jvm`, `concurrency`, `debug` |
| `math` | K-12 math | `lop-1`, `lop-7`, `lop-9`, `on-thi-vao-10` |
| `messaging` | Queues, event streaming, pub/sub | `kafka`, `rabbitmq`, `amqp`, `dlq` |
| `realtime` | WebSocket, SSE, WebRTC, networking | `websocket`, `sse`, `scaling` |
| `vietnamese` | Vietnamese language & writing | `lop-1`, `doc-hieu`, `chinh-ta` |

### Anti-bloat & non-overlap rules

- **1 pack = 1 clear scope:** check existing packs in the same category before creating a new file (e.g. `postgresql-tinh-nang-vi` covers PostgreSQL software features, while `sql-deep-dive-vi` covers cross-engine SQL tuning).
- **No static copy-paste aggregates:** avoid duplicating questions from child packs into `tong-hop` packs; `pnpm quiz:validate` warns on exact cross-pack duplicates and rejects disallowed categories.
- **Supabase-first SSOT:** `public.quiz_packs` on Supabase Cloud is the runtime source of truth; `apps/quiz/packs/*.json` is the contribution channel. Push CI only publishes JSON files changed in that push (never overwrites unrelated Cloud edits); use manual `workflow_dispatch` for intentional full reconciliation.
