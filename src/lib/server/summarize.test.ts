import { expect, test } from 'vitest';
import { getDb } from './db.js';
import { redoSummary, requestSummary } from './summarize.js';
import { addArticle, addSource } from './test-data.js';

const state = (id: number) =>
	getDb().prepare('SELECT summary_status AS status, summary IS NOT NULL AS has FROM articles WHERE id = ?').get(id);
const jobs = (id: number) =>
	(getDb().prepare("SELECT count(*) AS n FROM jobs WHERE type = 'summarize' AND payload = ?").get(JSON.stringify({ id })) as { n: number }).n;

test('asking twice queues one summary', () => {
	const id = addArticle(addSource());
	requestSummary(id);
	requestSummary(id);
	expect(state(id)).toEqual({ status: 'pending', has: 0 });
	expect(jobs(id)).toBe(1);
});

test('a done summary is kept; redo clears it and queues again', () => {
	const id = addArticle(addSource(), { summary: { tldr: 'x', points: [] } });
	requestSummary(id);
	expect(state(id)).toEqual({ status: 'done', has: 1 });
	expect(jobs(id)).toBe(0);
	redoSummary(id);
	expect(state(id)).toEqual({ status: 'pending', has: 0 });
	expect(jobs(id)).toBe(1);
});

test('a failed summary can be asked again', () => {
	const id = addArticle(addSource());
	getDb().prepare("UPDATE articles SET summary_status = 'failed', summary_error = 'x' WHERE id = ?").run(id);
	requestSummary(id);
	expect(state(id)).toEqual({ status: 'pending', has: 0 });
});
