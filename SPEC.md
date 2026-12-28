# Metafeed: specifiche tecniche

Stato: v1.0, tutte le fasi implementate (deploy non ancora eseguito). Il documento di partenza è il [README](README.md).

Principio guida: **tenerlo semplice**. Si usano poche dipendenze, CSS scritto a mano e SQL scritto a mano. Una libreria si aggiunge solo quando scriverlo a mano costerebbe davvero di più.

## 1. Obiettivo

Un lettore di notizie personale, per un solo utente, che funziona bene sia su desktop sia su Android, dove si installa come PWA. Raccoglie articoli da più fonti (all'inizio solo RSS). Un LLM riassume quelli per cui lo si chiede e produce un recap, che si può leggere o ascoltare.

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
- **R-SRC-5**: per il riassunto l'LLM riceve l'URL e legge la pagina da solo (Claude con lo strumento WebFetch, unico strumento abilitato). Codex non può aprire un URL dato: quando è lui a rispondere, lavora sul testo del feed. Il server non estrae né salva il testo delle pagine.

### 2.3 Lista articoli
- **R-LIST-1**: la lista è in ordine cronologico inverso, senza divisione per giorno. Ogni card mostra fonte, tempo trascorso (e ▶ se il riassunto c'è), titolo, estratto del feed (2 righe, assente se il feed ha solo un link come "Comments"), miniatura dell'immagine a destra (se presente e caricabile) e, nell'ultima riga, a sinistra le azioni (archivia, ✦ riassunto) e a destra dove leggerlo (💬 discussione, ↗ originale, 📖 la pagina dell'articolo in Metafeed) e "Condividi", che copia negli appunti l'indirizzo di quella pagina (da dare a un assistente collegato via MCP) e per un attimo diventa ✓. ✦ indica anche lo stato del riassunto: grigia se non è stato chiesto, viola con un anello che gira mentre è in corso, viola su fondo chiaro quando è pronto, rossa se è fallito; una volta chiesto, apre la sua pagina. In cima: i tab "In arrivo" e "Archiviati" e, a destra, l'icona dei filtri.
- **R-LIST-1b**: "letto" e "archiviato" sono due cose. Un articolo è **letto** quando lo si apre: titolo, icona della discussione, tasto `o`, pagina del riassunto, ascolto del riassunto, link nel recap. Resta in lista, attenuato. È **archiviato** quando lo si toglie dalla lista (swipe a sinistra, pulsante, `e`): passa tra gli Archiviati, letto o no.
- **R-LIST-2**: azioni su una card:
  | Azione | Mobile | Desktop |
  |---|---|---|
  | Archivia (o rimetti in lista) | swipe a sinistra, pulsante archivio | pulsante archivio, tasto `e` |
  | Riassumi (l'articolo resta dov'è) | swipe a destra, pulsante ✦ | pulsante ✦, tasto `s` |
  | Apri l'originale in una nuova scheda | tap sul titolo | click sul titolo |
  | Apri la discussione (Hacker News, Macchina Zero…) | icona 💬, se c'è | icona 💬, tasto `o` (l'originale se non c'è) |
  | Apri la pagina del riassunto | tap su ✦, se il riassunto è stato chiesto | click su ✦, tasto `Invio` |
  | Ascolta il riassunto (se c'è) | pulsante ▶ | pulsante ▶ |
  | Spostarsi tra le card | scroll | `j` / `k` |
  | Aggiornare i feed subito (il server lo fa ogni 30 minuti) | — | `r` |

  Aprire l'originale o la discussione segna l'articolo come letto (R-LIST-1b), senza toglierlo dalla lista. La discussione è il `<comments>` dell'RSS, solo se è una pagina diversa dall'articolo (WordPress vi mette il `#respond` dell'articolo stesso). Durante lo swipe, sotto la card compare l'azione, piena quando rilasciando parte.
- **R-LIST-3**: un articolo archiviato (o rimesso in lista dagli Archiviati) non sparisce: con lo swipe la card scorre fuori dallo schermo, veloce, e poi al posto della card resta una riga sottile, "Archiviato · titolo · Annulla", finché non si ricarica la lista o si cambia tab. Quelli archiviati uno dopo l'altro (vicini nella lista) stanno in un'unica riga, "N archiviati · titolo dell'ultimo · Annulla", sempre alta uguale: archiviandone 30 di fila la card successiva resta allo stesso posto. Annulla rimette in lista l'ultimo; toccando "N archiviati" la riga si apre e mostra le righe una per una, ognuna con il suo Annulla. Si può quindi annullare qualunque azione, non solo l'ultima. Il tasto `u` annulla l'ultima, e ripetuto le precedenti. Non ci sono toast.
- **R-LIST-4**: due liste, in arrivo (per data di pubblicazione) e archiviati (per data di archiviazione, gli ultimi in cima: uno archiviato per sbaglio si ritrova lì). L'icona dei filtri (o `/`) apre una riga sotto i tab con la ricerca (parole nel titolo, nel testo del feed e nel riassunto, mentre si scrive) e un menu con le fonti (anche toccando la fonte su una card o dalla pagina Impostazioni). Con un filtro attivo la riga resta aperta e l'icona diventa ✕, che li toglie tutti. I filtri restano cambiando tab.
- **R-LIST-5**: `r` scarica subito tutte le fonti attive e ricarica la lista; ricaricare la pagina mostra quanto il server ha già scaricato. In fondo la pagina successiva si carica da sola quando ci si avvicina (a una schermata dalla fine); "Carica altri" resta per riprovare dopo un errore.
- **R-LIST-6**: navigazione. Su desktop e mobile il titolo del Feed o del Recap è sulla stessa riga dell'icona di Metafeed a sinistra e dei comandi a destra. Nelle Impostazioni, l'ingranaggio evidenziato indica la sezione attiva. L'icona del tema precede quella delle Impostazioni. Ogni clic cambia tra chiaro e scuro e torna a seguire il sistema quando il nuovo tema coincide con quello del dispositivo. Su desktop i collegamenti a Feed e Recap sono nell'intestazione e `?` compare nel feed quando il dispositivo supporta il passaggio del puntatore. Su mobile Feed e Recap sono nella barra in basso, che arriva fino al bordo dello schermo (sotto la barra dei gesti di Android). Non c'è barra laterale. Le Impostazioni contengono le sezioni «Sorgenti», «MCP» e «Account».
- **R-LIST-7**: in In arrivo e Archiviati un riquadro mostra quanti riassunti pronti corrispondono alla scheda e ai filtri, contando anche le pagine non caricate. «Aggiungi alla coda» li accoda nell’ordine della lista, saltando quelli già in coda o in ascolto. Il lettore usa un’unica coda ordinabile, con i riassunti e i recap aggiunti esplicitamente.

### 2.4 Pagina dell'articolo
- **R-ART-1**: `/articles/[id]` è la pagina del riassunto: dalla lista ci si arriva da ✦ o con `Invio`, e dal recap. Aprirla segna l'articolo come letto. Mostra fonte, data, titolo ed estratto, con una miniatura a lato se disponibile. La riga dei comandi usa le icone del Feed con etichette: «Archivia» (o «Rimetti in lista») a sinistra, «Commenti» e «Originale» a destra. Quando manca un riassunto, «Riassumi» è accanto ad «Archivia». Durante la generazione la riga mostra lo stato della richiesta. Il riassunto pronto compare sotto i comandi con «Ascolta» e «Aggiungi alla coda». Non ci sono domande sull'articolo. Non mostra il testo completo.

### 2.5 Tag
- Non ci sono più (migrazione 002): non servivano. Al loro posto c'è la ricerca (R-LIST-4).

### 2.6 Riassunto e Q&A (LLM)
- **R-SUM-1**: l'azione "Riassumi" (swipe a destra) crea un job di riassunto e non cambia lo stato dell'articolo: resta in lista, e ✦ ne mostra lo stato. Quando è pronto, si può aggiungere alla coda singolarmente o insieme agli altri riassunti della lista (R-LIST-7). Il lettore attende un eventuale riassunto in coda ancora in preparazione («Preparo il testo…», fino a 10 minuti). All'avvio vengono riaccodati i riassunti rimasti in attesa. Il riassunto serve a decidere se leggere l'articolo, con un tono da amico che te lo racconta. È un JSON in italiano, `{ tldr, points[], moral, verdict }`: vale la pena leggerlo, di cosa parla, concetti chiave, morale. Viene mostrato come testo e lista, senza markdown da interpretare. "↻ Rifai" lo riscrive. I consumi dei riassunti e dei recap sono nelle Statistiche (R-STATS-1).
- **R-SUM-2**: stati del job: `queued → running → done | failed`, con fino a 3 tentativi. La UI mostra lo stato.
- **R-SUM-4**: le risposte si possono leggere o ascoltare.

### 2.7 Recap
- **R-REC-1**: c'è un solo recap, sempre quello attuale: un riassunto di **quello che resta da leggere**, cioè gli articoli in lista, mai aperti, arrivati nelle ultime 48 ore (al massimo 200). Non c'è storico.
- **R-REC-2**: è in italiano e contiene un testo narrativo per temi e una selezione di 3–7 articoli degni di nota, ognuno con il motivo della scelta.
- **R-REC-3**: si aggiorna da solo agli orari configurati (default 8:00, 12:00, 16:00, 20:00, Europe/Rome), ma solo se sono arrivati articoli da leggere che non copre ancora. ⟳ lo aggiorna subito. Durante l'aggiornamento resta visibile la versione precedente.
- **R-REC-4**: i pulsanti Ascolta e Aggiungi alla coda leggono il testo del recap. «Da non perdere» riusa le card del Feed e mostra il motivo della scelta. L’orario di aggiornamento è sotto il testo.

### 2.8 Ascolto (TTS)

- **R-TTS-1**: la lettura usa Phonon 40m italiano (voce Giulia), eseguito nel browser con `phonon-tts`: su GPU con WebGPU, altrimenti su CPU. Il testo è generato a pezzi di qualche frase (il primo breve, così parte presto; ognuno dei successivi al massimo una volta e mezza il precedente, così è pronto in tempo se la voce va almeno a 1,5× il tempo reale), compressi in MP3 e aggiunti man mano a un unico flusso continuo per tutta la sessione (Media Source Extensions), suonato da un solo elemento `<audio>`. Chrome Android zittisce l'audio che inizia a schermo spento, ma lascia continuare quello che sta già suonando: per questo il brano successivo in coda si aggiunge allo stesso flusso appena il corrente è scritto, e il lettore segue la posizione di ascolto per sapere quale brano suona; saltare (⏭, ⏮, un brano fatto partire) taglia la parte non ancora suonata e ci mette il nuovo brano, senza cambiare file. Si continua così a schermo spento, con i controlli nelle notifiche. Dove il flusso non è supportato (iPhone) i pezzi sono file WAV in fila. Mentre un brano suona si prepara il successivo in coda. La pagina `/voice` ha un registro degli eventi del lettore, per capire cosa succede a schermo spento. Accanto a un testo (recap, riassunto, risposta) ci sono due azioni sobrie, icona e testo in grigio che diventano viola quando attive: "▶ Ascolta" ("⏸ In ascolto") e "In coda"; sulle card le stesse icone, senza testo; gli altri controlli sono nella barra del lettore. Il lettore è unico per tutta l'app e funziona come un lettore musicale: un brano in ascolto, una coda di prossimi e la cronologia per tornare indietro. La lettura continua cambiando pagina; brano corrente, coda e cronologia restano anche ricaricando la pagina (salvati nel browser; il brano riparte da capo con ▶). Una barra in basso mostra cosa si ascolta, con ⏮ ▶/⏸ ⏭; il titolo del brano in ascolto apre la sua pagina e la freccia apre la coda subito sopra la barra. Quando si avvia un brano dalla coda, si evidenzia nella sua posizione. I brani in attesa si riordinano trascinando la maniglia ⠿ (o con ↑ ↓ da tastiera), si tolgono con ✕, sempre visibile (lo swipe a sinistra è una scorciatoia), si fanno partire subito toccandoli; il cestino ferma e svuota tutto. Sulle card con un riassunto pronto e accanto ad "Ascolta" nelle pagine c'è sempre "aggiungi alla coda", anche quando non suona niente: la barra compare con la coda e ▶ parte dal primo. Finito un testo parte il successivo; anche dalla schermata di blocco ci sono successivo e precedente. Il testo di un riassunto in coda si scarica quando tocca a lui, e partire lo segna come letto. La pagina `/voice` serve a provare un testo qualsiasi e misurarne la velocità.
- **R-TTS-2**: i file del modello (75 MB, licenza CC BY-NC 4.0, repository ad accesso controllato) vengono scaricati dal server all'avvio, con `HF_TOKEN`, in `phonon/` accanto al database. La route `/voice/[file]`, dietro login, li serve al browser, che li tiene nella Cache API. La voce Giulia viene dal catalogo `gradium/phonon-voices` (Apache 2.0).
- **R-TTS-3**: niente isolamento cross-origin: con COEP Chrome blocca il worker, perché i file statici non hanno l'header. Senza isolamento la CPU usa un solo thread. Misure sul Mac: 31× il tempo reale con WebGPU, 5,6× su CPU.
- **R-TTS-4**: prima della lettura, "1.0" diventa "1 punto 0", perché la voce spezza le frasi su ogni punto (`src/lib/speech.ts`).

### 2.10 Accesso dagli assistenti (MCP)

- **R-MCP-1**: `/mcp` è un server MCP (Streamable HTTP, SDK `@modelcontextprotocol/server` v2, senza stato: un server nuovo per ogni richiesta). Strumenti: `list_articles` (filtri per stato, letto o no, testo, fonte, date, con o senza riassunto), `get_article` (per id, link Metafeed o URL originale: testo del feed, riassunto), `list_sources`, `get_recap`, `request_summary`, `set_status`. I testi dei feed sono dichiarati come dati, non istruzioni.
- **R-MCP-2**: autorizzazione OAuth 2.1 scritta a mano (`src/lib/server/oauth.ts`), per un solo utente: discovery (`/.well-known/oauth-protected-resource`, `/.well-known/oauth-authorization-server`), registrazione dinamica dei client, codice di autorizzazione con PKCE S256, refresh token ruotati a ogni uso. Token opachi, salvati solo come hash SHA-256: accesso 1 ora, refresh 90 giorni.
- **R-MCP-3**: la pagina `/oauth/authorize` richiede il login di Metafeed (poi torna lì) e chiede di consentire o rifiutare. Le Impostazioni mostrano l'indirizzo MCP e gli assistenti collegati, ciascuno con "Scollega", che cancella i suoi token.
- **R-MCP-4**: il controllo CSRF di SvelteKit è spento (`csrf.trustedOrigins: ['*']`) e rifatto identico in `hooks.server.ts`, escludendo `/oauth/token` e `/oauth/register`, che ricevono POST da server a server senza `Origin`.

### 2.9 PWA
- **R-PWA-1**: l'app ha un `manifest.webmanifest` scritto a mano, le icone (il logo dell'intestazione, il segno RSS, in bianco su fondo viola; generate da `scripts/make-icons.ts`, con il disegno nel 60% centrale così vanno bene anche come icone "maskable" di Android) e il service worker nativo di SvelteKit (`src/service-worker.ts`). Si installa da Chrome Android con "Installa app".
- **R-PWA-2** (dopo l'MVP): consultazione offline degli articoli già aperti.

### 2.11 Statistiche

- **R-STATS-1**: Impostazioni collega a `/stats`, con i conteggi della lista, dell’archivio e delle sorgenti. I consumi dei riassunti e dei recap mostrano token in ingresso, dalla cache e in uscita, con una stima a prezzi API quando il fornitore la riporta. Il filtro dei 30 giorni esclude i riassunti precedenti alla rilevazione di cui non si conosce la data. Il totale storico dell’archivio parte dagli articoli già archiviati alla migrazione e considera la prima archiviazione di ogni articolo registrato.

## 3. Requisiti non funzionali
- Il carico è di un solo utente, con circa 150 articoli al giorno. Le chiamate LLM sono i riassunti chiesti e il recap, al massimo quattro volte al giorno e solo se ci sono articoli nuovi: un uso ampiamente dentro la quota degli abbonamenti.
- Tutti i testi generati (riassunti, risposte, recap) sono in italiano, qualunque sia la lingua dell'originale.
- La UI è responsive. Su mobile c'è una colonna a tutta larghezza con i gesti touch. Su desktop c'è una colonna centrata (larghezza massima circa 760 px), con scorciatoie da tastiera, mostrate con il tasto `?`. I pulsanti delle card sono sempre visibili, anche su mobile: gli swipe sono scorciatoie per le stesse azioni.
- Le azioni sulla lista aggiornano subito la UI e chiamano il server in background.
- Gli articoli archiviati da più di N giorni (default 90) vengono eliminati: conta la data di archiviazione, non di pubblicazione, così un articolo vecchio archiviato oggi resta quanto gli altri. Quelli in lista, letti o no, si tengono.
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
- **Claude**: `claude -p --output-format json --model <m>` con i tool disabilitati. C'è un solo modello per provider (`CLAUDE_MODEL`, default `sonnet`; `CODEX_MODEL`, vuoto per il default di Codex), usato per riassunti e recap. Si autentica con `CLAUDE_CODE_OAUTH_TOKEN`, generato una volta con `claude setup-token`.
- **Codex**: `codex exec` in modalità non interattiva e sandbox read-only. Le credenziali (`~/.codex`) stanno in un volume persistente, con login eseguito una volta dentro il container.
- Il provider si sceglie con una variabile d'ambiente (`LLM_PROVIDER`). Se il primo fallisce si prova l'altro. Gira un job alla volta, con timeout di 120 s.
- Le flag esatte delle CLI vanno verificate quando si implementano gli adapter, perché cambiano spesso: tenerle isolate nell'adapter.

### 4.2 Modello dati (SQLite)

Si usa `node:sqlite`, incluso in Node, con SQL scritto a mano. Le migrazioni sono i file `src/lib/server/migrations/NNN_*.sql`, applicati in ordine all'avvio e registrati con `PRAGMA user_version`. Prima del primo deploy le migrazioni del prototipo sono state riunite in `001_init.sql`, e quelle scritte dopo la 0.1.0 in `002_after_init.sql`. Da qui in avanti si aggiungono solo file nuovi, senza modificare quelli già in produzione.

| Tabella | Campi principali |
|---|---|
| `sources` | id, type, url, title, enabled, etag, last_modified, last_fetched_at, error |
| `articles` | id, source_id, guid, url, comments_url, title, author, published_at, content, image_url, status (`inbox`/`done`), read_at, archived_at, summary (JSON), summary_status, summary_error |
| `recap` | una sola riga: status, text, picks (JSON), speech, articles (JSON: gli id coperti), error, slot (l'ultimo orario considerato), generated_at |
| `jobs` | id, type, payload, status, attempts, run_after, locked_until, error |
| `oauth_clients`, `oauth_codes`, `oauth_tokens` | id, name, redirect_uris, authorized_at, last_used_at / hash, client_id, redirect_uri, challenge, expires_at / hash, kind (`access`/`refresh`), client_id, expires_at |

I job vengono presi in modo atomico (`UPDATE … WHERE status='queued' … RETURNING`). Così è sicuro anche nei secondi in cui, durante un deploy Kamal, due container sono attivi insieme. I job periodici sono idempotenti: il recap è uno solo e ricorda l'ultimo orario considerato, e il fetch usa la deduplica per guid.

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
| 3 | Estrazione del testo, riassunto, pagina dell'articolo e TTS | fatto |
| 4 | Recap (prima giornaliero con storico, ora unico e aggiornato più volte al giorno) | fatto |
| 5 | PWA, retention, backup | fatto |

### Limiti noti
- Pagine con paywall o generate in JavaScript non sono leggibili da WebFetch; il riassunto lo segnala.
- Lettura a schermo spento su Android: l'audio passa da un elemento `<audio>` con Media Session (Web Audio da solo veniva silenziato a schermo spento). Da verificare sul telefono. Se Chrome sospende comunque la generazione, si passa alla generazione sul server con lo stesso modello.
- La voce conosce solo l'italiano. I riassunti degli articoli hanno un testo `speech` scritto dall'LLM con le parole inglesi trascritte all'italiana (regole in `src/lib/server/speech.ts`). Il lettore usa il testo del recap così come appare nella pagina.
- Un articolo archiviato eliminato dalla retention ricompare se il feed lo contiene ancora (raro dopo 90 giorni).

## 8. Decisioni prese
1. Lingua: riassunti, risposte e recap sempre in italiano.
2. Volume: circa 150 articoli al giorno.
3. Niente categorie né tag: si cerca per testo e si filtra per fonte.
4. Recap: uno solo, su quello che resta da leggere (in lista, non letto, ultime 48 ore), aggiornato a orari fissi se c'è qualcosa di nuovo. Sostituisce il recap giornaliero con storico, che di mattina mostrava quello della sera prima e ripeteva articoli già letti o archiviati.
5. VPS amd64, dominio `metafeed.chielorenz.com`.

## 9. Prerequisiti per la fase 0
- Il record DNS A di `metafeed.chielorenz.com` deve puntare all'IP del VPS, che serve a Let's Encrypt per il certificato.
- Sul VPS serve accesso SSH con chiave, da un utente con Docker o da root.
- Sul Mac servono Node 26 (già installato) e Docker Desktop. Kamal gira in un container, quindi Ruby non serve. La chiave SSH del VPS deve essere caricata nell'agent (`ssh-add`).
- Serve un token GitHub con permesso `write:packages` per pubblicare le immagini su GHCR.
- Kamal usa git per dare un nome alle versioni, quindi serve almeno un commit.
