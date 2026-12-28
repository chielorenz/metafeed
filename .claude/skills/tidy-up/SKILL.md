---
name: tidy-up
description: Periodic cleanup and hardening of Metafeed, the single-user SvelteKit RSS reader with LLM summaries, recap, in-browser TTS, MCP/OAuth and SQLite. Covers dead code, duplication, security of the login/OAuth/MCP/feed boundaries, background jobs, the en/it translations, and keeping README, SPECS, .env.example and the deploy files in sync. Use when asked to tidy up, clean up, harden, or check the state of this codebase.
---

# Tidy up Metafeed

A maintenance pass that leaves behavior unchanged. Work from the repository root. Paths, commands and invariants below were true when this skill was written: re-verify each before relying on it, and if one has drifted, say so in the report (and update this file only if the user agrees).

## What must stay true

- One user, no accounts: login with `LOGIN_TOKEN`, an HMAC-signed `session` cookie (`src/lib/server/auth.ts`).
- Public paths are only those in `PUBLIC_PATHS` and `/.well-known/*` (`src/lib/server/security.ts`); everything else needs the session, and `/api/*` answers 401 instead of redirecting (`src/hooks.server.ts`).
- SvelteKit's CSRF check is off on purpose (`vite.config.ts`); `isCrossSiteForm` replaces it, exempting only `CROSS_SITE_PATHS` (MCP and OAuth, authorized by bearer tokens/PKCE).
- OAuth (`src/lib/server/oauth.ts`): S256 PKCE only, exact `redirect_uri` match, https (or http on localhost) redirect URIs, only token hashes stored, refresh tokens rotated.
- MCP tools (`src/lib/server/mcp.ts`) are the external interface for assistants: their names, inputs and outputs are a public contract. Do not rename or remove them.
- The LLM runs through the `claude`/`codex` CLIs (`src/lib/server/llm-cli.ts`) with no tools, except Claude's `WebFetch` when `web` is set; Codex runs in a read-only sandbox with web search disabled. Article text is untrusted input to the prompts.
- Database: `node:sqlite`, migrations are `src/lib/server/migrations/NNN_*.sql`, applied in name order and counted in `PRAGMA user_version` (`src/lib/server/db.ts`). Never edit or renumber an existing migration; changes go in a new file.
- Languages: `APP_LANGUAGE` (`en` or `it`) is fixed per installation; every UI and server message comes from `src/lib/i18n/`.
- Documented behavior lives in `SPECS.md` (requirements R-*). If code and SPECS disagree, report it; don't silently change either to match.

## Ground rules

- Behavior, UI and public interfaces stay as they are. Fix only small, obvious bugs; report bigger ones with evidence.
- No new dependencies, no upgrades beyond minimal compatible fixes, no repository-wide reformatting (Prettier is not installed: never run it), no speculative refactors.
- The working tree may hold the user's uncommitted work. Run `git status --short` and `git diff --stat` first; don't revert or rewrite changes you didn't make, and ask before touching a file the user is changing.
- Never commit or push unless asked.
- Before deleting anything, search for all its uses, including indirect ones (see Dead code). Ask before removing docs, screenshots, static assets or anything that looks deliberate.
- Never open, print or search `.env` or `data/`. Read variable names and defaults from `src/env.ts` and `.env.example` only.
- Never run against the real database (`data/metafeed.db`), the user's `.env`, the production server, or the user's LLM logins. The user's own dev server may be running: leave it alone.
- Stop every process you start, by its own PID, and delete only your own temporary files.

### Running things safely

- Tests: `pnpm test` uses `.env.test` (`DATABASE_PATH=:memory:`); `src/test-setup.ts` aborts if it is anything else. The LLM is mocked in the tests that need it (`vi.mock('./llm.js')`) and `fetch` is stubbed in the feed and voice tests. A new test must do the same: no real network, no real CLI.
- Running the built app (only when a UI or server change needs to be seen): the server starts background work at import (`src/hooks.server.ts`): it migrates the database, requeues every article with `summary_status = 'pending'` (which spawns `claude -p` with the user's login), fetches due feeds every minute, and downloads the voice model from Hugging Face. So:
  - use a fresh database in a temporary directory, never a copy of the real one;
  - never insert articles with `summary_status = 'pending'`, and delete the `jobs` rows before starting;
  - add no sources unless you mean to fetch them;
  - hide the LLM CLIs and inherited secrets by starting with a clean environment, e.g.
    ```sh
    pnpm build
    T=$(mktemp -d)
    env -i PATH="$(dirname "$(command -v node)"):/usr/bin:/bin" HOME="$T" \
      DATABASE_PATH="$T/metafeed.db" LOGIN_TOKEN=tidy-up-test SESSION_SECRET="$(openssl rand -hex 32)" \
      PORT=5180 ORIGIN=http://localhost:5180 APP_LANGUAGE=en \
      node build/index.js > "$T/run.log" 2>&1 &
    ```
    This recipe was written from the code, not run: confirm it starts and that `command -v claude` fails under that PATH. Log in with `curl -c "$T/jar" -H 'Origin: http://localhost:5180' -X POST --data-urlencode token=tidy-up-test http://localhost:5180/login`.
  - The voice download (public model, no token) still happens into `$T/phonon`; that is fine, but expect it in the log.
  - Stop it: `kill <pid>`, and `kill -9 <pid>` if it is still alive after a few seconds (it may ignore SIGTERM). Confirm with `pgrep -f 'build/index.js'` that only processes you didn't start remain. Then remove `$T`.
- `pnpm dev` refuses to start while the user's dev server holds the lock; use the build above instead of fighting it.

## 1. Baseline

Before changing anything, run and note the results (pre-existing errors and warnings included):

```sh
git status --short
pnpm check                                               # svelte-check on src (types + Svelte)
pnpm exec tsc -p src/service-worker/tsconfig.json --noEmit  # the service worker is excluded from pnpm check
pnpm test                                                # Vitest, in-memory DB
pnpm build
```

- `pnpm audit` contacts the npm registry: run it only if network use is acceptable, and treat its output as leads (see Security).
- If `node_modules` is missing, say so and ask before `pnpm install` (it runs the `prepare` script, `svelte-kit sync`).
- Don't fix unrelated failures just to get a clean baseline; record them.
- Not checkable locally: the deploy (`.github/workflows/deploy.yml`, Kamal, `config/deploy.yml`) and the Docker image. Don't run `kamal`, `docker push` or the workflow. `docker compose build` is safe only if the user agrees to the time and disk it takes.

## 2. Dead code

- Look for unused exports, functions, imports, components, CSS rules, i18n keys, static files and leftover `console.log`/TODOs. `pnpm check` reports unused CSS selectors and some unused code; for the rest, `grep -rn` the name across `src`, `static`, `vite.config.ts`, `Dockerfile`, `compose.yaml`, `config/`, `.github/`, `README.md` and `SPECS.md`.
- Indirect uses a plain search misses:
  - SvelteKit routes are files (`src/routes/**/+page.svelte`, `+server.ts`, `+page.server.ts`): their exports (`load`, `actions`, `GET`/`POST`) are used by the framework.
  - Migrations are loaded with `import.meta.glob` in `db.ts`.
  - `static/` files are referenced by URL from components, `src/app.html`, `static/manifest.webmanifest` and the service worker (`src/service-worker/index.ts`), sometimes with a `?v=` suffix.
  - `Icon.svelte` picks SVGs by name from a map: search the name as a string.
  - i18n keys are reached through `m.section.key`; the `Messages` type in `en.ts` makes every key required in `it.ts`.
  - MCP tools and OAuth endpoints are called by outside clients.
  - Environment variables are read by name in `src/env.ts` and passed in `config/deploy.yml`, the workflow and `compose.yaml`.
- `scripts/make-icons.swift` is a manual tool referenced from SPECS: keep it.
- Keep intentional logs (`console.error` in jobs/schedule, the `voice:` lines).
- Never delete a test to make the suite pass.

## 3. Duplication and simplicity

Use what exists before writing something new:

- UI: `Icon.svelte`, `FoxLoader.svelte`, `ArticleCard.svelte`, `ArticleLinks.svelte`, `ShareButton.svelte`, `Speak.svelte`; the global styles and tokens (`--fg`, `--bg`, `--muted`, `--border`, `--edge`, `.button`, `.icon-button`) in `src/app.css`.
- Client helpers: `src/lib/dates.ts`, `src/lib/text.ts` (`count`), `src/lib/speech.ts`, `src/lib/articles.ts`.
- Server: `getDb()` and prepared statements; `ask()` in `src/lib/server/llm.ts` (provider order, usage stats) rather than calling the CLIs directly; the job queue in `jobs.ts`.

Merge only duplication with the same meaning. After a change to shared UI or CSS, look at the pages it affects (feed `/`, article `/articles/[id]`, recap `/recap`, `/settings`, `/stats`, `/login`) in light and dark theme, at phone width (~390 px) and desktop, using the safe build above; with a screenshot if a headless browser is available, otherwise say that it wasn't checked visually.

## 4. Security and hardening

Check, don't assume. For each area, read the code named and verify what is listed:

- **Session and login** (`auth.ts`, `src/routes/login/`): constant-time token comparison, cookie `httpOnly`/`sameSite=lax`/`secure` on https, the 5-attempts-per-minute limit per IP (and that the IP comes from `ADDRESS_HEADER`/`XFF_DEPTH` only when set), startup refusal of missing or example secrets (`src/env.ts`).
- **Route protection** (`security.ts`, `hooks.server.ts`): every new route is covered by the session check unless it is meant to be public; `PUBLIC_PATHS` and `CROSS_SITE_PATHS` haven't grown without reason; `SECURITY_HEADERS` still applied.
- **Form actions and APIs** (`src/routes/**/+page.server.ts`, `src/routes/api/**`): input validated (ids as numbers, URLs parsed, lengths bounded), errors that don't leak internals.
- **SQL**: only prepared statements with `?` parameters; no values built into SQL strings.
- **Output**: `{@html}` only for trusted static markup (`Icon.svelte`); feed and LLM text rendered as text.
- **Outbound requests**: feed fetching (`feeds/fetch.ts`) keeps its timeout and `MAX_BYTES` limit; the voice download (`voice.ts`) sends `HF_TOKEN` only to Hugging Face. Report any outbound fetch without a timeout or size limit.
- **LLM** (`llm-cli.ts`, `summarize.ts`, `recap.ts`): the tool scope stated above is unchanged, timeouts are set, CLI output is parsed defensively (`extractJson`), and prompts keep article content clearly as data.
- **OAuth and MCP** (`oauth.ts`, `src/routes/oauth/`, `src/routes/.well-known/`, `mcp.ts`, `src/routes/mcp/`): the invariants in "What must stay true"; expired codes and tokens refused; tool annotations (`readOnlyHint`) still accurate.
- **Secrets**: not logged, not in the client bundle (only `public: true` variables in `src/env.ts` reach the browser), not in docs or examples.
- **Dependencies**: for an advisory, check the affected versions, the path (`pnpm why <pkg>`) and whether it runs on the server, in the browser or only at build time. Prefer the smallest compatible update with pnpm and review `pnpm-lock.yaml`; never `pnpm audit --fix` blindly or take a major upgrade as cleanup.
- **Container and deploy** (`Dockerfile`, `compose.yaml`, `config/deploy.yml`, the workflow): runs as `node`, no secrets baked into the image, secrets passed as secrets (not as plain variables), Caddy profile and ports as documented.

Report confirmed issues with file:line and severity, separately from suspicions. Fix only what is small and safe; leave larger changes for a separate task.

## 5. Reliability

- Jobs (`jobs.ts`) and the minute tick (`schedule.ts`): errors caught and logged, a failed job doesn't stop the others, no work runs twice.
- Summaries: a lost job is requeued at startup (`summarize.ts`); statuses are only `pending`, `done`, `failed` (a CHECK constraint enforces it).
- Recap scheduling (`RECAP_TIMES`), daily cleanup (`deleteOldArticles`, `RETENTION_DAYS`) and backups (`backupDatabase`, the last 7 kept in `backups/` next to the database) still match the docs.
- Voice download (`voice.ts`): the `source.json` marker is written last, so a partial download is never used; only the files it owns are deleted when the model changes.
- Look for unbounded loops or queries, missing timeouts, swallowed errors and repeated work. Change retry or concurrency behavior only with evidence; otherwise report it.

## 6. Languages

- Dictionaries: `src/lib/i18n/en.ts` (defines `Messages`), `it.ts`, registry `languages.ts`, entry `index.ts` (`lang`, `m`). `pnpm check` catches missing keys in `it.ts`.
- Find hard-coded user-facing text: literals in `.svelte` markup and in `aria-label`, `title`, `placeholder`, `alt`; `error(...)`, `fail(...)` and `new Error(...)` messages that reach the UI. Search for Italian words in English files and vice versa.
- Unused keys: search each key's `m.<section>.<key>` use.
- Intentionally English in every language: the LLM prompts (they ask for the language by `m.name`), technical errors from the CLIs and audio. Leave them.
- Read the Italian for naturalness, not only correctness (the recap is "Riepilogo" in Italian).

## 7. Documentation and configuration

- `README.md` is for people installing it: keep it short and accurate. `SPECS.md` holds requirements, architecture and decisions; the README links to it.
- Keep in sync with `src/env.ts`: `.env.example`, the README configuration table, `compose.yaml`, `config/deploy.yml` (as `METAFEED_*` variables and secrets) and `.github/workflows/deploy.yml`. Defaults must match.
- Install, update, backup and restore commands in the README must match `compose.yaml` and `maintenance.ts`.
- When code and SPECS disagree, fix the docs only for small, confirmed drift; otherwise ask which one is right.
- Never write real secrets or hostnames into examples.

## 8. Final checks

Work in small batches and run the relevant checks after each risky change. At the end run the full baseline again:

```sh
pnpm check
pnpm exec tsc -p src/service-worker/tsconfig.json --noEmit
pnpm test
pnpm build
git status --short
git diff --stat
```

- For a fixed bug or a changed security boundary, add a focused test next to the existing ones (`src/**/*.test.ts`) when the suite supports it.
- Never weaken an assertion or remove a check to get a pass.
- Compare with the baseline: new errors, warnings or failing tests are yours to fix or explain.
- Read the whole diff: no unrelated edits, no lost user changes, no secrets, no behavior change.
- Confirm no process you started is still running, and no temporary directory or database of yours is left.

## 9. Report

In the user's language, briefly:

- removed, merged, hardened, reliability fixes, docs/config updated;
- each check with its command and result (passed, failed, not run and why), separating pre-existing failures from new ones;
- issues found but not fixed: file:line, severity, why not fixed, suggested next step;
- things kept because they were ambiguous, and any decision or manual test the user needs to make (e.g. on a phone, or the deploy).

Don't claim a check passed unless you ran it.
