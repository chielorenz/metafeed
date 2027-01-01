# Metafeed

A self-hosted RSS reader for one person. An LLM summarizes the articles you pick and writes a recap of what's new, and a voice running in the browser reads them to you.

- Feeds are RSS or Atom. Swipe (or press `e`) to archive, search the text, filter by source. Press `?` on desktop for the keyboard shortcuts.
- A summary tells you what an article is about and whether it's worth your time.
- Swipe right to summarize an article. It stays in Feed and appears at the end of the listening queue once its summary is ready.
- A recap of the unread articles, refreshed every six hours by default. You can play it directly or add it to the queue.
- Open the queue from the mini-player. Drag tracks to reorder them, or use the archive icon or a left swipe to archive them. Finishing playback marks the item as read and keeps it in the queue. Playback continues between pages and saves your position in the browser.
- It installs as an app on Android, and Claude or ChatGPT can read your articles over MCP.

There are no user accounts: you log in with a token. The app is in English or Italian, set once per installation.

## Requirements

- A machine that stays on, with Docker.
- For summaries and recaps, one of:
  - Claude: a Pro or Max subscription (token from `claude setup-token`) or an Anthropic API key;
  - Codex: a ChatGPT account.

  Without either, Metafeed still works as a plain RSS reader.
- A domain with HTTPS, only if you want to install it as an app on your phone.

## Install

```sh
git clone <this repository> metafeed && cd metafeed
cp .env.example .env
```

Edit `.env`:

```sh
LOGIN_TOKEN=...                   # your password: openssl rand -hex 16
SESSION_SECRET=...                # openssl rand -hex 32
ORIGIN=http://192.168.1.10:3000   # the exact address you will open in the browser
TZ=Europe/London
CLAUDE_CODE_OAUTH_TOKEN=...       # or ANTHROPIC_API_KEY
```

Then start it:

```sh
docker compose up -d --build
```

The app won't start while `LOGIN_TOKEN` or `SESSION_SECRET` is missing or still the example value. Open the `ORIGIN` address and log in with `LOGIN_TOKEN`. If the login is refused, `ORIGIN` doesn't match the address in the browser.

### With a domain

Point the domain to the server, open ports 80 and 443, and add to `.env`:

```sh
METAFEED_HOST=metafeed.example.com
ORIGIN=https://metafeed.example.com
ADDRESS_HEADER=X-Forwarded-For
XFF_DEPTH=1
```

Then start it with the `https` profile, which adds Caddy and a Let's Encrypt certificate:

```sh
docker compose --profile https up -d --build
```

If you already run a reverse proxy, point it to port 3000 and set `ORIGIN`, `ADDRESS_HEADER` and `XFF_DEPTH` as above.

### Codex

To use Codex, log in once inside the container (the login is kept in a volume):

```sh
docker compose exec metafeed codex login --device-auth
```

and set `LLM_PROVIDER=codex` if you want it tried before Claude. When both are set up, each is the other's fallback.

## Getting started

1. In Settings, add your feeds.
2. On Android, open the site in Chrome and choose "Install app".
3. To use your articles from Claude or ChatGPT, add the MCP address shown in Settings as a connector.

## Language and voice

`APP_LANGUAGE` is `en` (default) or `it`. It sets the interface, the language summaries and recaps are written in (whatever the articles' language), and the voice.

The voice is a [Phonon](https://huggingface.co/gradium) model that the server downloads from Hugging Face on first start. For English it's `gradium/phonon-31m-en`, which is public. For Italian it's `gradium/phonon-40m-it`, which is gated and licensed CC BY-NC 4.0 (non-commercial use): accept its terms on Hugging Face, then put a read token in `HF_TOKEN`.

To use a different model or voice, set `VOICE_MODEL` and `VOICE_URL` (voices are in [gradium/phonon-voices](https://huggingface.co/gradium/phonon-voices)) and restart.

## Update

```sh
git pull
docker compose up -d --build   # add --profile https if you use it
```

## Backup

The database is in the `data` volume, and a copy is made every day in `/data/backups` (the last 7 are kept). To copy them off the server:

```sh
docker compose cp metafeed:/data/backups ./metafeed-backups
```

To restore one:

```sh
docker compose stop metafeed
docker compose cp metafeed-backups/metafeed-YYYY-MM-DD.db metafeed:/data/metafeed.db
docker compose run --rm --no-deps --entrypoint rm metafeed -f /data/metafeed.db-wal /data/metafeed.db-shm
docker compose start metafeed
```

## Configuration

All variables are listed with a short explanation in [`.env.example`](.env.example). The ones you're most likely to change:

| Variable | Default | |
|---|---|---|
| `TZ` | `UTC` | time zone for recap times and dates |
| `RECAP_TIMES` | `00:00,06:00,12:00,18:00` | local times when the recap is refreshed |
| `RETENTION_DAYS` | `90` | archived articles older than this are deleted |
| `LLM_PROVIDER` | `claude` | `claude` or `codex`, the one tried first |
| `CLAUDE_MODEL` | `sonnet` | |
| `CODEX_MODEL` | Codex's default | |

To deploy with Kamal from GitHub Actions instead of Compose, see [SPECS.md §6](SPECS.md#6-deploy).

## Adding a language

Each language is a file in [`src/lib/i18n/`](src/lib/i18n). To add French:

1. Copy `en.ts` to `fr.ts`, rename the export to `fr` and type it as `Messages` like `it.ts` does, so `pnpm check` reports any missing text.
2. Set the fields at the top: `name` (in English, used in the LLM prompts), `locale` for dates, the default `voice`, the word for the dot in "1.0" (`point`), and the word read before a summary's takeaway (`takeaway`). `respelling` is optional (see `it.ts`). The file name must be a language Phonon can read: `en`, `fr`, `de`, `es`, `pt`, `it`, `nl`, `pl`, `sv`, `no`, `fi`, `ar`, `hi`, `ko`, `ja`.
3. Translate the rest. For entries that are functions, keep the parameters and change the words.
4. Add it to `LANGUAGES` in `languages.ts`.
5. Run `pnpm check` and `pnpm test`, start the app with `APP_LANGUAGE=fr` and go through every page.

## Development

You need Node 26, pnpm, and the `claude` or `codex` CLI logged in if you want summaries.

```sh
cp .env.example .env   # set LOGIN_TOKEN and SESSION_SECRET
pnpm install
pnpm dev               # http://localhost:5173
pnpm check
pnpm test
```

The development database is `data/metafeed.db`; tests use an in-memory one. How the app works, and why, is in [SPECS.md](SPECS.md).

## Limits

- One user, one language per installation.
- RSS and Atom only.
- Pages behind a paywall or rendered with JavaScript can't be read, so their summary is based on the feed text.
- Codex's sandbox hasn't been tested inside Docker on Linux. If it doesn't work there, use Claude.
