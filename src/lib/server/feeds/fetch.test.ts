import { afterEach, expect, test, vi } from 'vitest';
import { getDb } from '../db.js';
import { retentionCutoff } from '../maintenance.js';
import { addSource } from '../sources.js';
import { fetchSourceById } from './fetch.js';

const old = new Date(Date.parse(retentionCutoff()) - 86_400_000).toUTCString();
const recent = new Date().toUTCString();

const rss = `<rss><channel><title>Blog</title>
	<item><guid>new</guid><title>Nuovo</title><link>https://blog.example/new</link><pubDate>${recent}</pubDate></item>
	<item><guid>old</guid><title>Vecchio</title><link>https://blog.example/old</link><pubDate>${old}</pubDate></item>
</channel></rss>`;

function serve(...responses: Response[]) {
	const mock = vi.fn(async () => responses.shift()!);
	vi.stubGlobal('fetch', mock);
	return mock;
}

afterEach(() => vi.unstubAllGlobals());

const source = (id: number) =>
	getDb().prepare('SELECT title, etag, error FROM sources WHERE id = ?').get(id) as {
		title: string | null;
		etag: string | null;
		error: string | null;
	};
const titles = (id: number) =>
	(getDb().prepare('SELECT title FROM articles WHERE source_id = ? ORDER BY id').all(id) as { title: string }[]).map(
		(a) => a.title
	);

test('new items are stored once; items older than the retention period are skipped', async () => {
	const id = addSource('https://blog.example/feed')!;
	serve(new Response(rss, { headers: { etag: '"v1"' } }), new Response(rss));
	expect(await fetchSourceById(id)).toBe(1);
	expect(titles(id)).toEqual(['Nuovo']);
	expect(source(id)).toEqual({ title: 'Blog', etag: '"v1"', error: null });

	expect(await fetchSourceById(id)).toBe(0);
	expect(titles(id)).toEqual(['Nuovo']);
});

test('the etag is sent back; 304 changes nothing', async () => {
	const id = addSource('https://blog.example/feed-304')!;
	getDb().prepare(`UPDATE sources SET etag = '"v9"' WHERE id = ?`).run(id);
	const mock = serve(new Response(null, { status: 304 }));
	expect(await fetchSourceById(id)).toBe(0);
	const [, init] = mock.mock.calls[0] as unknown as [string, RequestInit];
	expect((init.headers as Record<string, string>)['if-none-match']).toBe('"v9"');
});

test('errors are recorded on the source', async () => {
	const id = addSource('https://blog.example/missing')!;
	vi.spyOn(console, 'error').mockImplementation(() => {});
	serve(new Response('nope', { status: 404 }));
	expect(await fetchSourceById(id)).toBe(0);
	expect(source(id).error).toBe('HTTP 404');

	serve(new Response('<html><body>not a feed</body></html>'));
	await fetchSourceById(id);
	expect(source(id).error).toMatch(/not an RSS or Atom feed/);
});

test('a body over the size limit is refused, declared or not', async () => {
	const id = addSource('https://blog.example/huge')!;
	vi.spyOn(console, 'error').mockImplementation(() => {});
	const huge = 'x'.repeat(10 * 1024 * 1024 + 1);

	serve(new Response(huge));
	expect(await fetchSourceById(id)).toBe(0);
	expect(source(id).error).toBe('Feed too large');

	getDb().prepare('UPDATE sources SET error = NULL WHERE id = ?').run(id);
	serve(new Response('', { headers: { 'content-length': String(huge.length) } }));
	await fetchSourceById(id);
	expect(source(id).error).toBe('Feed too large');
});
