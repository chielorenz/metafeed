# Metafeed: technical specs

Status: v1.0, every phase implemented. Installation and use are in the [README](README.md).

Guiding principle: **keep it simple**. Few dependencies, hand-written CSS and hand-written SQL. A library is added only when writing it by hand would really cost more.

## 1. Goal

A personal news reader, for a single user, that works well both on desktop and on Android, where it installs as a PWA. Anyone can host it on their own server: everything that depends on one installation (domain, time zone, LLM, language, voice) is set with environment variables. It speaks English or Italian, one language per installation (`APP_LANGUAGE`), and a language is one file to add (§2.12). It collects articles from several sources (only RSS to start with). An LLM summarizes the ones you ask for and writes a recap, which you can read or listen to.

## 2. Functional requirements

### 2.1 Authentication
- **R-AUTH-1**: there is a single login page with a "token" field. The valid token is in the `LOGIN_TOKEN` environment variable.
- **R-AUTH-2**: if the token is right, the server sets a session cookie signed with HMAC (`httpOnly`, `SameSite=Lax`, valid for 1 year). It is `Secure` when the app is served over HTTPS (as `ORIGIN` says): an installation at home reached over HTTP could not keep a `Secure` cookie.
- **R-AUTH-3**: there is no sign-up and no user management. The token is compared in constant time and login attempts are rate limited (5 per minute per IP). At startup the app refuses a `LOGIN_TOKEN` or `SESSION_SECRET` that is missing or still equal to the one in `.env.example`, and a `SESSION_SECRET` shorter than 32 characters.
- **R-AUTH-4**: every route, APIs included, needs the session, except `/login`, `/up` (healthcheck), the static PWA assets and the MCP and OAuth endpoints (`/mcp`, `/oauth/token`, `/oauth/register`, `/.well-known/…`), which authorize themselves (§2.10). Without a session you go to the login, which then takes you back to the page you asked for.

### 2.2 Sources
- **R-SRC-1**: from the Settings page you can add, pause and delete RSS and Atom feeds.
- **R-SRC-3**: each source type is a module exporting `fetch(source) → item[]`. RSS is the first; Bandcamp, Facebook and others would be new modules.
- **R-SRC-4**: feeds are fetched every 30 minutes (configurable per source) with a conditional GET (`ETag` and `Last-Modified`). Articles are deduplicated by guid, or by normalized URL when the guid is missing.
- **R-SRC-5**: for the summary the server downloads the article's page (public addresses only, redirects checked one by one) and extracts its text: the paragraphs of the longest `<article>`, else of `<main>`, else of the page. The LLM gets it with the feed text, with no tools. When the page cannot be downloaded or has too little text (an error page, a cookie wall), Claude gets the URL and the WebFetch tool, the only one enabled; Codex cannot open a given URL and works on the feed text. WebFetch is the fallback because it passes the page through a second, small model, which cuts it and sometimes talks about itself. The page text is not stored. The summary does not talk about how it was written; when all it had was the title or an excerpt, it says so in one sentence at the start of the verdict.

### 2.3 Article list
- **R-LIST-1**: Inbox shows every active article in reverse publication order. Cards show source, time, title, excerpt, thumbnail when available, and actions for summarizing, archiving, reading and sharing. The summarize icon shows an animated ring while a summary is being written. A ready summary has a quick play button. The filter and Archive controls are above the list.
- **R-LIST-1b**: The inbox includes both raw and summarized articles. The listening queue contains all active articles with a ready summary. Opening the original, discussion or summary, or finishing playback, marks the article read. Restoring an archived summary returns it to Feed and the listening queue.
- **R-LIST-2**: actions on a card:
  | Action | Mobile | Desktop |
  |---|---|---|
  | Archive (or back to the feed) | swipe left, archive button | archive button, `e` key |
  | Summarize and queue when ready | swipe right, ✦ button | ✦ button, `s` key |
  | Open the article page in Metafeed | book icon | book icon or press `Enter` |
  | Open the discussion (Hacker News…) | 💬 icon, if there is one | 💬 icon, `o` key (the original if there is none) |
  | Open the original | title or original link | title or original link |
  | Move between cards | scroll | `j` / `k` |
  | Refresh the feeds now (the server does it every 30 minutes) | — | `r` |

  The discussion is the RSS `<comments>`, only when it is a different page from the article (WordPress puts the article's own `#respond` there). While swiping, the action appears under the card, filled when releasing would trigger it.
- **R-LIST-3**: Archiving or restoring replaces the card in the current list with an Undo row until reload or navigation. Consecutive rows group together and can be expanded for individual Undo. The `u` shortcut undoes the last move.
- **R-LIST-4**: Inbox sorts by publication and Archive by archiving date, newest first. The filter control or `/` opens title, feed text and summary search and a source selector. Filters persist between Inbox and Archive. The listening queue uses the saved playback order.
- **R-LIST-5**: `r` fetches every active source now and reloads the list; reloading the page shows what the server has already fetched. At the bottom the next page loads by itself when you get close (one screen from the end); "Load more" stays to try again after an error.
- **R-LIST-6**: Feed and Recap appear in the desktop header and mobile bottom navigation. The mini-player opens the listening queue. Queue rows have a drag handle and playback controls. Articles support archiving with a button or left swipe. The recap can be removed from the queue with its remove button or a left swipe. The title opens the item page. Archive is a secondary Inbox action. The header includes theme and Settings controls and offers keyboard shortcuts in Inbox on desktop.
- **R-LIST-7**: Triage articles in Inbox with archive and summarize actions. The bottom panel supports queue management, with playback controls in the fixed mini-player. Archive supports restoring and rereading.
- **R-QUEUE-1**: The mini-player and Queue control open the same bottom panel. The panel shows compact rows for ready article summaries and the recap, if added. Playback controls remain in the mini-player below the panel. New tracks go at the end. Drag the handle or use its arrow-key controls to reorder. The row action menu offers removal and, for articles, Archive. Removed or archived tracks have an Undo row. Queue membership and order are stored on the server. Once all tracks have played, the panel offers Replay.

### 2.4 Article page
- **R-ART-1**: The article page shows source, time, title, excerpt and thumbnail when available. It offers archive or restore and links to the original and discussion. A summary can be requested from this page. A ready summary can be played directly and is in the listening queue while the article is active.

### 2.5 Tags
- Gone (migration 002): they were not needed. Search replaces them (R-LIST-4).

### 2.6 Summary (LLM)
- **R-SUM-1**: Swipe right, select the summarize action or press `s` to request a summary in the background. The card stays in Inbox. On completion the summary is available to read and the article joins the end of the queue if it is still active. Pending jobs resume at startup. The summary describes what the article is about, its key ideas, takeaway and whether to read it. Statistics includes summary and recap usage.
- **R-SUM-2**: job states: `queued → running → done | failed`, with up to 3 attempts. The UI shows the state.
- **R-SUM-4**: answers can be read or listened to.

### 2.7 Recap
- **R-REC-1**: There is at most one recap. It covers the newest active unread articles, up to 200. The Recap section shows it; earlier versions are not kept.
- **R-REC-2**: it is written in the installation's language and has a narrative text by theme and a selection of 3–7 noteworthy articles, each with the reason it was picked.
- **R-REC-3**: A recap is generated every six hours by default, at 00:00, 06:00, 12:00 and 18:00 in the server's `TZ`. `RECAP_TIMES` can set other local times. A refresh button starts a manual one. A refresh rewrites the recap: while it is prepared the previous text stays on the page, blurred and not usable behind the loader, and stays in the queue until the new one is ready (and stays if the refresh fails). A manual refresh does not make the current scheduled time due again.
- **R-REC-4**: The recap can be played directly, added to or removed from the queue, or marked as read. Marking it as read preserves queue membership and the read states of its articles. A refresh keeps its place in the queue and marks it unread again. The page shows generation time and the reasons for the noteworthy picks.

### 2.8 Listening (TTS)

- **R-TTS-1**: Phonon synthesizes the text in the browser in pieces of several sentences, using WebGPU or CPU. A persistent mini-player shows the current track, progress, play or pause, previous, next and a control to expand the queue. Playback continues during navigation and remembers the current piece in browser storage. Media Source Extensions support continuous MP3 playback and preparation of the next track, with sequential WAV playback as a fallback. Media Session exposes playback controls where supported. Completed tracks remain in the queue, with completion tracked for the browser session. Finishing playback marks the track as read and preserves its archive state.
- **R-TTS-2**: at startup the server downloads the model files from Hugging Face into `phonon/` next to the database: `config.json`, `tokenizer.json`, the weights (`model.q8.gguf` if present, otherwise `model.safetensors`) and the voice (`VOICE_URL`, otherwise the language's default voice, otherwise the model's own). Gated repositories (the Phonon 40m models, CC BY-NC 4.0) need `HF_TOKEN`. Files are pinned to the repository's commit, and `source.json` records model, commit and voice: a change of `VOICE_MODEL` or `VOICE_URL` downloads them again. `/api/voice` tells the browser which files to load and the language (`APP_LANGUAGE`, which is also the voice's); the `/voice/[file]` route, behind login, serves them, with a version in the URL so the browser cache (Cache API) changes with the model.
- **R-TTS-3**: no cross-origin isolation: with COEP Chrome blocks the worker, because the static files lack the header. Without isolation the CPU uses a single thread. Measured on a Mac (Phonon 40m): 31× real time with WebGPU, 5.6× on CPU.
- **R-TTS-4**: before reading, "1.0" becomes "1 point 0" (the word comes from the language file), because the voice splits sentences on every full stop (`src/lib/speech.ts`).

### 2.10 Access from assistants (MCP)

- **R-MCP-1**: `/mcp` is an MCP server (Streamable HTTP, SDK `@modelcontextprotocol/server` v2, stateless: a new server per request). Tools: `list_articles` (filters by place: feed, queue or archive; read or not; text, source, dates, with or without summary), `get_article` (by id, Metafeed link or original URL: feed text, summary), `list_sources`, `get_recap`, `request_summary` (which puts the article in the queue), `set_status` (feed, queue or archive). Feed texts are declared as data, not instructions.
- **R-MCP-2**: OAuth 2.1 authorization written by hand (`src/lib/server/oauth.ts`), for a single user: discovery (`/.well-known/oauth-protected-resource`, `/.well-known/oauth-authorization-server`), dynamic client registration, authorization code with PKCE S256, refresh tokens rotated on every use. Opaque tokens, stored only as SHA-256 hashes: access 1 hour, refresh 90 days.
- **R-MCP-3**: the `/oauth/authorize` page needs the Metafeed login (then comes back there) and asks to allow or deny. Settings shows the MCP address and the connected assistants, each with "Disconnect", which deletes its tokens.
- **R-MCP-4**: SvelteKit's CSRF check is off (`csrf.trustedOrigins: ['*']`) and redone identically in `hooks.server.ts`, excluding `/oauth/token` and `/oauth/register`, which receive server-to-server POSTs without `Origin`.

### 2.9 PWA
- **R-PWA-1**: the app has a hand-written `manifest.webmanifest` (dark theme colours, so Android's system bar does not stay white), the icons (the logo's fox, with the light border; the PNGs are made by `scripts/make-icons.swift` from `static/icons/icon.svg`, with the drawing in the central 60% so they also work as Android "maskable" icons) and SvelteKit's native service worker (`src/service-worker/`). It installs from Chrome Android with "Install app".
- **R-PWA-2** (after the MVP): offline reading of articles already opened.

### 2.12 Languages

- **R-I18N-1**: `APP_LANGUAGE` (`en` by default, or `it`) sets the language of the interface, the server's messages, the dates, the summaries, the recap and the voice. It is a public variable, read when the app starts, so the server and the browser use the same one; it is fixed while the app runs.
- **R-I18N-2**: each language is one file in `src/lib/i18n/` (`en.ts`, `it.ts`), registered in `languages.ts`: every text of the interface, plus the language's settings: its English name (for the prompts), the `Intl` locale, the default voice (model and voice file), the word for the dot in "1.0", the word read before the takeaway and, optionally, examples of respelling for the voice. `en.ts` defines the `Messages` type that the others must match, so a missing text is a type error. No i18n library: `m.feed.inbox`, and functions for the texts built from numbers or names.
- **R-I18N-3**: the prompts for the LLM are in English and ask for the language by name. The technical errors of the LLM CLIs and of the audio stay in English. How to add a language is in the README ("Adding a language").

### 2.11 Statistics

- **R-STATS-1**: Settings links to `/stats`, with the counts of the list, the archive and the sources. Summary and recap usage shows input, cached and output tokens, with an estimate at API prices when the provider reports it. The 30-day filter leaves out the summaries from before tracking started, whose date is unknown. The archive's total over time starts from the articles already archived at the migration and counts the first archiving of each article recorded.

## 3. Non-functional requirements
- The load is a single user, with about 150 articles a day. The LLM calls are the summaries asked for and the recap, four times a day by default (plus manual refreshes), with no LLM call when there is nothing to read: well within the quota of a subscription.
- Every generated text (summaries, recap) is in the installation's language, whatever the original's language (R-I18N-1).
- The UI is responsive. On mobile there is a full-width column with touch gestures. On desktop there is a centred column (at most about 760 px wide), with keyboard shortcuts, shown with the `?` key. Card buttons are always visible, on mobile too: swipes are shortcuts for the same actions.
- Actions on the list update the UI at once and call the server in the background.
- Articles archived more than N days ago (default 90) are deleted: what counts is the archiving date, not the publication date, so an old article archived today stays as long as the others. Those in the list, read or not, are kept.
- The database is copied every day to `backups/` next to the database (the last 7 copies). Taking them off the server is up to whoever runs it (README, "Backup").
- **Feed security**: at most 10 MB are downloaded per feed; links and images from feeds are accepted only as `http(s)`. Responses have the `X-Frame-Options`, `frame-ancestors 'none'`, `nosniff`, `Referrer-Policy` and HSTS headers.
- **LLM security**: article text is untrusted and may contain prompt injection. So the CLIs run without tools (no shell, files or web, except Claude's WebFetch for a summary whose page the server could not download), in an empty working directory, and their output is checked by hand: JSON with `JSON.parse` and a check of the expected fields.

## 4. Architecture

```
┌──────────── container "metafeed" (Docker) ─────────────┐
│ SvelteKit (adapter-node)                                │
│  ├─ UI (Svelte 5, CSS in the components)                │
│  ├─ API (+server.ts / form actions)                     │
│  └─ Worker in the same process (setInterval)            │
│       ├─ every minute: feeds to refresh, recap, cleanup │
│       └─ job queue on SQLite → llm.ts                   │
│              ├─ claude  (`claude -p`)                   │
│              └─ codex   (`codex exec`)                  │
│ SQLite (node:sqlite, WAL) on the /data volume           │
└─────────────────────────────────────────────────────────┘
```

### 4.1 LLM providers
A single `llm.ts` module with one function:
```ts
ask(provider: 'claude' | 'codex', prompt: string): Promise<string>
```
It runs the CLI with `child_process.execFile`, passes the prompt on stdin and returns the text. When JSON is needed, the prompt asks for it and the caller runs `JSON.parse`.
- **Claude**: `claude -p --output-format json --model <m>` with tools disabled. There is one model per provider (`CLAUDE_MODEL`, default `sonnet`; `CODEX_MODEL`, empty for Codex's default), used for summaries and recap. It authenticates with `CLAUDE_CODE_OAUTH_TOKEN` (subscription, made once with `claude setup-token`) or with `ANTHROPIC_API_KEY` (pay per use).
- **Codex**: `codex exec` non-interactive, with a read-only sandbox. The credentials (`~/.codex`) are in a persistent volume, with a login done once inside the container.
- The provider is chosen with an environment variable (`LLM_PROVIDER`). If the first one fails, the other is tried. One job runs at a time, with a 120 s timeout. With no LLM configured the app works as an RSS reader: summaries and recap fail with a visible error.
- The CLIs' exact flags must be checked when changing the adapters, because they change often: keep them isolated in the adapter.

### 4.2 Data model (SQLite)

It uses `node:sqlite`, included in Node, with hand-written SQL. Migration files in `src/lib/server/migrations/` run in numeric order at startup. The filename prefix is the target `PRAGMA user_version`. SQL files run directly, and TypeScript migrations can support older schemas when an upgrade has several starting points. Before the first deploy the prototype's migrations were merged into `001_init.sql`, and those written after 0.1.0 into `002_after_init.sql`. The listening queue changes are consolidated into version 009, which also upgrades databases at intermediate versions 005 through 008.

| Table | Main fields |
|---|---|
| `sources` | id, type, url, title, enabled, etag, last_modified, last_fetched_at, error |
| `articles` | id, source_id, guid, url, comments_url, title, author, published_at, content, image_url, status (`inbox` or `done`), queue_position, queue_on_summary, read_at (opened or listened to), archived_at, summary (JSON), summary_status, summary_error |
| `recap` | at most one row: id, status, text, picks (JSON), articles (JSON), error, slot (last scheduled time done), generated_at, queue_position, seen_at, queue_archived_at |
| `jobs` | id, type, payload, status, attempts, run_after, locked_until, error |
| `oauth_clients`, `oauth_codes`, `oauth_tokens` | id, name, redirect_uris, authorized_at, last_used_at / hash, client_id, redirect_uri, challenge, expires_at / hash, kind (`access`/`refresh`), client_id, expires_at |

Jobs are taken atomically (`UPDATE … WHERE status='queued' … RETURNING`). That is safe even in the seconds when, during a Kamal deploy, two containers run together. Periodic jobs are idempotent: the recap remembers the last scheduled slot it was refreshed for, and fetching relies on deduplication by guid.

## 5. Stack
| Area | Choice |
|---|---|
| Runtime | Node 26, pnpm |
| Framework | SvelteKit + Svelte 5, `@sveltejs/adapter-node`, TypeScript |
| Style | plain CSS in the `.svelte` components, with global CSS variables |
| Database | `node:sqlite` (included in Node), hand-written SQL |
| Feeds | minimal XML parser; a small library only if real RSS and Atom need it |
| Reading pages | the server downloads the page and extracts the paragraphs (regular expressions); Claude Code's WebFetch as a fallback |
| Scheduler | `setInterval` in the server process |
| PWA | hand-written manifest + SvelteKit's `src/service-worker/` |
| Voice | `phonon-tts` (a Phonon model from Hugging Face, in the browser) |
| Gestures | hand-written Pointer Events |
| Tests | Vitest: pure logic (parser, dates, queries) and server modules on an in-memory SQLite database (`.env.test`): OAuth, MCP, session, CSRF, articles, sources, summaries, recap, voice download. No e2e for now |
| Deploy | Docker: Docker Compose (with optional Caddy for HTTPS) or Kamal 2 from GitHub Actions |

## 6. Deploy

The Docker image (`Dockerfile`) is the same for both routes: a multi-stage build on `node:26-slim`, with the `@anthropic-ai/claude-code` and `@openai/codex` CLIs. It runs as the `node` user (uid 1000), exposes port 3000 and has a healthcheck on `/up`. The `/data` (database, backups, voice model) and `/home/node/.codex` (Codex login) folders belong to `node`, so a new Docker volume mounted there takes that owner. Migrations run at startup, before accepting requests.

Common variables (all in `.env.example`): `LOGIN_TOKEN`, `SESSION_SECRET`, `TZ`, `ORIGIN`, the LLM credentials, `APP_LANGUAGE`, `VOICE_MODEL`, `VOICE_URL`, `HF_TOKEN`. `ORIGIN` is required in Docker: without it SvelteKit's Node adapter assumes HTTPS and the CSRF check refuses a login done over HTTP. Behind a proxy, `ADDRESS_HEADER=X-Forwarded-For` and `XFF_DEPTH=1` are needed too, for the per-IP login rate limit.

### 6.1 Docker Compose (recommended)

`compose.yaml` starts the app with two volumes (`data`, `codex`) and reads `.env`. The `https` profile adds Caddy (`caddy reverse-proxy`), which gets the Let's Encrypt certificate for `METAFEED_HOST`. The steps are in the README. It is the route for whoever installs Metafeed on their own server or at home.

### 6.2 Kamal from GitHub Actions (optional)

For whoever keeps the code on GitHub and wants a deploy on every push to `main` (`.github/workflows/deploy.yml`, or by hand from Actions › Deploy Metafeed › Run workflow). The workflow installs Kamal 2.12, builds the image (amd64), publishes it to GHCR with the temporary `GITHUB_TOKEN` and starts it on the server over SSH, behind kamal-proxy (HTTPS with Let's Encrypt). In a fork without `METAFEED_HOST` the workflow does not run.

- **Configuration**: `config/deploy.yml` is generic and reads everything from the workflow's environment. `.kamal/secrets` holds only references (`NAME=$NAME`); the values are repository secrets.
- **Repository variables** (Settings › Secrets and variables › Actions):

  | Type | Name | Value |
  |---|---|---|
  | Variable | `METAFEED_HOST` | the app's domain, e.g. `metafeed.example.com` |
  | Variable | `METAFEED_DEPLOY_HOST` | the server's IP |
  | Variable | `DEPLOY_SSH_KNOWN_HOSTS` | the server's host key (`ssh-keygen -F <IP> \| sed '/^#/d; /^$/d'`) |
  | Variable | `METAFEED_DEPLOY_USER` | optional, `root` if missing |
  | Variable | `METAFEED_TZ` | optional, time zone (default `Europe/Rome`) |
  | Variable | `METAFEED_LLM_PROVIDER` | optional, `claude` (default) or `codex` |
  | Variable | `METAFEED_APP_LANGUAGE` | optional, `en` (default) or `it` |
  | Variable | `METAFEED_VOICE_MODEL` | optional, Phonon model (default: the language's) |
  | Variable | `METAFEED_VOICE_URL` | optional, voice file (default: the language's) |
  | Secret | `DEPLOY_SSH_KEY` | private SSH key for the server |
  | Secret | `LOGIN_TOKEN` | login token (`openssl rand -hex 16`) |
  | Secret | `SESSION_SECRET` | cookie signature (`openssl rand -hex 32`, at least 32 characters) |
  | Secret | `CLAUDE_CODE_OAUTH_TOKEN` | optional, `claude setup-token` |
  | Secret | `HF_TOKEN` | optional, Hugging Face token for gated voice models |

- **First setup**:
  1. a server with Docker and SSH key access (as root or as a user in the docker group), amd64;
  2. a DNS A record from the domain to the server's IP, needed by Let's Encrypt;
  3. the variables and secrets above, then a push to `main` (the workflow also creates `/var/lib/metafeed/data` and `/var/lib/metafeed/codex`, owned by uid 1000);
  4. optional, for Codex, on the server: `docker exec -it $(docker ps -qf label=service=metafeed) codex login --device-auth`. The credentials stay in the `codex` volume.
- **Backup**: the daily copies are in `/var/lib/metafeed/data/backups/` on the server; taking them off is a cron's job (rclone, restic).

### 6.3 To be verified

- Codex's sandbox on Linux inside Docker. If it does not start, only Claude is used.
- ARM images (Raspberry Pi): the build has not been tried.

## 7. Roadmap
| Phase | Content | Status |
|---|---|---|
| 0 | SvelteKit scaffold, Dockerfile, Kamal, `/up` | done |
| 1 | Token login, sources, RSS fetch, list with swipe, buttons and keyboard | done |
| 2 | Job queue, Claude and Codex, categories and tags, filters, search | done |
| 3 | Text extraction, summary, article page and TTS | done |
| 4 | Recap (first daily with history, now a single one refreshed several times a day) | done |
| 5 | PWA, retention, backup | done |
| 6 | Self-hosting: Docker Compose, configuration from variables, documentation | done |
| 7 | Languages: English and Italian from one variable, a file per language | done |

### Known limits
- Pages behind a paywall or generated in JavaScript cannot be read, by the server or by WebFetch; the summary says so in the verdict.
- Listening with the screen off on Android: audio goes through an `<audio>` element with Media Session (Web Audio alone was muted with the screen off). If Chrome still suspends generation, the fallback is generating on the server with the same model.
- The voice reads one language, the model's, and mispronounces words from other languages: summaries have a `speech` text written by the LLM following the language's respelling examples (Italian has them, `respelling` in `it.ts`). The player reads the recap text as it appears on the page.
- An archived article deleted by retention comes back if the feed still has it (rare after 90 days).

## 8. Decisions
1. Language: one per installation, set at deploy (`APP_LANGUAGE`), for the interface, the generated texts and the voice together. A single user has no need to switch at runtime, and a fixed language keeps every text and the voice consistent (no summaries in one language read by another language's voice).
2. Volume: about 150 articles a day.
3. No categories or tags: search by text and filter by source.
4. The recap covers active unread articles and is refreshed at six-hour intervals by default. There is only one: a refresh rewrites it, keeping its place in the queue.
5. Self-hosting: no installation data in the code. Docker Compose is the recommended route; Kamal stays for whoever deploys from GitHub Actions.
6. Summarizing keeps an article in Inbox and makes it eligible for the listening queue. Archiving closes the article and removes its queue membership. Finishing playback marks the article as read.
