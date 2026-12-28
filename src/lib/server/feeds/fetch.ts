import { getDb } from '../db.js';
import { retentionCutoff } from '../maintenance.js';
import { parseFeed } from './parse.js';
import { m } from '#lib/i18n/index.js';

type SourceRow = {
	id: number;
	url: string;
	etag: string | null;
	last_modified: string | null;
};

const TIMEOUT = 20_000;
const REFRESH_EVERY_MINUTES = 30;
// Real feeds are well under this; a bigger body (a wrong URL, a hostile
// server) would only fill memory and slow the regex parser.
const MAX_BYTES = 10 * 1024 * 1024;

// The body as text, refusing it past MAX_BYTES without reading it all.
async function readCapped(response: Response) {
	if (Number(response.headers.get('content-length')) > MAX_BYTES) throw new Error(m.errors.feedTooLarge);
	if (!response.body) return '';
	const chunks: Uint8Array[] = [];
	let size = 0;
	for await (const chunk of response.body) {
		size += chunk.byteLength;
		if (size > MAX_BYTES) throw new Error(m.errors.feedTooLarge);
		chunks.push(chunk);
	}
	return new TextDecoder().decode(Buffer.concat(chunks));
}

// Downloads one source and stores its new articles. Returns how many were added.
async function fetchSource(source: SourceRow) {
	const db = getDb();
	const now = new Date().toISOString();

	try {
		const headers: Record<string, string> = {
			'user-agent': 'Metafeed/1.0 (RSS reader)',
			accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml, */*'
		};
		if (source.etag) headers['if-none-match'] = source.etag;
		if (source.last_modified) headers['if-modified-since'] = source.last_modified;

		const response = await fetch(source.url, { headers, signal: AbortSignal.timeout(TIMEOUT) });

		if (response.status === 304) {
			db.prepare('UPDATE sources SET last_fetched_at = ?, error = NULL WHERE id = ?').run(now, source.id);
			return 0;
		}
		if (!response.ok) throw new Error(`HTTP ${response.status}`);

		const feed = parseFeed(await readCapped(response), response.url || source.url);

		const insert = db.prepare(
			`INSERT INTO articles (source_id, guid, url, comments_url, title, author, published_at, content, image_url)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
			ON CONFLICT (source_id, guid) DO NOTHING`
		);
		// Articles stored before comments_url existed get it when the feed lists them again.
		const setComments = db.prepare(
			'UPDATE articles SET comments_url = ? WHERE source_id = ? AND guid = ? AND comments_url IS NULL'
		);
		// Items older than the retention period are skipped: otherwise a feed with
		// a long history would bring back every day the read articles just deleted.
		const cutoff = retentionCutoff();
		let added = 0;
		db.exec('BEGIN');
		try {
			for (const item of feed.items) {
				if (item.publishedAt && item.publishedAt < cutoff) continue;
				added += Number(
					insert.run(
						source.id,
						item.guid,
						item.url,
						item.commentsUrl,
						item.title,
						item.author,
						item.publishedAt ?? now,
						item.content,
						item.imageUrl
					).changes
				);
				if (item.commentsUrl) setComments.run(item.commentsUrl, source.id, item.guid);
			}
			db.prepare(
				`UPDATE sources
				SET title = coalesce(title, ?), etag = ?, last_modified = ?, last_fetched_at = ?, error = NULL
				WHERE id = ?`
			).run(
				feed.title,
				response.headers.get('etag'),
				response.headers.get('last-modified'),
				now,
				source.id
			);
			db.exec('COMMIT');
		} catch (error) {
			db.exec('ROLLBACK');
			throw error;
		}
		return added;
	} catch (error) {
		const message = error instanceof Error ? error.message : String(error);
		db.prepare('UPDATE sources SET last_fetched_at = ?, error = ? WHERE id = ?').run(now, message, source.id);
		console.error(`feed ${source.url}: ${message}`);
		return 0;
	}
}

const SELECT = 'SELECT id, url, etag, last_modified FROM sources WHERE enabled = 1';

export async function fetchSourceById(id: number) {
	const source = getDb().prepare(`${SELECT} AND id = ?`).get(id) as SourceRow | undefined;
	return source ? await fetchSource(source) : 0;
}

let running = false;

// Fetches the enabled sources, one at a time. With `all` false only those not
// fetched in the last REFRESH_EVERY_MINUTES minutes.
export async function fetchDue(all = false) {
	if (running) return;
	running = true;
	try {
		const cutoff = new Date(Date.now() - REFRESH_EVERY_MINUTES * 60_000).toISOString();
		const sources = getDb()
			.prepare(`${SELECT} ${all ? '' : 'AND (last_fetched_at IS NULL OR last_fetched_at < ?)'}`)
			.all(...(all ? [] : [cutoff])) as SourceRow[];
		for (const source of sources) await fetchSource(source);
	} finally {
		running = false;
	}
}
