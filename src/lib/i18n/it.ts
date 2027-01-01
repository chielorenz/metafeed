// Italiano.
import { count } from '../text.js';
import type { Messages } from './en.js';

export const it: Messages = {
	name: 'Italian',
	locale: 'it-IT',
	// Gated model (CC BY-NC 4.0): it needs HF_TOKEN. The voice is Giulia.
	voice: {
		model: 'gradium/phonon-40m-it',
		url: 'https://huggingface.co/gradium/phonon-voices/resolve/main/voices/63hMklyfBFgOe0Im.safetensors'
	},
	point: 'punto',
	takeaway: 'In sintesi',
	respelling: 'runtime → ràntaim, build → bild, benchmark → bènchmark, garbage collector → gàrbegg collèctor, parser → pàrser, deploy → diplòi, framework → fréimuork, machine learning → mascìn lèrning, open source → òpen sors, software → sòftuer, browser → bràuser, GitHub → ghìtab, Kubernetes → kubernètis. Words an Italian already reads right stay as they are (film, sport, bar, web, computer)',

	dates: {
		now: 'ora',
		yesterday: 'ieri',
		at: (time: string) => `alle ${time}`,
		dayAt: (day: string, time: string) => `${day} alle ${time}`
	},

	nav: {
		recap: 'Riepilogo',
		queue: 'Coda',
		settings: 'Impostazioni',
		sections: 'Sezioni',
		shortcuts: 'Scorciatoie (?)',
		darkTheme: 'Tema scuro',
		toLight: 'Passa al tema chiaro',
		toDark: 'Passa al tema scuro'
	},

	shortcuts: {
		title: 'Scorciatoie',
		label: 'Scorciatoie da tastiera',
		close: 'Chiudi',
		enter: 'Invio',
		keys: {
			move: 'Articolo successivo / precedente',
			open: "Apri la discussione (o l'originale)",
			page: "Apri la pagina dell'articolo (il riassunto)",
			archive: 'Archivia / rimetti nel feed',
			summarize: 'Riassumi e aggiungi alla coda quando è pronto',
			undo: "Annulla l'ultima (di nuovo: la precedente)",
			search: 'Cerca',
			refresh: 'Aggiorna i feed',
			help: 'Mostra questo aiuto'
		}
	},

	login: {
		token: 'Token di accesso',
		submit: 'Entra',
		tooMany: 'Troppi tentativi, riprova tra un minuto.',
		invalid: 'Token non valido.'
	},

	card: {
		archive: 'Archivia',
		unarchive: 'Rimetti nel feed',
		summarize: 'Riassumi',
		summaryPending: 'Riassunto in corso',
		summaryDone: 'Riassunto pronto',
		summaryFailed: 'riassunto non riuscito',
		onlySource: 'Solo questa fonte',
		showLess: 'Mostra meno',
		showAll: 'Mostra tutto',
		openInApp: 'Apri in Metafeed',
		discussion: 'Apri la discussione',
		comments: 'Commenti',
		original: 'Originale',
		openOriginal: "Apri l'originale",
		share: 'Condividi (copia il link della pagina)',
		copied: 'Link copiato'
	},


	feed: {
		noReadySummaries: 'Nessun articolo con un riassunto pronto.',
		inbox: 'Feed',
		archivedTab: 'Archiviati',
		status: 'Liste',
		clearFilters: 'Togli i filtri',
		filter: 'Cerca e filtra (/)',
		search: 'Cerca',
		source: 'Fonte',
		allSources: 'Tutte le fonti',
		noSources: 'Nessuna fonte.',
		addFeed: 'Aggiungi un feed',
		toStart: 'per iniziare.',
		noResults: 'Nessun articolo trovato.',
		emptyInbox: 'Niente di nuovo: hai visto tutto.',
		emptyArchive: 'Nessun articolo archiviato.',
		movedOut: (n: number) => count(n, 'archiviato', 'archiviati'),
		movedBack: (n: number) => count(n, 'rimesso nel feed', 'rimessi nel feed'),
		moved: (n: number) => count(n, 'spostato', 'spostati'),
		archivedOne: 'Archiviato',
		recapRemoved: 'Tolto',
		movedBackOne: 'Rimesso nel feed',
		showThem: 'Mostrali',
		groupThem: 'Raggruppali',
		undo: 'Annulla',
		undoLast: "Annulla l'ultimo",
		loading: 'Carico…',
		loadMore: 'Carica altri',
		saveFailed: 'Salvataggio non riuscito, riprova.',
		loadFailed: 'Caricamento non riuscito, riprova.',
		refreshFailed: 'Aggiornamento non riuscito, riprova.'
	},


	article: {
		inProgress: 'Riassunto in corso…',
		retry: 'Riprova',
		summary: 'Riassunto',
		keyIdeas: 'Concetti chiave',
		takeaway: 'In sintesi',
		failed: 'Riassunto non riuscito',
		notFound: 'Articolo non trovato',
		invalidStatus: 'Stato non valido',
		noSummary: 'Nessun riassunto'
	},

	recap: {
		markSeen: 'Segna come letto',
		markUnread: 'Segna come non letto',
		seen: 'Letto',
		intro: 'Un riepilogo degli articoli ancora da leggere.',
		prepare: 'Prepara il riepilogo',
		preparing: (n: number) => `Preparo il riepilogo di ${count(n, 'articolo', 'articoli')} da leggere…`,
		refresh: 'Aggiorna il riepilogo',
		refreshing: 'Aggiorno il riepilogo…',
		failed: (error: string) => `Aggiornamento non riuscito: ${error}`,
		text: 'Testo del riepilogo',
		updated: (time: string) => `Aggiornato ${time}`,
		picks: 'Da non perdere',
		changeFailed: 'Modifica non riuscita, riprova.',
		none: 'Nessun riepilogo per ora',
		empty: 'Niente da leggere: sei in pari.'
	},

	player: {
		queueComplete: 'Coda completata',
		replayQueue: 'Riascolta',
		closeQueue: 'Chiudi la coda',
		listen: 'Ascolta',
		pause: 'Pausa',
		resume: 'Riprendi',
		addToQueue: 'Aggiungi alla coda',
		inQueue: 'In coda',
		listenAgain: 'Riascolta',
		emptyQueue: 'La coda è vuota.',
		player: 'Lettore',
		openQueue: 'Apri la coda',
		previous: 'Precedente',
		next: 'Successivo',
		drag: 'Trascina per spostare (o ↑ ↓)',
		playFromHere: 'Ascolta da qui',
		preparingText: 'Preparo il testo…',
		preparingVoice: 'Preparo la voce…',
		downloading: (percent: number) => `Scarico la voce… ${percent}%`,
		failed: (error: string) => `Lettura non riuscita: ${error}`,
		stillWriting: 'Il riassunto è ancora in preparazione',
		unavailable: 'Riassunto non disponibile',
		noVoice: 'Il modello della voce non è ancora disponibile sul server',
		remove: 'Togli',
		removeFromQueue: 'Togli dalla coda',
		progress: 'Avanzamento della riproduzione',
	},


	settings: {
		title: 'Impostazioni',
		sources: 'Sorgenti',
		refreshAll: 'Aggiorna tutte',
		feedAddress: 'Indirizzo del feed',
		feedPlaceholder: 'Indirizzo del feed RSS o Atom',
		add: 'Aggiungi',
		articles: (n: number) => count(n, 'articolo', 'articoli'),
		paused: 'disattivata',
		updated: (ago: string) => `aggiornata ${ago}`,
		neverUpdated: 'mai aggiornata',
		lastFailed: 'Ultimo aggiornamento non riuscito',
		pause: 'Disattiva',
		resume: 'Attiva',
		confirmDelete: 'Eliminare il feed e tutti i suoi articoli?',
		delete: 'Elimina',
		noFeeds: 'Nessun feed: aggiungine uno con il suo indirizzo.',
		mcpHint: 'Aggiungi questo indirizzo come server MCP (connettore) nel tuo assistente.',
		copy: 'Copia',
		copied: 'Copiato',
		localOnly: 'Questo indirizzo è accessibile solo da questo dispositivo.',
		connected: (ago: string) => `collegato ${ago}`,
		used: (ago: string) => `usato ${ago}`,
		confirmDisconnect: (name: string) => `Scollegare ${name} da Metafeed?`,
		disconnect: 'Scollega',
		disconnectName: (name: string) => `Scollega ${name}`,
		statistics: 'Statistiche',
		statsHint: 'Letture, archivio e consumi IA.',
		openStats: 'Apri statistiche',
		account: 'Account',
		logout: 'Esci',
		duplicate: 'Questo feed è già presente.',
		invalidUrl: 'URL non valido.',
		httpOnly: "L'URL deve iniziare con http:// o https://."
	},

	stats: {
		title: 'Statistiche',
		reading: 'Lettura',
		summaries: 'Riassunti',
		recap: 'Riepilogo',
		toRead: 'Da leggere',
		archived: 'In archivio',
		archivedTotal: 'Archiviati nel tempo',
		totalNote: (date: string) => `Il totale storico include l’archivio al ${date} e le prime archiviazioni successive.`,
		stored: 'Articoli presenti',
		inList: 'In lista',
		read: 'Letti',
		summarized: 'Con riassunto',
		usage: 'Consumo IA',
		period: 'Periodo del consumo IA',
		allTime: 'Tutto',
		last30: 'Ultimi 30 giorni',
		measure: 'Misura',
		answers: 'Risposte conteggiate',
		tokens: 'Token totali',
		input: 'In ingresso',
		cached: 'Di cui da cache',
		output: 'In uscita',
		estimate: 'Stima a prezzi API',
		noUsage: 'Nessun consumo registrato per questo periodo.',
		recapSince: (date: string) => `Lo storico dei riepiloghi parte dal ${date}.`,
		olderSummaries: 'I riassunti precedenti con dati disponibili compaiono solo in «Tutto».',
		estimateNote: 'La stima include solo le risposte per cui il fornitore riporta un prezzo API.',
		sources: 'Sorgenti',
		source: 'Sorgente',
		articles: 'Articoli',
		paused: 'Disattivata',
		noSources: 'Nessuna sorgente configurata.'
	},

	oauth: {
		title: 'Collega un assistente',
		invalid: 'Collegamento non valido',
		retry: 'Riprova dall’assistente.',
		connect: 'Collegare',
		toMetafeed: 'a Metafeed?',
		explain:
			'Potrà leggere i tuoi feed, gli articoli, i riassunti e i riepiloghi, chiedere nuovi riassunti e archiviare gli articoli. Puoi scollegarlo quando vuoi dalle Impostazioni.',
		back: 'Tornerai a',
		deny: 'Rifiuta',
		allow: 'Consenti',
		assistant: 'Assistente',
		unknownClient: 'Assistente sconosciuto: ricollegalo dall’assistente.',
		badRedirect: 'Indirizzo di ritorno non registrato.',
		unsupported: 'Richiesta non supportata.',
		noPkce: 'Manca PKCE (S256).'
	},

	errors: {
		feedTooLarge: 'Feed troppo grande',
		notAFeed: 'Il contenuto non è un feed RSS o Atom.',
		untitled: '(senza titolo)'
	}
};
