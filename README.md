# Metafeed

Metafeed is single-user webapp that collects articles from multiple sources and uses LLMs to organize and summerize them.

It must offer the *usual* news reader experience with a twist: it shows a list of articles, each resource can be swiped left to mark as read, right to be marked as interesting or tapped to read it.

Those marked as interesting are then read by an LLM and summerized. The summerized version can be read or listen to. It is also possible to ask the LLM other questions abount it.

A "Recap" section that summarizes what is still to read, with a selection of the noteworthy ones, refreshed a few times a day; it can be read or listened to.

Articles are categorized by the LLMs, appropriate tags and labels are added and che be used to filter resources.

## Resources

RSS feed for now, the sistem is open to other sources like Facebook or Bandcamp.

## Authentication

A single token is asked in to login, no user creation is allowed and login is stored in browser cookies.

## Tech

Webapp that can be installed in Android as an app. Is hosted on my private VPS.

## LLM

Deve essere possibile usare Claude Code e Codex.

## Sviluppo

Requisiti: Node 26, pnpm, e le CLI `claude` e `codex` con login fatto (in locale usano i tuoi abbonamenti).

```sh
cp .env.example .env   # poi imposta LOGIN_TOKEN e SESSION_SECRET
pnpm install
pnpm dev               # http://localhost:5173, entra con LOGIN_TOKEN
pnpm check             # type check
pnpm test              # test (Vitest, in-memory database from .env.test)
```

Il database è in `data/metafeed.db`. Specifiche e decisioni: [SPEC.md](SPEC.md).

## Deploy

Con Kamal da GitHub Actions a ogni push su `main`, come in tens. Passi del primo setup in [SPEC.md](SPEC.md#6-deploy-con-kamal).
