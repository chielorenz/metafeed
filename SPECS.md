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
- **R-SRC-5**: for the summary the LLM receives the URL and reads the page itself (Claude with the WebFetch tool, the only tool enabled). Codex cannot open a given URL: when it answers, it works on the feed text. The server neither extracts nor stores the text of pages.

### 2.3 Article list
- **R-LIST-1**: the list is in reverse chronological order, not split by day. Each card shows the source, the time since publication (and ▶ if the summary is there), the title, the feed excerpt (2 lines, absent when the feed only has a link like "Comments"), an image thumbnail on the right (if present and loadable) and, on the last line, the actions on the left (archive, ✦ summary) and where to read it on the right (💬 discussion, ↗ original, 📖 the article's page in Metafeed) and "Share", which copies that page's address to the clipboard (to give to an assistant connected over MCP) and briefly turns into ✓. ✦ also shows the summary's state: grey if not requested, purple with a spinning ring while in progress, purple on a light background when ready, red if it failed; once requested, it opens its page. At the top: the "Inbox" and "Archived" tabs and, on the right, the filter icon.
- **R-LIST-1b**: "read" and "archived" are two things. An article is **read** when you open the original or the discussion (title, 💬 and ↗ icons, `o` key), when you open its page with the summary there (✦, 📖, `Enter`, a link in the recap: while the summary is being written, opening the page does not count, and it becomes read when the summary appears with the page open), or when you listen to its summary. It stays in the list, dimmed, the ▶ button too. It is **archived** when you take it out of the list (swipe left, button, `e`): it moves to Archived, read or not.
- **R-LIST-2**: actions on a card:
  | Action | Mobile | Desktop |
  |---|---|---|
  | Archive (or move back to the list) | swipe left, archive button | archive button, `e` key |
  | Summarize (the article stays where it is) | swipe right, ✦ button | ✦ button, `s` key |
  | Open the original in a new tab | tap on the title | click on the title |
  | Open the discussion (Hacker News…) | 💬 icon, if there is one | 💬 icon, `o` key (the original if there is none) |
  | Open the summary page | tap on ✦, if the summary was requested | click on ✦, `Enter` key |
  | Listen to the summary (if there is one) | ▶ button | ▶ button |
  | Move between cards | scroll | `j` / `k` |
  | Refresh the feeds now (the server does it every 30 minutes) | — | `r` |

  Opening the original or the discussion marks the article as read (R-LIST-1b), without taking it out of the list. The discussion is the RSS `<comments>`, only when it is a different page from the article (WordPress puts the article's own `#respond` there). While swiping, the action appears under the card, filled when releasing would trigger it.
- **R-LIST-3**: an archived article (or one moved back to the list from Archived) does not vanish: with a swipe the card slides off the screen, fast, and then a thin row stays in its place, "Archived · title · Undo", until the list is reloaded or the tab changes. Those archived one after the other (next to each other in the list) share a single row, "N archived · title of the last one · Undo", always the same height: archiving 30 in a row, the next card stays in the same place. Undo moves the last one back to the list; tapping "N archived" opens the row and shows them one by one, each with its own Undo. So any action can be undone, not only the last one. The `u` key undoes the last one and, repeated, the earlier ones. There are no toasts.
- **R-LIST-4**: two lists, inbox (by publication date) and archived (by archiving date, newest first: one archived by mistake is found there). The filter icon (or `/`) opens a row under the tabs with search (words in the title, the feed text and the summary, while typing) and a menu of the sources (also by tapping the source on a card or from the Settings page). With a filter on, the row stays open and the icon becomes ✕, which clears them all. Filters stay when switching tab.
- **R-LIST-5**: `r` fetches every active source now and reloads the list; reloading the page shows what the server has already fetched. At the bottom the next page loads by itself when you get close (one screen from the end); "Load more" stays to try again after an error.
- **R-LIST-6**: navigation. On desktop and mobile the Feed or Recap title is on the same row as the Metafeed icon on the left and the controls on the right. In Settings, the highlighted gear marks the active section. The theme icon comes before the Settings one. Each click switches between light and dark, and goes back to following the system when the new theme matches the device's. On desktop the Feed and Recap links are in the header, and `?` appears in the feed when the device supports hover. On mobile Feed and Recap are in the bottom bar, which reaches the edge of the screen (under Android's gesture bar). There is no sidebar. Settings has the sections "Sources", "MCP", "Statistics" and "Account".
- **R-LIST-7**: in Inbox and Archived a box shows how many ready summaries match the tab and the filters, counting the pages not loaded yet. "Add to queue" queues them in list order, skipping those already queued or playing. The player has a single queue you can reorder, with the summaries and recaps added explicitly.

### 2.4 Article page
- **R-ART-1**: `/articles/[id]` is the summary page: from the list you get there with ✦ or `Enter`, and from the recap. Opening it marks the article as read, if the summary is there (R-LIST-1b). It shows source, date, title and excerpt, with a thumbnail on the side if available. The controls row uses the Feed icons with labels: "Archive" (or "Move back to the list") on the left, "Comments" and "Original" on the right. When there is no summary, "Summarize" is next to "Archive". While it is being written, the row shows the request's state. The ready summary appears under the controls, with "Listen" and "Add to queue". There are no questions about the article. It does not show the full text.

### 2.5 Tags
- Gone (migration 002): they were not needed. Search replaces them (R-LIST-4).

### 2.6 Summary (LLM)
- **R-SUM-1**: the "Summarize" action (swipe right) creates a summary job and does not change the article's status: it stays in the list, and ✦ shows the state. When ready, it can be queued alone or with the list's other summaries (R-LIST-7). The player waits for a queued summary still being written ("Preparing the text…", up to 10 minutes). At startup the summaries left waiting are queued again. The summary helps decide whether to read the article, in the tone of a friend telling you about it. It is JSON in the installation's language, `{ tldr, points[], moral, verdict }`: whether it is worth reading, what it is about, key ideas, takeaway. It is shown as text and a list, with no markdown to interpret. "↻ Redo" rewrites it. Summary and recap usage is in Statistics (R-STATS-1).
- **R-SUM-2**: job states: `queued → running → done | failed`, with up to 3 attempts. The UI shows the state.
- **R-SUM-4**: answers can be read or listened to.

### 2.7 Recap
- **R-REC-1**: there is a single recap, always the current one: a summary of **what is still to read**, that is the articles in the list, never opened, arrived in the last 48 hours (at most 200). There is no history.
- **R-REC-2**: it is written in the installation's language and has a narrative text by theme and a selection of 3–7 noteworthy articles, each with the reason it was picked.
- **R-REC-3**: it refreshes by itself at the configured times (`RECAP_TIMES`, default 8:00, 12:00, 16:00, 20:00, in the server's `TZ`), but only if articles to read arrived that it does not cover yet. ⟳ refreshes it now. While it is being written, the previous version stays in place behind a veil (dimmed, blurred, not usable), with the running fox and "Refreshing the recap…" in the middle of the screen; if the refresh fails, the previous version comes back with the error.
- **R-REC-4**: the Listen and Add to queue buttons read the recap text. "Don't miss" reuses the Feed's cards and shows the reason for the pick. The update time is under the text.

### 2.8 Listening (TTS)

- **R-TTS-1**: reading uses a Phonon model (the language's default, or `VOICE_MODEL`) run in the browser with `phonon-tts`: on the GPU with WebGPU, otherwise on the CPU. The text is generated in pieces of a few sentences (the first short, so it starts soon; each of the next at most one and a half times the previous one, so it is ready in time if the voice runs at least at 1.5× real time), compressed to MP3 and appended as they come to a single continuous stream for the whole session (Media Source Extensions), played by a single `<audio>` element. Chrome Android mutes audio that starts with the screen off, but lets audio that is already playing go on: so the next track in the queue is appended to the same stream as soon as the current one is written, and the player follows the playback position to know which track is playing; skipping (⏭, ⏮, a track started) cuts the part not yet played and puts the new track there, without changing file. Playback goes on like this with the screen off, with controls in the notifications. Where the stream is not supported (iPhone) the pieces are WAV files in a row. While a track plays, the next one in the queue is prepared. Next to a text (recap, summary) there are two quiet actions, icon and grey text turning purple when active: "▶ Listen" ("⏸ Listening") and "Queued"; on cards the same icons, without text; the other controls are in the player bar. The player is one for the whole app and works like a music player: a track playing, a queue of next ones and the history to go back. Playback goes on when changing page; current track, queue and history survive a page reload (saved in the browser; the track starts over with ▶). A bar at the bottom shows what is playing, with ⏮ ▶/⏸ ⏭; the playing track's title opens its page and the arrow opens the queue right above the bar. A track started from the queue is highlighted in its place. Waiting tracks are reordered by dragging the ⠿ handle (or with ↑ ↓ from the keyboard), removed with ✕, always visible (swiping left is a shortcut), started right away by tapping them; the bin stops and clears everything. On cards with a ready summary and next to "Listen" on the pages there is always "add to queue", even when nothing is playing: the bar appears with the queue and ▶ starts from the first one. When a text ends the next one starts; next and previous are also on the lock screen. The text of a queued summary is fetched when its turn comes, and starting it marks it as read.
- **R-TTS-2**: at startup the server downloads the model files from Hugging Face into `phonon/` next to the database: `config.json`, `tokenizer.json`, the weights (`model.q8.gguf` if present, otherwise `model.safetensors`) and the voice (`VOICE_URL`, otherwise the language's default voice, otherwise the model's own). Gated repositories (the Phonon 40m models, CC BY-NC 4.0) need `HF_TOKEN`. Files are pinned to the repository's commit, and `source.json` records model, commit and voice: a change of `VOICE_MODEL` or `VOICE_URL` downloads them again. `/api/voice` tells the browser which files to load and the language (`APP_LANGUAGE`, which is also the voice's); the `/voice/[file]` route, behind login, serves them, with a version in the URL so the browser cache (Cache API) changes with the model.
- **R-TTS-3**: no cross-origin isolation: with COEP Chrome blocks the worker, because the static files lack the header. Without isolation the CPU uses a single thread. Measured on a Mac (Phonon 40m): 31× real time with WebGPU, 5.6× on CPU.
- **R-TTS-4**: before reading, "1.0" becomes "1 point 0" (the word comes from the language file), because the voice splits sentences on every full stop (`src/lib/speech.ts`).

### 2.10 Access from assistants (MCP)

- **R-MCP-1**: `/mcp` is an MCP server (Streamable HTTP, SDK `@modelcontextprotocol/server` v2, stateless: a new server per request). Tools: `list_articles` (filters by status, read or not, text, source, dates, with or without summary), `get_article` (by id, Metafeed link or original URL: feed text, summary), `list_sources`, `get_recap`, `request_summary`, `set_status`. Feed texts are declared as data, not instructions.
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
- The load is a single user, with about 150 articles a day. The LLM calls are the summaries asked for and the recap, at most four times a day and only if there are new articles: well within the quota of a subscription.
- Every generated text (summaries, recap) is in the installation's language, whatever the original's language (R-I18N-1).
- The UI is responsive. On mobile there is a full-width column with touch gestures. On desktop there is a centred column (at most about 760 px wide), with keyboard shortcuts, shown with the `?` key. Card buttons are always visible, on mobile too: swipes are shortcuts for the same actions.
- Actions on the list update the UI at once and call the server in the background.
- Articles archived more than N days ago (default 90) are deleted: what counts is the archiving date, not the publication date, so an old article archived today stays as long as the others. Those in the list, read or not, are kept.
- The database is copied every day to `backups/` next to the database (the last 7 copies). Taking them off the server is up to whoever runs it (README, "Backup").
- **Feed security**: at most 10 MB are downloaded per feed; links and images from feeds are accepted only as `http(s)`. Responses have the `X-Frame-Options`, `frame-ancestors 'none'`, `nosniff`, `Referrer-Policy` and HSTS headers.
- **LLM security**: article text is untrusted and may contain prompt injection. So the CLIs run without tools (no shell, files or web, except Claude's WebFetch for the summary), in an empty working directory, and their output is checked by hand: JSON with `JSON.parse` and a check of the expected fields.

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

It uses `node:sqlite`, included in Node, with hand-written SQL. Migrations are the files `src/lib/server/migrations/NNN_*.sql`, applied in order at startup and tracked with `PRAGMA user_version`. Before the first deploy the prototype's migrations were merged into `001_init.sql`, and those written after 0.1.0 into `002_after_init.sql`. From here on only new files are added, without changing those already in production.

| Table | Main fields |
|---|---|
| `sources` | id, type, url, title, enabled, etag, last_modified, last_fetched_at, error |
| `articles` | id, source_id, guid, url, comments_url, title, author, published_at, content, image_url, status (`inbox`/`done`), read_at, archived_at, summary (JSON), summary_status, summary_error |
| `recap` | a single row: status, text, picks (JSON), speech, articles (JSON: the ids covered), error, slot (the last time considered), generated_at |
| `jobs` | id, type, payload, status, attempts, run_after, locked_until, error |
| `oauth_clients`, `oauth_codes`, `oauth_tokens` | id, name, redirect_uris, authorized_at, last_used_at / hash, client_id, redirect_uri, challenge, expires_at / hash, kind (`access`/`refresh`), client_id, expires_at |

Jobs are taken atomically (`UPDATE … WHERE status='queued' … RETURNING`). That is safe even in the seconds when, during a Kamal deploy, two containers run together. Periodic jobs are idempotent: there is one recap and it remembers the last time considered, and fetching relies on deduplication by guid.

## 5. Stack
| Area | Choice |
|---|---|
| Runtime | Node 26, pnpm |
| Framework | SvelteKit + Svelte 5, `@sveltejs/adapter-node`, TypeScript |
| Style | plain CSS in the `.svelte` components, with global CSS variables |
| Database | `node:sqlite` (included in Node), hand-written SQL |
| Feeds | minimal XML parser; a small library only if real RSS and Atom need it |
| Reading pages | done by the LLM (Claude Code's WebFetch); the server extracts no text |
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
- Pages behind a paywall or generated in JavaScript cannot be read by WebFetch; the summary says so.
- Listening with the screen off on Android: audio goes through an `<audio>` element with Media Session (Web Audio alone was muted with the screen off). If Chrome still suspends generation, the fallback is generating on the server with the same model.
- The voice reads one language, the model's, and mispronounces words from other languages: summaries have a `speech` text written by the LLM following the language's respelling examples (Italian has them, `respelling` in `it.ts`). The player reads the recap text as it appears on the page.
- An archived article deleted by retention comes back if the feed still has it (rare after 90 days).

## 8. Decisions
1. Language: one per installation, set at deploy (`APP_LANGUAGE`), for the interface, the generated texts and the voice together. A single user has no need to switch at runtime, and a fixed language keeps every text and the voice consistent (no summaries in one language read by another language's voice).
2. Volume: about 150 articles a day.
3. No categories or tags: search by text and filter by source.
4. Recap: a single one, about what is still to read (in the list, unread, last 48 hours), refreshed at fixed times if there is something new. It replaces the daily recap with history, which in the morning showed the previous evening's and repeated articles already read or archived.
5. Self-hosting: no installation data in the code. Docker Compose is the recommended route; Kamal stays for whoever deploys from GitHub Actions.
