import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

// No audio in tests: the voice never finishes loading, so a track stays
// "loading" and only the list logic runs.
vi.mock('./voice.js', () => ({ loadVoice: () => new Promise(() => {}) }));

const { player } = await import('./player.svelte.js');
const { summaryTrack } = await import('./player-track.js');
type Track = NonNullable<typeof player.current>;

const track = (key: string): Track => ({ key, title: key, href: `/articles/${key}`, text: async () => key });

// The list the player plays (the queue, in the app): keys, "*" when listened.
let list: { track: Track; listened: boolean }[] = [];
player.use(() => list);
function queue(...keys: string[]) {
	list = keys.map((key) => ({ track: track(key.replace('*', '')), listened: key.endsWith('*') }));
	player.playlistChanged();
}

beforeEach(() => {
	player.stop();
	queue();
});

test('▶ with nothing loaded starts from the first not listened to yet', () => {
	queue('a*', 'b', 'c');
	expect(player.current).toBeNull();
	void player.toggle();
	expect(player.current?.key).toBe('b');
	expect(player.status).toBe('loading');
});

test('a completed queue waits for an explicit replay', () => {
	queue('a*', 'b*');
	expect(player.queueComplete).toBe(true);
	void player.toggle();
	expect(player.current).toBeNull();
	void player.replayQueue();
	expect(player.current?.key).toBe('a');
});

test('next skips the listened ones, previous goes back one row', () => {
	queue('a', 'b*', 'c', 'd');
	void player.start(list[0].track);
	player.next();
	expect(player.current?.key).toBe('c');
	player.previous();
	expect(player.current?.key).toBe('b');
	// At the top: the same one again.
	player.previous();
	player.previous();
	expect(player.current?.key).toBe('a');
	player.previous();
	expect(player.current?.key).toBe('a');
});

test('the next one follows the order of the list as it is now', () => {
	queue('a', 'b', 'c');
	void player.start(list[0].track);
	queue('a', 'c', 'b');
	expect(player.hasNext).toBe(true);
	player.next();
	expect(player.current?.key).toBe('c');
});

test('the current one leaving the list (archived): the next is the one after it', () => {
	queue('a', 'b', 'c');
	void player.start(list[1].track);
	queue('a', 'c');
	player.next();
	expect(player.current?.key).toBe('c');
});

test('a track not in the list plays alone; after the last one the player stops', () => {
	queue('a');
	void player.start(track('solo'));
	expect(player.hasNext).toBe(false);
	player.next();
	expect([player.current, player.status]).toEqual([null, 'idle']);

	void player.start(list[0].track);
	player.next();
	expect(player.current).toBeNull();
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
			.mockResolvedValueOnce(reply(200, { text: 'The summary' }));
		vi.stubGlobal('fetch', fetch);

		const text = summaryTrack({ id: 7, title: 'Sette' }).text(new AbortController().signal);
		await vi.advanceTimersByTimeAsync(6000);
		expect(await text).toBe('The summary');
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
		await expect(summaryTrack({ id: 8, title: 'Otto' }).text(abort.signal)).rejects.toThrow('not available');
	});

	test('its key is the article page, as the queue entry', () => {
		expect(summaryTrack({ id: 7, title: 'Sette' }).key).toBe('/articles/7');
	});

	test('a summary still pending after the deadline fails with a useful message', async () => {
		vi.useFakeTimers();
		vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(reply(202, { pending: true }))));
		const text = summaryTrack({ id: 7, title: 'Sette' }).text(new AbortController().signal);
		const failed = expect(text).rejects.toThrow('The summary is still being written');
		await vi.advanceTimersByTimeAsync(10 * 60_000);
		await failed;
	});
});
