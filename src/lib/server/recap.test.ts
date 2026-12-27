import { beforeEach, expect, test, vi } from 'vitest';
import { getDb } from './db.js';
import { runJobs } from './jobs.js';
import { archiveRecap, getRecap, requestRecap, restoreArchived, scheduleRecap, setupRecap } from './recap.js';
import { addArticle, addSource } from './test-data.js';

// The LLM answers with whatever the test sets here, and records what it got.
const llm = vi.hoisted(() => ({ answer: '', prompt: '' }));
vi.mock('./llm.js', async (original) => ({
	...(await original<typeof import('./llm.js')>()),
	ask: async (prompt: string) => {
		llm.prompt = prompt;
		return llm.answer;
	}
}));

const TIMES = ['08:00', '12:00', '16:00', '20:00'];
const at = (time: string) => new Date(`2026-12-27T${time}:00`);
const jobs = () => (getDb().prepare("SELECT count(*) AS n FROM jobs WHERE type = 'recap'").get() as { n: number }).n;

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
		{ id: first, reason: 'utile' }
	]);
	const recap = getRecap()!;
	expect(recap.text).toBe('Testo');
	expect(recap.picks.map((p) => [p.article.title, p.reason])).toEqual([
		['Seconda', 'bello'],
		['Prima', 'utile']
	]);
});

test('written from what is still to read; picks the LLM made up are dropped', async () => {
	setupRecap();
	const source = addSource('Il Post');
	const toRead = addArticle(source, { title: 'Da leggere' });
	addArticle(source, { title: 'Già letto', readAt: '2026-12-27T09:00:00Z' });
	addArticle(source, { title: 'Archiviato', status: 'done' });
	llm.answer = JSON.stringify({
		text: ' Il riassunto. ',
		picks: [
			{ id: toRead, reason: 'da vedere' },
			{ id: 999_999, reason: 'inventato' }
		],
		speech: 'Da ascoltare'
	});

	requestRecap();
	await runJobs();

	expect(llm.prompt).toContain('Da leggere');
	expect(llm.prompt).not.toContain('Già letto');
	expect(llm.prompt).not.toContain('Archiviato');
	const recap = getRecap()!;
	expect(recap).toMatchObject({ status: 'done', text: 'Il riassunto.', speech: 'Da ascoltare', inList: [toRead] });
	expect(recap.picks.map((p) => p.article.id)).toEqual([toRead]);
});

test('with nothing to read, no LLM call', async () => {
	setupRecap();
	llm.prompt = '';
	requestRecap();
	await runJobs();
	expect(llm.prompt).toBe('');
	expect(getRecap()).toMatchObject({ status: 'done', text: 'Niente da leggere: sei in pari.', picks: [] });
});

test('asking for it keeps the current text while it is prepared', () => {
	written([]);
	requestRecap();
	expect(getRecap()).toMatchObject({ status: 'pending', text: 'Testo' });
	expect(jobs()).toBe(1);
});

test('at the set times it refreshes, only if there is something new to read', () => {
	const source = addSource();
	const a = addArticle(source);

	scheduleRecap(TIMES, at('07:30'));
	expect(jobs()).toBe(0);

	scheduleRecap(TIMES, at('08:01'));
	expect(getRecap()?.status).toBe('pending');
	expect(jobs()).toBe(1);

	// Written over `a`: at noon nothing new, so nothing happens.
	getDb().exec('DELETE FROM jobs; DELETE FROM recap');
	written([a]);
	scheduleRecap(TIMES, at('12:00'));
	expect(jobs()).toBe(0);

	// Read or archived ones do not count as new.
	addArticle(source, { readAt: '2026-12-27T12:30:00Z' });
	addArticle(source, { status: 'done' });
	scheduleRecap(TIMES, at('16:00'));
	expect(jobs()).toBe(0);

	// A new one to read: at 20:00, once.
	addArticle(source);
	scheduleRecap(TIMES, at('19:59'));
	expect(jobs()).toBe(0);
	scheduleRecap(TIMES, at('20:00'));
	scheduleRecap(TIMES, at('20:05'));
	expect(jobs()).toBe(1);
});

test('archiving the recap archives what it covers that is still in the list', () => {
	const source = addSource();
	const a = addArticle(source);
	const b = addArticle(source, { readAt: '2026-12-27T09:00:00Z' });
	const c = addArticle(source, { status: 'done' });
	const later = addArticle(source);
	written([a, b, c]);

	expect(getRecap()?.inList).toEqual([a, b]);
	expect(archiveRecap()).toEqual([a, b]);
	expect(getRecap()?.inList).toEqual([]);
	const status = (id: number) => (getDb().prepare('SELECT status FROM articles WHERE id = ?').get(id) as { status: string }).status;
	expect(status(later)).toBe('inbox');

	// Undo: the ones it archived are back in the list; c, archived before, is not touched.
	restoreArchived([a, b]);
	expect([a, b, c].map(status)).toEqual(['inbox', 'inbox', 'done']);
	expect(getRecap()?.inList).toEqual([a, b]);
});
