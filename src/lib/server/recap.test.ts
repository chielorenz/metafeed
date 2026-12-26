import { expect, test } from 'vitest';
import { getDb } from './db.js';
import { getRecap, hasRecap, requestRecap } from './recap.js';
import { addArticle, addSource } from './test-data.js';

test('a recap with its picks; picks of deleted articles are dropped', () => {
	const kept = addArticle(addSource(), { title: 'Resta' });
	getDb()
		.prepare("INSERT INTO recaps (date, status, text, picks) VALUES (?, 'done', 'Testo', ?)")
		.run('2026-12-01', JSON.stringify([{ id: kept, reason: 'bello' }, { id: 999_999, reason: 'sparito' }]));
	const recap = getRecap('2026-12-01')!;
	expect(recap.text).toBe('Testo');
	expect(recap.picks.map((p) => [p.article.title, p.reason])).toEqual([['Resta', 'bello']]);
	expect(getRecap('2026-12-02')).toBeNull();
});

test('without a date, the latest recap done', () => {
	getDb().prepare("INSERT INTO recaps (date, status) VALUES ('2026-12-10', 'failed')").run();
	expect(getRecap()?.date).toBe('2026-12-01');
});

test('asking for a recap marks it pending and queues it', () => {
	requestRecap('2026-12-20');
	expect(hasRecap('2026-12-20')).toBe(true);
	expect(getRecap('2026-12-20')?.status).toBe('pending');
	expect(getDb().prepare("SELECT count(*) AS n FROM jobs WHERE type = 'recap'").get()).toEqual({ n: 1 });
});
