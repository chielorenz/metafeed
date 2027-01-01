import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { DATABASE_PATH } from '$app/env/private';

type Migration = (db: DatabaseSync, previousVersion: number) => void;

// The filename prefix is the target PRAGMA user_version. Squashed versions may skip numbers.
const migrations = Object.entries({
	...import.meta.glob<string>('./migrations/*.sql', { query: '?raw', import: 'default', eager: true }),
	...import.meta.glob<Migration>('./migrations/*.ts', { import: 'default', eager: true })
})
	.map(([path, run]) => ({ version: Number(path.split('/').at(-1)?.split('_')[0]), run }))
	.sort((a, b) => a.version - b.version);
const latestVersion = migrations.at(-1)!.version;

function schemaVersion(db: DatabaseSync) {
	const { user_version } = db.prepare('PRAGMA user_version').get() as { user_version: number };
	if (user_version > latestVersion) {
		throw new Error(`Database at version ${user_version}, but the app supports up to version ${latestVersion}`);
	}
	return user_version;
}

/** SQL for "now", in the format the app stores times in (ISO, UTC). */
export const NOW = "strftime('%Y-%m-%dT%H:%M:%fZ', 'now')";

/** `?, ?, ?` for an IN list of `n` values. */
export const placeholders = (n: number) => Array(n).fill('?').join(', ');

let db: DatabaseSync | undefined;

export function getDb() {
	if (db) return db;

	mkdirSync(dirname(DATABASE_PATH), { recursive: true });
	const connection = new DatabaseSync(DATABASE_PATH);
	try {
		connection.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
		migrateDb(connection);
	} catch (error) {
		connection.close();
		throw error;
	}
	db = connection;
	return db;
}

export function migrateDb(db: DatabaseSync) {
	if (schemaVersion(db) === latestVersion) return;

	// Rebuilding tables requires foreign keys to be off before the transaction.
	db.exec('PRAGMA foreign_keys = OFF');
	try {
		db.exec('BEGIN IMMEDIATE');
		try {
			let version = schemaVersion(db);
			for (const migration of migrations) {
				if (migration.version <= version) continue;
				if (typeof migration.run === 'string') db.exec(migration.run);
				else migration.run(db, version);
				const broken = db.prepare('PRAGMA foreign_key_check').all();
				if (broken.length) throw new Error(`migration ${migration.version}: ${broken.length} broken foreign keys`);
				version = migration.version;
				db.exec(`PRAGMA user_version = ${version}`);
			}
			db.exec('COMMIT');
		} catch (error) {
			db.exec('ROLLBACK');
			throw error;
		}
	} finally {
		db.exec('PRAGMA foreign_keys = ON');
	}
}
