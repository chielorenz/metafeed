import { existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { DATABASE_PATH, RETENTION_DAYS } from '$app/env/private';
import { localDate } from '../dates.js';
import { getDb } from './db.js';

const BACKUPS_KEPT = 7;

// Articles published before this are not kept (ISO date).
export function retentionCutoff(now = Date.now()) {
	return new Date(now - Number(RETENTION_DAYS) * 86_400_000).toISOString();
}

// Deletes read articles older than RETENTION_DAYS; unread ones are kept.
export function deleteOldArticles() {
	const db = getDb();
	const cutoff = retentionCutoff();
	const { changes } = db
		.prepare(`DELETE FROM articles WHERE status = 'read' AND published_at < ?`)
		.run(cutoff);
	db.exec('DELETE FROM tags WHERE id NOT IN (SELECT tag_id FROM article_tags)');
	if (changes) console.log(`retention: deleted ${changes} old read articles`);
}

// One copy of the database per day next to it, in backups/; the last 7 are kept.
// Copying them off the server is up to the host (e.g. rclone or restic).
export function backupDatabase() {
	const dir = join(dirname(DATABASE_PATH), 'backups');
	const file = join(dir, `metafeed-${localDate()}.db`);
	if (existsSync(file)) return;

	mkdirSync(dir, { recursive: true });
	getDb().prepare('VACUUM INTO ?').run(file);

	const old = readdirSync(dir)
		.filter((f) => /^metafeed-\d{4}-\d{2}-\d{2}\.db$/.test(f))
		.sort()
		.slice(0, -BACKUPS_KEPT);
	for (const f of old) rmSync(join(dir, f));
}
