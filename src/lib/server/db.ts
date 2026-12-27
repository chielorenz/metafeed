import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { DATABASE_PATH } from '$app/env/private';

// Migrations are applied in file-name order; PRAGMA user_version stores how many ran.
const migrations = Object.entries(
	import.meta.glob<string>('./migrations/*.sql', { query: '?raw', import: 'default', eager: true })
)
	.sort(([a], [b]) => a.localeCompare(b))
	.map(([, sql]) => sql);

/** SQL for "now", in the format the app stores times in (ISO, UTC). */
export const NOW = "strftime('%Y-%m-%dT%H:%M:%fZ', 'now')";

/** `?, ?, ?` for an IN list of `n` values. */
export const placeholders = (n: number) => Array(n).fill('?').join(', ');

let db: DatabaseSync | undefined;

export function getDb() {
	if (db) return db;

	mkdirSync(dirname(DATABASE_PATH), { recursive: true });
	db = new DatabaseSync(DATABASE_PATH);
	db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');

	// Foreign keys are off while migrating, so a table can be rebuilt (create,
	// copy, drop, rename) without cascading deletes; they are checked before
	// committing. The pragma has no effect inside a transaction, hence outside.
	const { user_version } = db.prepare('PRAGMA user_version').get() as { user_version: number };
	if (user_version > migrations.length) {
		throw new Error(`Database at version ${user_version}, but the app knows ${migrations.length} migrations`);
	}
	if (user_version < migrations.length) db.exec('PRAGMA foreign_keys = OFF');
	for (let i = user_version; i < migrations.length; i++) {
		db.exec('BEGIN');
		try {
			db.exec(migrations[i]);
			const broken = db.prepare('PRAGMA foreign_key_check').all();
			if (broken.length) throw new Error(`migration ${i + 1}: ${broken.length} broken foreign keys`);
			db.exec(`PRAGMA user_version = ${i + 1}`);
			db.exec('COMMIT');
		} catch (error) {
			db.exec('ROLLBACK');
			throw error;
		}
	}
	db.exec('PRAGMA foreign_keys = ON');

	return db;
}
