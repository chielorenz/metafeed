import { beforeEach, expect, test, vi } from 'vitest';
import { getDb } from './db.js';
import { runJobs } from './jobs.js';
import { MAX_ATTEMPTS } from './queue.js';
import { getRecap, requestRecap, scheduleRecap, setRecapSeen, setupRecap } from './recap.js';
import { addArticle, addSource } from './test-data.js';

// The LLM answers with whatever the test sets here, and records what it got.
const llm = vi.hoisted(() => ({ answer: '', prompt: '' }));
vi.mock('./llm.js', async (original) => ({
	...(await original<typeof import('./llm.js')>()),
	ask: async (_kind: string, prompt: string) => {
		llm.prompt = prompt;
		return llm.answer;
	}
}));

const TIMES = ['00:00', '06:00', '12:00', '18:00'];
const at = (time: string) => new Date(`2026-12-27T${time}:00`);
const jobs = () => (getDb().prepare("SELECT count(*) AS n FROM jobs WHERE type = 'recap'").get() as { n: number }).n;
const recaps = () => (getDb().prepare('SELECT count(*) AS n FROM recap').get() as { n: number }).n;

// A recap already written over `articles`.
function written(articles: number[], picks: { id: number; reason: string }[] = []) {
	getDb()
		.prepare(
			`INSERT INTO recap (id, status, text, picks, articles, generated_at)
			VALUES (1, 'done', 'Testo', ?, ?, '2026-12-27T08:00:00Z')`
		)
		.run(JSON.stringify(picks), JSON.stringify(articles));
}

beforeEach(() => {
	getDb().exec('DELETE FROM recap; DELETE FROM jobs; DELETE FROM articles');
});

test('none before the first; picks in their order, deleted articles dropped', () => {
	expect(getRecap()).toBeNull();
	const source = addSource();
	const first = addArticle(source, { title: 'Prima' });
	const second = addArticle(source, { title: 'Seconda' });
	written([first, second], [
		{ id: second, reason: 'bello' },
		{ id: 999_999, reason: 'sparito' },
		{ id: first, reason: 'utile' },
		{ id: second, reason: 'ripetuto' }
	]);
	const recap = getRecap()!;
	expect(recap.text).toBe('Testo');
	expect(recap.picks.map((p) => [p.article.title, p.reason])).toEqual([
		['Seconda', 'bello'],
		['Prima', 'utile']
	]);
});

test('uses the articles in the feed and drops invalid, duplicate and invented picks', async () => {
	setupRecap();
	const source = addSource('Il Post');
	const toRead = addArticle(source, { title: 'Da leggere' });
	addArticle(source, { title: 'In coda', status: 'queue' });
	addArticle(source, { title: 'Già letto', readAt: '2026-12-27T09:00:00Z' });
	addArticle(source, { title: 'Archiviato', status: 'done' });
	llm.answer = JSON.stringify({
		text: ' Il riassunto. ',
		picks: [
			null,
			{ id: toRead, reason: ' ' },
			{ id: toRead, reason: 'da vedere' },
			{ id: toRead, reason: 'duplicato' },
			{ id: 999_999, reason: 'inventato' }
		]
	});

	requestRecap();
	await runJobs();

	expect(llm.prompt).toContain('Da leggere');
	expect(llm.prompt).toContain('In coda');
	expect(llm.prompt).not.toContain('Già letto');
	expect(llm.prompt).not.toContain('Archiviato');
	const recap = getRecap()!;
	expect(recap).toMatchObject({ status: 'done', text: 'Il riassunto.' });
	expect(recap.picks.map((p) => [p.article.id, p.reason])).toEqual([[toRead, 'da vedere']]);
});

test('with nothing to read, no LLM call', async () => {
	setupRecap();
	llm.prompt = '';
	requestRecap();
	await runJobs();
	expect(llm.prompt).toBe('');
	expect(getRecap()).toMatchObject({ status: 'done', text: 'Nothing to read: you are all caught up.', picks: [] });
});

test('a refresh rewrites the one recap, keeping the text until the new one is ready', async () => {
	setupRecap();
	written([]);
	getDb().exec('UPDATE recap SET queue_position = 4');
	setRecapSeen(true);
	requestRecap();
	requestRecap();
	expect(getRecap()).toMatchObject({ status: 'pending', text: 'Testo', seen: true });
	expect(jobs()).toBe(1);

	await runJobs();
	expect(getRecap()).toMatchObject({ status: 'done', text: 'Nothing to read: you are all caught up.', seen: false });
	expect(getDb().prepare('SELECT id, queue_position FROM recap').all()).toEqual([{ id: 1, queue_position: 4 }]);
});

test('a failed refresh keeps the previous text', async () => {
	setupRecap();
	addArticle(addSource(), { title: 'Da leggere' });
	written([]);
	llm.answer = '{"picks": []}';
	requestRecap();
	getDb().prepare("UPDATE jobs SET attempts = ? WHERE type = 'recap'").run(MAX_ATTEMPTS - 1);
	await runJobs();
	expect(getRecap()).toMatchObject({ status: 'failed', text: 'Testo', error: 'Answer without "text"' });
	expect(recaps()).toBe(1);
});

test('generates one recap in each six-hour slot, even without new articles', async () => {
	setupRecap();
	scheduleRecap(TIMES, at('05:59'));
	await runJobs();
	expect(jobs()).toBe(1);
	scheduleRecap(TIMES, at('06:00'));
	await runJobs();
	scheduleRecap(TIMES, at('11:59'));
	expect(jobs()).toBe(2);

	scheduleRecap(TIMES, at('12:00'));
	await runJobs();
	scheduleRecap(TIMES, at('12:05'));
	expect(jobs()).toBe(3);
	expect(recaps()).toBe(1);

	// A manual refresh does not make the current slot due again.
	requestRecap();
	await runJobs();
	scheduleRecap(TIMES, at('12:10'));
	expect(jobs()).toBe(4);
});
