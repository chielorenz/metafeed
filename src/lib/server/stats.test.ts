import { DatabaseSync } from 'node:sqlite';
import { beforeEach, expect, test, vi } from 'vitest';
import { setStatus } from './articles.js';
import { getDb } from './db.js';
import { runJobs } from './jobs.js';
import initial from './migrations/001_init.sql?raw';
import inboxAndRecap from './migrations/002_after_init.sql?raw';
import dropChat from './migrations/003_drop_chat.sql?raw';
import stats from './migrations/004_stats.sql?raw';
import { requestRecap, setupRecap } from './recap.js';
import { getStats } from './stats.js';
import { redoSummary, requestSummary, setupSummarize } from './summarize.js';
import { addArticle, addSource } from './test-data.js';

const cli = vi.hoisted(() => ({ ask: vi.fn() }));
vi.mock('./llm-cli.js', async (original) => ({
	...await original<typeof import('./llm-cli.js')>(),
	askCli: cli.ask
}));

beforeEach(() => {
	cli.ask.mockReset();
	getDb().exec(`
		DELETE FROM jobs;
		DELETE FROM recap;
		DELETE FROM sources;
		DELETE FROM llm_usage;
		UPDATE archive_stats SET articles = 0;
	`);
});

test('upgrading imports available legacy usage and seeds the archive total', () => {
	const old = new DatabaseSync(':memory:');
	try {
		for (const migration of [initial, inboxAndRecap, dropChat]) old.exec(migration);
		old.exec("INSERT INTO sources (id, url) VALUES (1, 'https://example.test')");
		const insert = old.prepare(`
			INSERT INTO articles (source_id, guid, title, status, summary) VALUES (1, ?, 'Titolo', ?, ?)
		`);
		insert.run('old', 'done', JSON.stringify({ usage: { input: 20, cached: 10, output: 4, costUsd: 0.01 } }));
		insert.run('invalid', 'inbox', 'bad JSON');
		insert.run('old-format', 'inbox', '{"usage":"unknown"}');
		old.exec(stats);

		expect(old.prepare('SELECT kind, occurred_at, input, cached, output, cost_usd FROM llm_usage').all())
			.toEqual([{ kind: 'summary', occurred_at: null, input: 20, cached: 10, output: 4, cost_usd: 0.01 }]);
		expect(old.prepare('SELECT articles FROM archive_stats').get()).toEqual({ articles: 1 });
	} finally {
		old.close();
	}
});

test('current counts and source breakdown reflect reads, restores, and source deletion', () => {
	const source = addSource('Attiva');
	const empty = addSource('Disattivata');
	getDb().prepare('UPDATE sources SET enabled = 0 WHERE id = ?').run(empty);
	const id = addArticle(source);
	addArticle(source, { status: 'queue', readAt: '2026-12-27T09:00:00Z' });
	addArticle(source, { status: 'done', summary: { tldr: 'Titolo', points: [] } });
	setStatus(id, 'done');
	setStatus(id, 'inbox');
	setStatus(id, 'done');
	setStatus(id, 'inbox');

	const totals = getStats();
	expect(totals.articles).toEqual({ total: 3, archived: 1, inbox: 2, unread: 1, read: 1, summarized: 2 });
	expect(totals.archive.total).toBe(2);
	expect(totals.sources).toEqual([
		{ id: source, name: 'Attiva', enabled: 1, articles: 3, unread: 1, archived: 1 },
		{ id: empty, name: 'Disattivata', enabled: 0, articles: 0, unread: 0, archived: 0 }
	]);

	getDb().prepare('DELETE FROM sources WHERE id = ?').run(source);
	expect(getStats().articles.total).toBe(0);
	expect(getStats().archive.total).toBe(2);
});

test('summaries, regenerations and recaps record usage separately and keep it after deletion', async () => {
	const source = addSource();
	const id = addArticle(source);
	setupSummarize();
	setupRecap();
	const usage = { provider: 'claude', model: 'test-model', input: 100, cached: 40, output: 20, costUsd: 0.01 };
	const summary = { text: '{"tldr":"In breve"}', usage };
	cli.ask.mockResolvedValueOnce(summary).mockResolvedValueOnce(summary)
		.mockResolvedValueOnce({ text: '{"text":"Il recap"}', usage: { ...usage, costUsd: undefined, input: 200 } });

	requestSummary(id);
	await runJobs();
	redoSummary(id);
	await runJobs();
	requestRecap();
	await runJobs();
	getDb().prepare('DELETE FROM articles WHERE id = ?').run(id);
	requestRecap();
	await runJobs();

	expect(cli.ask).toHaveBeenCalledTimes(3);
	expect(getStats().usage).toEqual(expect.arrayContaining([
		{ kind: 'summary', responses: 2, input: 200, cached: 80, output: 40, costUsd: 0.02 },
		{ kind: 'recap', responses: 1, input: 200, cached: 40, output: 20, costUsd: null }
	]));
	getDb().exec(`
		UPDATE llm_usage SET occurred_at = NULL WHERE kind = 'summary' AND id = (SELECT min(id) FROM llm_usage);
		UPDATE llm_usage SET occurred_at = '2020-01-01T00:00:00.000Z' WHERE kind = 'summary' AND occurred_at IS NOT NULL;
	`);
	expect(getStats('2020-01-02T00:00:00.000Z').usage.map(({ kind }) => kind)).toEqual(['recap']);
});

test('a provider response with unusable content still contributes to usage', async () => {
	const id = addArticle(addSource());
	setupSummarize();
	cli.ask.mockResolvedValueOnce({
		text: '{}',
		usage: { provider: 'codex', model: 'test-model', input: 50, cached: 0, output: 2 }
	});
	const log = vi.spyOn(console, 'error').mockImplementation(() => {});
	try {
		requestSummary(id);
		await runJobs();
		expect(getStats().articles.summarized).toBe(0);
		expect(getStats().usage).toEqual([
			{ kind: 'summary', responses: 1, input: 50, cached: 0, output: 2, costUsd: null }
		]);
	} finally {
		log.mockRestore();
	}
});
