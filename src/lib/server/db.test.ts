import { expect, test } from 'vitest';
import { getDb } from './db.js';

test('a new database gets every migration', () => {
	const db = getDb();
	const { user_version } = db.prepare('PRAGMA user_version').get() as { user_version: number };
	expect(user_version).toBe(4);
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
