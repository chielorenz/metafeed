import { beforeEach, expect, test, vi } from 'vitest';
import { articleHref, RECAP_HREF } from '../articles.js';
import { getArticleItem, markRead, setStatus } from './articles.js';
import { getDb } from './db.js';
import { runJobs } from './jobs.js';
import { getQueue, queueArticle, queueRecap, reorderQueue, unqueueRecap } from './playlist.js';
import { getRecap, setRecapSeen } from './recap.js';
import { setupSummarize } from './summarize.js';
import { addArticle, addSource } from './test-data.js';

vi.mock('./llm.js', async (original) => ({
	...(await original<typeof import('./llm.js')>()),
	ask: async () => JSON.stringify({ tldr: 'Summary' })
}));

beforeEach(() => {
	getDb().exec('DELETE FROM articles; DELETE FROM recap; DELETE FROM jobs');
});

const keys = () => getQueue().map((entry) => entry.key);
const writeRecap = () => getDb().exec(
	"INSERT INTO recap (status, text, generated_at) VALUES ('done', 'Il recap', '2026-12-30T08:00:00Z')"
);
const ready = (source: number) => addArticle(source, { status: 'queue' });

test('summary generation leaves the article in the inbox and adds it to the end of the queue when ready', async () => {
	setupSummarize();
	const source = addSource();
	const first = ready(source);
	const next = addArticle(source, { url: null });
	const archived = addArticle(source, { url: null });
	expect(queueArticle(next)).toBe(true);
	queueArticle(archived);
	setStatus(archived, 'done');
	expect(keys()).toEqual([articleHref(first)]);
	expect(getArticleItem(next)).toMatchObject({ status: 'inbox', summary_status: 'pending', read_at: null });

	await runJobs();

	expect(keys()).toEqual([articleHref(first), articleHref(next)]);
	expect(getArticleItem(next)).toMatchObject({ status: 'inbox', summary_status: 'done', read_at: null });
	expect(getArticleItem(archived)).toMatchObject({ status: 'done', summary_status: 'done' });
	expect(queueArticle(archived)).toBe(false);
	expect(queueArticle(999_999)).toBe(false);
});

test('the order is the one given; unknown keys are ignored, missing ones go last', () => {
	const source = addSource();
	const [a, b, c] = Array.from({ length: 3 }, () => articleHref(ready(source)));
	reorderQueue([c, '/articles/999999', a]);
	expect(keys()).toEqual([c, a, b]);
});

test('the recap enters the queue only when added, and can be moved and removed', () => {
	const article = articleHref(ready(addSource()));
	expect(queueRecap()).toBe(false);
	writeRecap();
	expect(keys()).toEqual([article]);
	expect(queueRecap()).toBe(true);
	expect(keys()).toEqual([article, RECAP_HREF]);
	reorderQueue([RECAP_HREF, article]);
	expect(keys()).toEqual([RECAP_HREF, article]);
	unqueueRecap();
	expect(keys()).toEqual([article]);
});

test('a ready summary appears without being queued and stays after being read', () => {
	const source = addSource();
	const id = addArticle(source, { summary: { tldr: 'Summary', points: [] } });
	const first = ready(source);
	expect(keys()).toEqual([articleHref(first), articleHref(id)]);
	markRead(id);
	expect(keys()).toEqual([articleHref(first), articleHref(id)]);
	expect(getArticleItem(id)?.read_at).not.toBeNull();

	setStatus(id, 'done');
	expect(keys()).toEqual([articleHref(first)]);
	setStatus(id, 'inbox');
	expect(keys()).toEqual([articleHref(first), articleHref(id)]);
	expect(getArticleItem(id)).toMatchObject({ status: 'inbox', summary_status: 'done' });
});

test('marking the recap seen preserves queue membership and article reads', () => {
	const id = ready(addSource());
	writeRecap();
	queueRecap();
	setRecapSeen(true);
	expect(getRecap()).toMatchObject({ seen: true, text: 'Il recap' });
	expect(keys()).toEqual([articleHref(id), RECAP_HREF]);
	expect(getQueue()[1]).toMatchObject({ recap: { seenAt: expect.any(String) } });
	expect(getArticleItem(id)?.read_at).toBeNull();

	setRecapSeen(false);
	expect(getRecap()?.seen).toBe(false);
	expect(keys()).toEqual([articleHref(id), RECAP_HREF]);
	expect(getQueue()[1]).toMatchObject({ recap: { seenAt: null } });
});
