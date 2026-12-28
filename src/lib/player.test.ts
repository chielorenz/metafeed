import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

// No audio in tests: the voice never finishes loading, so a track stays
// "loading" and only the queue logic runs.
vi.mock('./voice.js', () => ({ loadVoice: () => new Promise(() => {}) }));

const { player } = await import('./player.svelte.js');
const { restorePlaylist, restoreTracks, savePlaylist, saveTracks, summaryTrack, textTrack } =
	await import('./player-track.js');
type Track = Parameters<typeof player.enqueue>[0];

const track = (key: string): Track => ({ key, title: key, href: `/articles/${key}`, text: async () => key });
const keys = (tracks: Track[]) => tracks.map((t) => t.key);

beforeEach(() => player.clear());

test('queuing with nothing playing shows the player without starting it', () => {
	player.enqueue(track('a'));
	player.enqueue(track('b'));
	player.enqueue(track('a'));
	expect(keys(player.queue)).toEqual(['a', 'b']);
	expect(player.current).toBeNull();
	expect(player.visible).toBe(true);

	void player.toggle();
	expect(player.current?.key).toBe('a');
	expect(player.status).toBe('loading');
	expect(keys(player.queue)).toEqual(['b']);
});

test('next and previous move through history, current and queue', () => {
	void player.start(track('a'));
	player.enqueue(track('b'));
	player.enqueue(track('c'));

	player.next();
	expect(player.current?.key).toBe('b');
	expect(keys(player.history)).toEqual(['a']);
	expect(keys(player.queue)).toEqual(['c']);

	player.previous();
	expect(player.current?.key).toBe('a');
	expect(keys(player.history)).toEqual([]);
	expect(keys(player.queue)).toEqual(['b', 'c']);

	// No history: the same one again.
	player.previous();
	expect(player.current?.key).toBe('a');
});

test('playing one now keeps the queue and takes it out of it', () => {
	void player.start(track('a'));
	player.enqueue(track('b'));
	player.enqueue(track('c'));
	void player.start(track('c'));
	expect(player.current?.key).toBe('c');
	expect(keys(player.queue)).toEqual(['b']);
	expect(keys(player.history)).toEqual(['a']);
});

test('playing a queued track marks its original row and preserves the pending order', () => {
	player.enqueueAll(['a', 'b', 'c', 'd'].map(track));
	void player.start(track('c'));
	expect(player.current?.key).toBe('c');
	expect(keys(player.queueRows)).toEqual(['a', 'b', 'c', 'd']);

	player.dequeue('a');
	expect(keys(player.queueRows)).toEqual(['b', 'c', 'd']);
	player.move(2, 1);
	expect(keys(player.queueRows)).toEqual(['b', 'd', 'c']);
	expect(keys(player.queue)).toEqual(['b', 'd']);

	player.next();
	expect(player.current?.key).toBe('b');
	expect(keys(player.queueRows)).toEqual(['b', 'd']);
});

test('the queue can be reordered and edited', () => {
	['a', 'b', 'c'].forEach((k) => player.enqueue(track(k)));
	player.move(2, 0);
	expect(keys(player.queue)).toEqual(['c', 'a', 'b']);
	player.move(0, -1);
	player.move(2, 3);
	expect(keys(player.queue)).toEqual(['c', 'a', 'b']);
	player.dequeue('a');
	expect(keys(player.queue)).toEqual(['c', 'b']);
});

test('adding summaries in bulk appends them in order and keeps playback and the existing queue', () => {
	void player.start(track('a'));
	player.enqueue(track('recap'));
	const summaries = ['b', 'a', 'c', 'b', 'd'].map(track);
	expect(player.enqueueAll(summaries)).toBe(3);
	expect(player.current?.key).toBe('a');
	expect(keys(player.queue)).toEqual(['recap', 'b', 'c', 'd']);
	expect(player.enqueueAll(summaries)).toBe(0);
	expect(keys(player.queue)).toEqual(['recap', 'b', 'c', 'd']);
});

test('previously stored feed playlist tracks can still be restored', () => {
	const summary = summaryTrack({ id: 8, title: 'Otto' });
	const saved = { ...saveTracks([summary])[0], fromFeed: true };
	expect(restoreTracks([saved])[0]).toMatchObject({ key: summary.key, title: summary.title });
});

test('after the last one the player stops; clear empties everything', () => {
	void player.start(track('a'));
	player.next();
	expect(player.current).toBeNull();
	expect(player.status).toBe('idle');
	expect(keys(player.history)).toEqual(['a']);

	player.enqueue(track('b'));
	player.clear();
	expect(player.visible).toBe(false);
	expect(player.history).toEqual([]);
});

describe('a summary track', () => {
	const reply = (status: number, body: object) => new Response(JSON.stringify(body), { status });

	afterEach(() => {
		vi.useRealTimers();
		vi.unstubAllGlobals();
	});

	test('waits while the summary is being written, then reads it', async () => {
		vi.useFakeTimers();
		const fetch = vi
			.fn()
			.mockResolvedValueOnce(reply(202, { pending: true }))
			.mockResolvedValueOnce(reply(202, { pending: true }))
			.mockResolvedValueOnce(reply(200, { text: 'Il riassunto' }));
		vi.stubGlobal('fetch', fetch);

		const text = summaryTrack({ id: 7, title: 'Sette' }).text(new AbortController().signal);
		await vi.advanceTimersByTimeAsync(6000);
		expect(await text).toBe('Il riassunto');
		expect(fetch).toHaveBeenCalledTimes(3);
		expect(fetch.mock.calls[0][0]).toBe('/api/articles/7');
	});

	test('stops waiting when the player moves on, fails without a summary', async () => {
		vi.useFakeTimers();
		vi.stubGlobal('fetch', vi.fn().mockResolvedValue(reply(202, { pending: true })));
		const abort = new AbortController();
		const text = summaryTrack({ id: 7, title: 'Sette' }).text(abort.signal);
		const failed = expect(text).rejects.toBeDefined();
		await vi.advanceTimersByTimeAsync(100);
		abort.abort();
		await failed;

		vi.stubGlobal('fetch', vi.fn().mockResolvedValue(reply(404, {})));
		await expect(summaryTrack({ id: 8, title: 'Otto' }).text(abort.signal)).rejects.toThrow('non disponibile');
	});

	test('same key as from the page, so it is queued once', () => {
		player.enqueue(summaryTrack({ id: 7, title: 'Sette' }));
		player.enqueue(summaryTrack({ id: 7, title: 'Sette' }));
		expect(keys(player.queue)).toEqual(['/articles/7']);
	});

	test('a summary still pending after the deadline fails with a useful message', async () => {
		vi.useFakeTimers();
		vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(reply(202, { pending: true }))));
		const text = summaryTrack({ id: 7, title: 'Sette' }).text(new AbortController().signal);
		const failed = expect(text).rejects.toThrow('Il riassunto è ancora in preparazione');
		await vi.advanceTimersByTimeAsync(10 * 60_000);
		await failed;
	});
});

test('restoring the playlist preserves the current row and removes duplicate keys from old storage', () => {
	const [a, b, c] = [1, 2, 3].map((id) => summaryTrack({ id, title: String(id) }));
	const saved = savePlaylist(b, [track('solo-in-memoria'), a, c], 2, []);
	expect(saved.currentPosition).toBe(1);
	expect(restorePlaylist(saved).currentPosition).toBe(1);
	expect(restorePlaylist({ ...saved, currentPosition: undefined }).currentPosition).toBe(0);

	const old = restorePlaylist({ ...saved, currentPosition: 4, queue: [null, ...saveTracks([b, a, a, c])] });
	expect(old.current?.key).toBe(b.key);
	expect(keys(old.queue)).toEqual([a.key, c.key]);
	expect(old.currentPosition).toBe(1);
});

test('kept across reloads: summaries and texts, not the tracks that cannot be made again', async () => {
	const tracks = [
		summaryTrack({ id: 7, title: 'Sette' }),
		textTrack({ key: 'recap', title: 'Recap', href: '/recap', text: 'Il recap' }),
		track('solo-in-memoria')
	];
	const saved = JSON.parse(JSON.stringify(saveTracks(tracks)));
	expect(saved).toEqual([
		{ key: '/articles/7', title: 'Sette', href: '/articles/7', source: { article: 7 } },
		{ key: 'recap', title: 'Recap', href: '/recap', source: { text: 'Il recap' } }
	]);

	const restored = restoreTracks(saved);
	expect(keys(restored)).toEqual(['/articles/7', 'recap']);
	expect(await restored[1].text(new AbortController().signal)).toBe('Il recap');
	expect(restored[0].onstart).toBeTypeOf('function');

	// Anything else is dropped.
	expect(restoreTracks(null)).toEqual([]);
	expect(restoreTracks([{ key: 'a' }, { key: 'b', title: 'B', href: '/', source: {} }, 3])).toEqual([]);
});
