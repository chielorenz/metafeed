# Metafeed: specifiche tecniche

Stato: v1.0, tutte le fasi implementate (deploy non ancora eseguito). Il documento di partenza è il [README](README.md).

Principio guida: **tenerlo semplice**. Si usano poche dipendenze, CSS scritto a mano e SQL scritto a mano. Una libreria si aggiunge solo quando scriverlo a mano costerebbe davvero di più.

## 1. Obiettivo

Un lettore di notizie personale, per un solo utente, che funziona bene sia su desktop sia su Android, dove si installa come PWA. Raccoglie articoli da più fonti (all'inizio solo RSS). Un LLM assegna loro dei tag, riassume quelli per cui lo si chiede, risponde a domande su di essi e produce un recap giornaliero, che si può leggere o ascoltare.

## 2. Requisiti funzionali

### 2.1 Autenticazione
- **R-AUTH-1**: c'è una sola pagina di login con un campo "token". Il token valido sta nella variabile d'ambiente `LOGIN_TOKEN`.
- **R-AUTH-2**: se il token è giusto, il server imposta un cookie di sessione firmato con HMAC (`httpOnly`, `Secure`, `SameSite=Lax`, durata 1 anno).
- **R-AUTH-3**: non esistono registrazione né gestione utenti. Il confronto del token avviene in tempo costante e i tentativi di login hanno un rate limit (es. 5 al minuto per IP).
- **R-AUTH-4**: tutte le route, API comprese, richiedono la sessione, tranne `/login`, `/up` (healthcheck), gli asset statici della PWA e gli endpoint MCP e OAuth (`/mcp`, `/oauth/token`, `/oauth/register`, `/.well-known/…`), che si autorizzano da soli (§2.10). Senza sessione si va al login, che poi riporta alla pagina richiesta.

### 2.2 Fonti
- **R-SRC-1**: dalla pagina Impostazioni si possono aggiungere, disattivare ed eliminare feed RSS e Atom.
- **R-SRC-3**: ogni tipo di fonte è un modulo che esporta `fetch(source) → item[]`. RSS è il primo; Bandcamp, Facebook e altri si aggiungono come nuovi moduli.
- **R-SRC-4**: il fetch avviene ogni 30 minuti (configurabile per fonte) con GET condizionale (`ETag` e `Last-Modified`). Gli articoli sono deduplicati per guid, o per URL normalizzato se il guid manca.
- **R-SRC-5**: per riassunto e chat l'LLM riceve l'URL e legge la pagina da solo (Claude con lo strumento WebFetch, unico strumento abilitato). Codex non può aprire un URL dato: quando è lui a rispondere, lavora sul testo del feed. Il server non estrae né salva il testo delle pagine.

### 2.3 Lista articoli
- **R-LIST-1**: la lista è in ordine cronologico inverso, senza divisione per giorno. Ogni card mostra fonte, tempo trascorso, stato del riassunto, titolo, miniatura dell'immagine (se presente e caricabile) e fino a 3 tag. In cima: quanti articoli ci sono e quando sono stati aggiornati i feed.
- **R-LIST-2**: azioni su una card:
  | Azione | Mobile | Desktop |
  |---|---|---|
  | Segna come letto | swipe a sinistra | pulsante ✓ sulla card, tasto `e` |
  | Riassumi (l'articolo resta dov'è) | swipe a destra | pulsante ✦ sulla card, tasto `s` |
  | Apri la pagina dell'articolo | tap sul titolo o sul badge "Riassunto" | click, tasto `Invio` |
  | Apri l'originale in una nuova scheda | icona ↗ | icona ↗, tasto `o` |
  | Ascolta il riassunto (se c'è) | pulsante ▶ | pulsante ▶ |
  | Spostarsi tra le card | scroll | `j` / `k` |
  | Aggiornare i feed | pulsante ↻ | pulsante ↻, `r` |

  Aprire l'originale non segna l'articolo come letto. Durante lo swipe, sotto la card compare l'azione, piena quando rilasciando parte.
- **R-LIST-3**: per alcuni secondi dopo un'azione compare un pulsante "Annulla" (su desktop anche il tasto `u`).
- **R-LIST-4**: due liste, da leggere e letti. Si filtrano per tag (tap sul tag) e per fonte (tap sulla fonte, o dalla pagina Impostazioni); i filtri attivi compaiono in cima e si tolgono con ✕. Non c'è ricerca.
- **R-LIST-5**: ↻ scarica subito tutte le fonti attive e ricarica la lista; "Carica altri" in fondo.
- **R-LIST-6**: navigazione: su mobile una barra in basso (Da leggere, Letti, Recap), su desktop le stesse voci nell'intestazione. Tema e Impostazioni (fonti, assistenti MCP, uscita) sono icone in alto a destra.

### 2.4 Pagina dell'articolo
- **R-ART-1**: `/articles/[id]`, raggiungibile dalle card, con `Invio` e dal recap. Mostra, nell'ordine: fonte e data, immagine, titolo, tag, estratto del feed, i pulsanti "Segna come letto" e "Apri l'originale", il riassunto (con "Crea riassunto" se manca, "Ascolta" in cima se c'è) e le domande. Non mostra il testo completo.

### 2.5 Tag (LLM)
- **R-CAT-1**: ogni nuovo articolo riceve da 1 a 5 tag in minuscolo: prima uno ampio per il tema (es. `letteratura`), poi quelli specifici.
- **R-CAT-2**: i tag sono dinamici. Modello "fast", lotti da 15, solo titolo, fonte ed estratto di 500 caratteri. L'LLM riceve i 120 tag più usati e li riusa quando indicano la stessa cosa. I tag non si modificano a mano.

### 2.6 Riassunto e Q&A (LLM)
- **R-SUM-1**: l'azione "Riassumi" (swipe a destra) crea un job di riassunto e non cambia lo stato dell'articolo: resta tra i da leggere, con il badge del riassunto. All'avvio vengono riaccodati i riassunti rimasti in attesa. Il riassunto serve a decidere se leggere l'articolo, con un tono da amico che te lo racconta. È un JSON in italiano, `{ tldr, points[], moral, verdict }`: vale la pena leggerlo, di cosa parla, concetti chiave, morale. Viene mostrato come testo e lista, senza markdown da interpretare. "↻ Rifai" lo riscrive. Sotto il riassunto ci sono i token usati: in ingresso, di cui dalla cache, e in uscita. Sono la somma di tutti i modelli coinvolti, compreso quello che WebFetch usa per leggere la pagina. Per Claude c'è anche il costo equivalente a prezzi API.
- **R-SUM-2**: stati del job: `queued → running → done | failed`, con fino a 3 tentativi. La UI mostra lo stato.
- **R-SUM-3**: "Chiedi" apre una chat sull'articolo. Ogni domanda invia all'LLM il testo dell'articolo, il riassunto e lo storico della chat, che viene salvato.
- **R-SUM-4**: le risposte si possono leggere o ascoltare.

### 2.7 Daily recap
- **R-REC-1**: ogni giorno all'ora configurata (default 21:00, Europe/Rome) viene generato il recap del giorno solare. Comprende tutti gli articoli arrivati dalle 00:00, in qualunque stato (da leggere o letti). Gli articoli arrivati dopo la generazione finiscono nel recap del giorno dopo solo se si rigenera a mano.
- **R-REC-2**: il recap è in italiano e contiene un testo narrativo per temi e una selezione di 3–7 articoli degni di nota, ognuno con il motivo della scelta e un link alla card.
- **R-REC-3**: i recap passati restano consultabili. C'è al massimo un recap per data, che si può rigenerare a mano.
- **R-REC-4**: il recap si può leggere o ascoltare.

### 2.8 Ascolto (TTS)

- **R-TTS-1**: la lettura usa Phonon 40m italiano (voce Giulia), eseguito nel browser con `phonon-tts`: su GPU con WebGPU, altrimenti su CPU. L'audio viene riprodotto mentre è generato, quindi parte subito. Controlli: ascolta, pausa, stop. Il lettore è unico per tutta l'app: la lettura continua cambiando pagina, e una barra in basso mostra cosa si sta ascoltando, con pausa, stop e il link alla pagina di origine. La pagina `/voice` serve a provare un testo qualsiasi e misurarne la velocità.
- **R-TTS-2**: i file del modello (75 MB, licenza CC BY-NC 4.0, repository ad accesso controllato) vengono scaricati dal server all'avvio, con `HF_TOKEN`, in `phonon/` accanto al database. La route `/voice/[file]`, dietro login, li serve al browser, che li tiene nella Cache API. La voce Giulia viene dal catalogo `gradium/phonon-voices` (Apache 2.0).
- **R-TTS-3**: niente isolamento cross-origin: con COEP Chrome blocca il worker, perché i file statici non hanno l'header. Senza isolamento la CPU usa un solo thread. Misure sul Mac: 31× il tempo reale con WebGPU, 5,6× su CPU.
- **R-TTS-4**: prima della lettura, "1.0" diventa "1 punto 0", perché la voce spezza le frasi su ogni punto (`src/lib/speech.ts`).

### 2.10 Accesso dagli assistenti (MCP)

- **R-MCP-1**: `/mcp` è un server MCP (Streamable HTTP, SDK `@modelcontextprotocol/server` v2, senza stato: un server nuovo per ogni richiesta). Strumenti: `list_articles` (filtri per stato, testo, tag, fonte, date, con o senza riassunto), `get_article` (per id, link Metafeed o URL originale: testo del feed, riassunto, domande), `list_sources`, `list_tags`, `get_recap`, `request_summary`, `set_status`. I testi dei feed sono dichiarati come dati, non istruzioni.
- **R-MCP-2**: autorizzazione OAuth 2.1 scritta a mano (`src/lib/server/oauth.ts`), per un solo utente: discovery (`/.well-known/oauth-protected-resource`, `/.well-known/oauth-authorization-server`), registrazione dinamica dei client, codice di autorizzazione con PKCE S256, refresh token ruotati a ogni uso. Token opachi, salvati solo come hash SHA-256: accesso 1 ora, refresh 90 giorni.
- **R-MCP-3**: la pagina `/oauth/authorize` richiede il login di Metafeed (poi torna lì) e chiede di consentire o rifiutare. Le Impostazioni mostrano l'indirizzo MCP e gli assistenti collegati, ciascuno con "Scollega", che cancella i suoi token.
- **R-MCP-4**: il controllo CSRF di SvelteKit è spento (`csrf.trustedOrigins: ['*']`) e rifatto identico in `hooks.server.ts`, escludendo `/oauth/token` e `/oauth/register`, che ricevono POST da server a server senza `Origin`.

### 2.9 PWA
- **R-PWA-1**: l'app ha un `manifest.webmanifest` scritto a mano, le icone e il service worker nativo di SvelteKit (`src/service-worker.ts`). Si installa da Chrome Android con "Installa app".
- **R-PWA-2** (dopo l'MVP): consultazione offline degli articoli già aperti.

## 3. Requisiti non funzionali
- Il carico è di un solo utente, con circa 150 articoli al giorno. Con lotti da 15 l'assegnazione dei tag richiede circa 10 chiamate LLM al giorno, più i riassunti e il recap: un uso ampiamente dentro la quota degli abbonamenti.
- Tutti i testi generati (riassunti, risposte, recap) sono in italiano, qualunque sia la lingua dell'originale.
- La UI è responsive. Su mobile c'è una colonna a tutta larghezza con i gesti touch. Su desktop c'è una colonna centrata (larghezza massima circa 760 px), con pulsanti visibili al passaggio del mouse e scorciatoie da tastiera, mostrate con il tasto `?`.
- Le azioni sulla lista aggiornano subito la UI e chiamano il server in background.
- Gli articoli letti più vecchi di N giorni (default 90) vengono eliminati. Quelli da leggere si tengono.
- Il database viene salvato ogni notte fuori dal VPS.
- **Sicurezza LLM**: il testo degli articoli non è affidabile e può contenere prompt injection. Per questo le CLI girano senza tool (niente shell, file o web), in una directory di lavoro vuota, e il loro output viene controllato a mano: JSON con `JSON.parse` e verifica dei campi attesi.

## 4. Architettura

```
┌──────────── container "metafeed" (Kamal) ─────────────┐
│ SvelteKit (adapter-node)                               │
│  ├─ UI (Svelte 5, CSS nei componenti)                  │
│  ├─ API (+server.ts / form actions)                    │
│  └─ Worker nello stesso processo (setInterval)         │
│       ├─ ogni minuto: feed da aggiornare, recap, pulizia│
│       └─ coda job su SQLite → llm.ts                   │
│              ├─ claude  (`claude -p`)                  │
│              └─ codex   (`codex exec`)                 │
│ SQLite (node:sqlite, WAL) su volume /data              │
└────────────────────────────────────────────────────────┘
```

### 4.1 Provider LLM
Un solo modulo `llm.ts` con una funzione:
```ts
ask(provider: 'claude' | 'codex', prompt: string): Promise<string>
```
Lancia la CLI con `child_process.execFile`, passa il prompt su stdin e restituisce il testo. Se serve JSON, lo chiede il prompt e il chiamante fa `JSON.parse`.
- **Claude**: `claude -p --output-format json --model <m>` con i tool disabilitati. Si autentica con `CLAUDE_CODE_OAUTH_TOKEN`, generato una volta con `claude setup-token`.
- **Codex**: `codex exec` in modalità non interattiva e sandbox read-only. Le credenziali (`~/.codex`) stanno in un volume persistente, con login eseguito una volta dentro il container.
- Il provider si sceglie con una variabile d'ambiente (`LLM_PROVIDER`). Se il primo fallisce si prova l'altro. Gira un job alla volta, con timeout di 120 s.
- Le flag esatte delle CLI vanno verificate quando si implementano gli adapter, perché cambiano spesso: tenerle isolate nell'adapter.

### 4.2 Modello dati (SQLite)

Si usa `node:sqlite`, incluso in Node, con SQL scritto a mano. Le migrazioni sono i file `src/lib/server/migrations/NNN_*.sql`, applicati in ordine all'avvio e registrati con `PRAGMA user_version`. Prima del primo deploy le migrazioni del prototipo sono state riunite in `001_init.sql`; da qui in avanti si aggiungono solo file nuovi, senza modificare quelli già in produzione.

| Tabella | Campi principali |
|---|---|
| `sources` | id, type, url, title, enabled, etag, last_modified, last_fetched_at, error |
| `articles` | id, source_id, guid, url, title, author, published_at, content, image_url, status (`unread`/`read`), tagged_at, summary (JSON), summary_status, summary_error |
| `tags`, `article_tags` | id, name / article_id, tag_id, origin (`llm`/`user`) |
| `chat_messages` | id, article_id, role (`user`/`assistant`/`error`), content |
| `recaps` | date (YYYY-MM-DD), status, text, picks (JSON), speech, error |
| `jobs` | id, type, payload, status, attempts, run_after, locked_until, error |
| `oauth_clients`, `oauth_codes`, `oauth_tokens` | id, name, redirect_uris, authorized_at, last_used_at / hash, client_id, redirect_uri, challenge, expires_at / hash, kind (`access`/`refresh`), client_id, expires_at |

I job vengono presi in modo atomico (`UPDATE … WHERE status='queued' … RETURNING`). Così è sicuro anche nei secondi in cui, durante un deploy Kamal, due container sono attivi insieme. I job periodici sono idempotenti: il recap ha una chiave unica per data e il fetch usa la deduplica per guid.

## 5. Stack
| Area | Scelta |
|---|---|
| Runtime | Node 26, pnpm |
| Framework | SvelteKit + Svelte 5, `@sveltejs/adapter-node`, TypeScript |
| Stile | CSS semplice nei componenti `.svelte`, con variabili CSS globali |
| Database | `node:sqlite` (incluso in Node), SQL a mano |
| Feed | parser XML minimale; si valuta una piccola libreria solo se RSS e Atom reali lo richiedono |
| Lettura delle pagine | la fa l'LLM (WebFetch di Claude Code); il server non estrae testo |
| Scheduler | `setInterval` nel processo server |
| PWA | manifest a mano + `src/service-worker/` di SvelteKit |
| Voce | `phonon-tts` (Phonon 40m italiano, nel browser) |
| Gesti | Pointer Events a mano |
| Test | Vitest: logica pura (parser, date, query) e moduli server su un database SQLite in memoria (`.env.test`): OAuth, MCP, sessione, CSRF, articoli, fonti, riassunti, recap. Niente e2e per ora |
| Deploy | Docker + Kamal 2 da GitHub Actions a ogni push su `main`, registry GHCR |

## 6. Deploy con Kamal

Come in tens: il deploy parte da GitHub Actions (`.github/workflows/deploy.yml`) a ogni push su `main`, o a mano da Actions › Deploy Metafeed › Run workflow. Il workflow installa Kamal 2.12, compila l'immagine (amd64, nativa sul runner), la pubblica su GHCR con il `GITHUB_TOKEN` temporaneo e la avvia sul droplet DigitalOcean di tens, accanto a tens: kamal-proxy smista per dominio.

- **Immagine**: build multi-stage basata su `node:26-slim`, con le CLI `@anthropic-ai/claude-code` e `@openai/codex`. Gira come utente `node` (uid 1000) ed espone la porta 3000.
- **Configurazione**: `config/deploy.yml` è generico e legge tutto dall'ambiente del workflow. `.kamal/secrets` contiene solo riferimenti (`NOME=$NOME`); i valori sono segreti del repository.
- **Variabili del repository** (Settings › Secrets and variables › Actions):

  | Tipo | Nome | Valore |
  |---|---|---|
  | Variable | `METAFEED_HOST` | `metafeed.chielorenz.com` |
  | Variable | `METAFEED_DEPLOY_HOST` | IP del droplet |
  | Variable | `DEPLOY_SSH_KNOWN_HOSTS` | host key del droplet (`ssh-keygen -F <IP> \| sed '/^#/d; /^$/d'`) |
  | Variable | `METAFEED_DEPLOY_USER` | facoltativa, `root` se manca |
  | Secret | `DEPLOY_SSH_KEY` | chiave privata del CI (la stessa di tens va bene) |
  | Secret | `LOGIN_TOKEN` | token di login (`openssl rand -hex 16`) |
  | Secret | `SESSION_SECRET` | firma del cookie (`openssl rand -hex 32`, almeno 32 caratteri) |
  | Secret | `CLAUDE_CODE_OAUTH_TOKEN` | `claude setup-token` |
  | Secret | `HF_TOKEN` | token Hugging Face per il modello della voce |

- **Primo setup**:
  1. DNS: record A `metafeed` → IP del droplet su `chielorenz.com` (Namecheap);
  2. sul droplet: `install -d -o 1000 -g 1000 -m 0700 /var/lib/metafeed /var/lib/metafeed/data /var/lib/metafeed/codex`;
  3. repository GitHub con le variabili e i segreti qui sopra;
  4. push su `main`;
  5. facoltativo, per Codex, dal droplet: `docker exec -it $(docker ps -qf label=service=metafeed) codex login --device-auth`. Le credenziali restano nel volume `codex`.
- **Migrazioni**: vengono applicate all'avvio dell'app, prima di accettare richieste.
- **Da verificare al primo deploy**: il sandbox di Codex su Linux dentro Docker. Se non parte, si usa solo Claude (è il provider principale).
- **Backup**: l'app crea ogni giorno una copia del database in `/data/backups/` (sul droplet `/var/lib/metafeed/data/backups/`) e tiene le ultime 7. Copiarle fuori dal droplet (rclone, restic) è compito di un cron.

## 7. Roadmap
| Fase | Contenuto | Stato |
|---|---|---|
| 0 | Scaffold SvelteKit, Dockerfile, Kamal, `/up` | fatto (deploy non eseguito) |
| 1 | Login a token, gestione fonti, fetch RSS, lista con swipe, pulsanti e tastiera | fatto |
| 2 | Coda job, Claude e Codex, categorizzazione e tag, filtri, ricerca, gestione categorie | fatto |
| 3 | Estrazione del testo, riassunto, pagina dell'articolo con chat e TTS | fatto |
| 4 | Daily recap con storico | fatto |
| 5 | PWA, retention, backup | fatto |

### Limiti noti
- Pagine con paywall o generate in JavaScript non sono leggibili da WebFetch; il riassunto lo segnala.
- Il recap usa la data di arrivo degli articoli: il primo giorno contiene anche gli arretrati dei feed appena aggiunti.
- Lettura a schermo spento su Android: da verificare dopo il deploy. Se Chrome sospende la pagina, si passa alla generazione sul server con lo stesso modello.
- La voce conosce solo l'italiano. Riassunti e recap hanno quindi un testo `speech`, scritto dall'LLM con le parole inglesi trascritte all'italiana (regole in `src/lib/server/speech.ts`). Costa circa il 40% di token in uscita in più. Le risposte della chat non ce l'hanno: lì si corregge solo il punto nei numeri.
- Un articolo letto eliminato dalla retention ricompare se il feed lo contiene ancora (raro dopo 90 giorni).

## 8. Decisioni prese
1. Lingua: riassunti, risposte e recap sempre in italiano.
2. Volume: circa 150 articoli al giorno.
3. Solo tag (niente categorie), creati dall'LLM e non modificabili a mano.
4. Recap: tutti gli articoli del giorno solare, in qualunque stato.
5. VPS amd64, dominio `metafeed.chielorenz.com`.

## 9. Prerequisiti per la fase 0
- Il record DNS A di `metafeed.chielorenz.com` deve puntare all'IP del VPS, che serve a Let's Encrypt per il certificato.
- Sul VPS serve accesso SSH con chiave, da un utente con Docker o da root.
- Sul Mac servono Node 26 (già installato) e Docker Desktop. Kamal gira in un container, quindi Ruby non serve. La chiave SSH del VPS deve essere caricata nell'agent (`ssh-add`).
- Serve un token GitHub con permesso `write:packages` per pubblicare le immagini su GHCR.
- Kamal usa git per dare un nome alle versioni, quindi serve almeno un commit.
