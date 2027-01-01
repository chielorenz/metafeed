import { DatabaseSync } from 'node:sqlite';
import { expect, test } from 'vitest';
import migration1 from './migrations/001_init.sql?raw';
import migration2 from './migrations/002_after_init.sql?raw';
import migration3 from './migrations/003_drop_chat.sql?raw';
import migration4 from './migrations/004_stats.sql?raw';
import { getDb, migrateDb } from './db.js';

test('a new database gets every migration', () => {
	const db = getDb();
	const { user_version } = db.prepare('PRAGMA user_version').get() as { user_version: number };
	expect(user_version).toBe(10);
	const tables = (db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as { name: string }[]).map(
		(t) => t.name
	);
	expect(tables).toEqual(expect.arrayContaining([
		'articles', 'sources', 'jobs', 'recap', 'oauth_clients', 'llm_usage', 'archive_stats'
	]));
	expect(tables).not.toContain('chat_messages');
	expect(tables).not.toContain('categories');
	expect(tables).not.toContain('tags');
});

function beforeListeningQueue() {
	const db = new DatabaseSync(':memory:');
	db.exec('PRAGMA foreign_keys = OFF');
	for (const migration of [migration1, migration2, migration3, migration4]) db.exec(migration);
	db.exec(`
		PRAGMA user_version = 4;
		PRAGMA foreign_keys = ON;
		INSERT INTO sources (id, url) VALUES (1, 'https://example.com/feed.xml');
	`);
	return db;
}

test('squashes the queue upgrade from the previous release and preserves existing data', () => {
	const db = beforeListeningQueue();
	try {
		db.exec(`
			INSERT INTO articles (source_id, guid, title, status, published_at, summary_status, summary, read_at) VALUES
				(1, 'newer', 'Newer summary', 'inbox', '2026-12-30', 'done', '{}', '2026-12-30'),
				(1, 'older', 'Older summary', 'inbox', '2026-12-29', 'done', '{}', NULL),
				(1, 'pending', 'Pending', 'inbox', '2026-12-31', 'pending', NULL, NULL),
				(1, 'archived', 'Archived', 'done', '2026-12-28', 'done', '{}', NULL);
			INSERT INTO recap (id, status, text, slot) VALUES (1, 'pending', 'Previous text', '2026-12-30 12:00');
			INSERT INTO jobs (type, payload) VALUES ('recap', '{}');
		`);
		migrateDb(db);
		expect(db.prepare('PRAGMA user_version').get()).toEqual({ user_version: 10 });
		expect(db.prepare('SELECT guid, status, queue_position, queue_on_summary, read_at FROM articles ORDER BY id').all()).toEqual([
			{ guid: 'newer', status: 'inbox', queue_position: 2, queue_on_summary: 0, read_at: '2026-12-30' },
			{ guid: 'older', status: 'inbox', queue_position: 1, queue_on_summary: 0, read_at: null },
			{ guid: 'pending', status: 'inbox', queue_position: null, queue_on_summary: 1, read_at: null },
			{ guid: 'archived', status: 'done', queue_position: null, queue_on_summary: 0, read_at: null }
		]);
		// The previous text stays, with the refresh that was in flight.
		expect(db.prepare('SELECT status, text, slot, seen_at FROM recap ORDER BY id').all()).toEqual([
			{ status: 'pending', text: 'Previous text', slot: '2026-12-30 12:00', seen_at: null }
		]);
		expect(db.prepare("SELECT count(*) AS total FROM jobs WHERE type = 'recap'").get()).toEqual({ total: 1 });
		db.exec("UPDATE articles SET status = 'done' WHERE guid = 'newer'");
		expect(db.prepare('SELECT articles FROM archive_stats WHERE id = 1').get()).toEqual({ articles: 2 });
		expect(db.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
	} finally {
		db.close();
	}
});

test('completes a partial upgrade and leaves versions already at 10 alone', () => {
	const db = beforeListeningQueue();
	try {
		migrateDb(db);
		db.exec(`
			ALTER TABLE recap DROP COLUMN queue_archived_at;
			ALTER TABLE recap RENAME COLUMN seen_at TO archived_at;
			PRAGMA user_version = 6;
			INSERT INTO recap (id, status, text, queue_position, archived_at)
			VALUES (1, 'done', 'Previous text', 1, '2026-12-30');
			INSERT INTO articles (source_id, guid, title, summary_status, summary)
			VALUES (1, 'unqueued', 'Unqueued', 'done', '{}');
		`);
		migrateDb(db);
		expect(db.prepare('PRAGMA user_version').get()).toEqual({ user_version: 10 });
		expect(db.prepare('SELECT seen_at, queue_position, queue_archived_at FROM recap').get()).toEqual({
			seen_at: '2026-12-30',
			queue_position: 1,
			queue_archived_at: null
		});
		expect(db.prepare('SELECT queue_position FROM articles').get()).toEqual({ queue_position: 2 });

		db.exec('UPDATE recap SET queue_position = 3');
		migrateDb(db);
		expect(db.prepare('SELECT seen_at, queue_position FROM recap').get()).toEqual({ seen_at: '2026-12-30', queue_position: 3 });
	} finally {
		db.close();
	}
});

test('keeps a single recap: the newest with a text, at the first place any had in the queue', () => {
	const db = beforeListeningQueue();
	try {
		migrateDb(db);
		db.exec(`
			PRAGMA user_version = 9;
			INSERT INTO recap (id, status, text, slot, queue_position) VALUES
				(1, 'done', 'Oldest', '2026-12-30 06:00', 2),
				(2, 'done', 'Newest', '2026-12-30 12:00', 5),
				(3, 'failed', NULL, '2026-12-30 18:00', NULL);
		`);
		migrateDb(db);
		expect(db.prepare('SELECT id, status, text, slot, queue_position FROM recap').all()).toEqual([
			{ id: 2, status: 'done', text: 'Newest', slot: '2026-12-30 18:00', queue_position: 2 }
		]);
	} finally {
		db.close();
	}
});
