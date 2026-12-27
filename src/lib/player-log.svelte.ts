// The player's log, to see what happens with the screen off: what started,
// ended, failed, and what the browser did to the page (hidden, frozen). Kept
// in the browser across reloads (the last ENTRIES), shown on /voice.

export type LogEntry = { at: string; event: string; hidden: boolean };

const STORAGE_KEY = 'metafeed.playerLog';
const ENTRIES = 300;

function load(): LogEntry[] {
	try {
		const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
		return Array.isArray(saved) ? saved : [];
	} catch {
		return [];
	}
}

class PlayerLog {
	entries = $state<LogEntry[]>(typeof window === 'undefined' ? [] : load());

	add(event: string) {
		if (typeof window === 'undefined') return;
		const entry = { at: new Date().toISOString(), event, hidden: document.visibilityState === 'hidden' };
		this.entries = [...this.entries, entry].slice(-ENTRIES);
		try {
			localStorage.setItem(STORAGE_KEY, JSON.stringify(this.entries));
		} catch {
			// Full or private mode: kept in memory only.
		}
	}

	clear() {
		this.entries = [];
		try {
			localStorage.removeItem(STORAGE_KEY);
		} catch {
			// nothing to do
		}
	}

	/** One line per entry: "16:42:05.123 [nascosta] event". */
	text() {
		return this.entries
			.map((e) => `${e.at.slice(11, 23)} ${e.hidden ? '[nascosta] ' : ''}${e.event}`)
			.join('\n');
	}
}

export const playerLog = new PlayerLog();

// What the browser does to the page: the likely culprits with the screen off.
if (typeof window !== 'undefined') {
	document.addEventListener('visibilitychange', () => playerLog.add(`pagina ${document.visibilityState}`));
	document.addEventListener('freeze', () => playerLog.add('pagina congelata (freeze)'));
	document.addEventListener('resume', () => playerLog.add('pagina ripresa (resume)'));
	window.addEventListener('pagehide', () => playerLog.add('pagehide'));
}
