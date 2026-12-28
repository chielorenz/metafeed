// Feeds (sources): listing, adding, enabling and removing them.
import { getDb } from './db.js';
import { m } from '#lib/i18n/index.js';

type Source = {
	id: number;
	url: string;
	title: string | null;
	enabled: number;
	last_fetched_at: string | null;
	error: string | null;
	articles: number;
	unread: number;
};

export function listSources() {
	return getDb()
		.prepare(
			`SELECT s.id, s.url, s.title, s.enabled, s.last_fetched_at, s.error,
				(SELECT count(*) FROM articles a WHERE a.source_id = s.id) AS articles,
				(SELECT count(*) FROM articles a WHERE a.source_id = s.id AND a.status = 'inbox' AND a.read_at IS NULL) AS unread
			FROM sources s
			ORDER BY lower(coalesce(s.title, s.url))`
		)
		.all() as Source[];
}

// The sources to filter the list by, by name (disabled ones too: their
// articles are still there).
export function sourceOptions() {
	return getDb()
		.prepare('SELECT id, coalesce(title, url) AS name FROM sources ORDER BY lower(name)')
		.all() as { id: number; name: string }[];
}

// When the feeds were last fetched (the most recent of the enabled sources).
export function lastSync() {
	const row = getDb().prepare('SELECT max(last_fetched_at) AS at FROM sources WHERE enabled = 1').get() as {
		at: string | null;
	};
	return row.at;
}

/** A feed address as typed: the URL to add, or why it cannot be one. */
export function checkFeedUrl(text: string): { url: string } | { error: string } {
	let url: URL;
	try {
		url = new URL(text.trim());
	} catch {
		return { error: m.settings.invalidUrl };
	}
	if (url.protocol !== 'http:' && url.protocol !== 'https:') {
		return { error: m.settings.httpOnly };
	}
	return { url: url.href };
}

// Id of the new source, or null if the URL is already there.
export function addSource(url: string) {
	const { changes, lastInsertRowid } = getDb()
		.prepare('INSERT INTO sources (url) VALUES (?) ON CONFLICT (url) DO NOTHING')
		.run(url);
	return changes ? Number(lastInsertRowid) : null;
}

export function toggleSource(id: number) {
	getDb().prepare('UPDATE sources SET enabled = 1 - enabled WHERE id = ?').run(id);
}

// Its articles go with it.
export function deleteSource(id: number) {
	getDb().prepare('DELETE FROM sources WHERE id = ?').run(id);
}
