// The player with a fake voice and a fake <audio>: the pieces play in order,
// the next track is prepared while the current one plays, pause and errors.
import { afterAll, afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

// About 4 ms of audio per character: long enough for whole MP3 frames.
const synth = vi.fn(async (text: string) => new Float32Array(text.length * 100));
vi.mock('./voice.js', () => ({
	loadVoice: async () => ({ sampleRate: 24000, synth }),
	loadWavEncoder: async () => (pcm: Float32Array) => new Blob([String(pcm.length)])
}));

class FakeAudio extends EventTarget {
	static last: FakeAudio;
	src = '';
	currentTime = 0;
	error = null;
	played: string[] = [];
	paused = true;
	constructor() {
		super();
		FakeAudio.last = this;
	}
	async play() {
		this.paused = false;
		this.played.push(this.src);
	}
	pause() {
		this.paused = true;
	}
	removeAttribute() {
		this.src = '';
	}
	load() {}
	finish() {
		this.dispatchEvent(new Event('ended'));
	}
}
vi.stubGlobal('Audio', FakeAudio);
afterAll(() => vi.unstubAllGlobals());

const { player } = await import('./player.svelte.js');
const { textTrack } = await import('./player-track.js');

// Two pieces: the first (at least 120 characters), then the rest.
const long = `${'Prima frase abbastanza lunga da sola. '.repeat(4)}${'Seconda parte, lunga anche lei. '.repeat(4)}`;
const track = (key: string, text = long, onstart?: () => void) => ({
	...textTrack({ key, title: key, href: '/', text }),
	onstart
});

beforeEach(() => {
	player.clear();
	synth.mockClear();
});

test('plays the pieces in order, then the next track, prepared meanwhile', async () => {
	const started = vi.fn();
	void player.start(track('a', long, started));
	player.enqueue(track('b', 'Breve.'));

	await vi.waitFor(() => expect(player.status).toBe('playing'));
	const audio = FakeAudio.last;
	expect(audio.played).toHaveLength(1);
	expect(started).toHaveBeenCalledTimes(1);

	// All of "a" is written, and "b" too, before "a" ends.
	await vi.waitFor(() => expect(synth.mock.calls.map(([text]) => text).at(-1)).toBe('Breve.'));
	expect(synth).toHaveBeenCalledTimes(3);

	audio.finish();
	await vi.waitFor(() => expect(audio.played).toHaveLength(2));
	expect(player.current?.key).toBe('a');

	audio.finish();
	await vi.waitFor(() => expect(player.current?.key).toBe('b'));
	await vi.waitFor(() => expect(audio.played).toHaveLength(3));
	// Not written again.
	expect(synth).toHaveBeenCalledTimes(3);

	audio.finish();
	await vi.waitFor(() => expect(player.status).toBe('idle'));
	expect(player.history.map((t) => t.key)).toEqual(['a', 'b']);
});

test('pause and resume act on the audio', async () => {
	void player.start(track('a', 'Breve.'));
	await vi.waitFor(() => expect(player.status).toBe('playing'));
	await player.pause();
	expect([player.status, FakeAudio.last.paused]).toEqual(['paused', true]);
	await player.resume();
	expect([player.status, FakeAudio.last.paused]).toEqual(['playing', false]);
});

test('a track whose text fails shows the error, or is skipped if more follow', async () => {
	const broken = { key: 'x', title: 'x', href: '/', text: async () => Promise.reject(new Error('Niente testo')) };
	void player.start(broken);
	await vi.waitFor(() => expect(player.status).toBe('error'));
	expect(player.error).toBe('Niente testo');

	player.enqueue(track('b', 'Breve.'));
	void player.start(broken);
	await vi.waitFor(() => expect(player.current?.key).toBe('b'));
});

// A MediaSource that records what is appended: the stream used where
// supported. Its clock: each append adds one second where the last one ended
// (or where timestampOffset puts it); a cut drops the end.
class FakeSourceBuffer extends EventTarget {
	mode = 'segments';
	appended: Uint8Array[] = [];
	removed: number[] = [];
	#end = 0;
	#next = 0;
	get buffered() {
		const end = this.#end;
		return { length: end > 0 ? 1 : 0, start: () => 0, end: () => end };
	}
	set timestampOffset(at: number) {
		this.#next = at;
	}
	appendBuffer(bytes: Uint8Array) {
		this.appended.push(bytes);
		this.#end = this.#next += 1;
		setTimeout(() => this.dispatchEvent(new Event('updateend')));
	}
	remove(from: number, to: number) {
		// Only cuts of the end count (trimming the beginning keeps the end).
		if (to === Infinity) {
			if (from > 0) this.removed.push(from);
			this.#end = Math.min(this.#end, from);
		}
		setTimeout(() => this.dispatchEvent(new Event('updateend')));
	}
}
class FakeMediaSource extends EventTarget {
	static made = 0;
	static last: FakeMediaSource;
	static isTypeSupported = (type: string) => type === 'audio/mpeg';
	buffer = new FakeSourceBuffer();
	constructor() {
		super();
		FakeMediaSource.made++;
		FakeMediaSource.last = this;
		// Opens once an element uses it.
		setTimeout(() => this.dispatchEvent(new Event('sourceopen')));
	}
	addSourceBuffer() {
		return this.buffer;
	}
}

describe('with the stream (Android Chrome)', () => {
	// The player's one <audio> element (made at its first play).
	const audio = () => FakeAudio.last;
	const buffer = () => FakeMediaSource.last.buffer;
	const end = () => buffer().buffered.end();
	// The playback gets to `at` seconds.
	const playTo = (at: number) => {
		audio().currentTime = at;
		audio().dispatchEvent(new Event('timeupdate'));
	};
	// Until nothing more is appended (the voice is fast here).
	const settled = async () => {
		for (let last = -1; last !== end(); ) {
			last = end();
			await new Promise((resolve) => setTimeout(resolve, 30));
		}
	};

	beforeEach(() => {
		vi.stubGlobal('MediaSource', FakeMediaSource);
		vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:stream');
		if (audio()) audio().currentTime = 0;
	});
	afterEach(() => {
		player.clear();
		vi.unstubAllGlobals();
		vi.stubGlobal('Audio', FakeAudio);
		vi.restoreAllMocks();
	});

	test('one stream: the next track is appended after the current one and follows by itself', async () => {
		const started = vi.fn();
		void player.start(track('a'));
		player.enqueue(track('b', 'Breve.', started));
		await vi.waitFor(() => expect(player.status).toBe('playing'));
		const made = FakeMediaSource.made;
		const plays = audio().played.length;
		expect(buffer().mode).toBe('sequence');
		const bytes = buffer().appended.find((b) => b.length > 0)!;
		expect([bytes[0], bytes[1] & 0xe0]).toEqual([0xff, 0xe0]); // MP3 frame sync

		// "a" and then "b" are in the stream; "a" is still the one playing.
		await settled();
		expect(synth.mock.calls.at(-1)?.[0]).toBe('Breve.');
		expect(player.current?.key).toBe('a');
		expect(started).not.toHaveBeenCalled();

		// The playback gets into "b" (its last second): it is the current one now.
		playTo(end() - 0.5);
		expect(player.current?.key).toBe('b');
		expect(player.queue).toEqual([]);
		expect(player.history.map((t) => t.key)).toEqual(['a']);
		expect(started).toHaveBeenCalledTimes(1);

		// The end of the last one: the player stops, the stream stays.
		playTo(end());
		expect([player.status, player.current]).toEqual(['idle', null]);
		expect(audio().paused).toBe(true);
		// Never another file, nor another play: one stream, playing on.
		expect(FakeMediaSource.made).toBe(made);
		expect(audio().played.length).toBe(plays);
	});

	test('skipping cuts what is not played yet and goes on in the same stream', async () => {
		void player.start(track('a'));
		player.enqueue(track('b', 'Breve.'));
		player.enqueue(track('c', 'Altro.'));
		await vi.waitFor(() => expect(player.status).toBe('playing'));
		await settled();
		const made = FakeMediaSource.made;

		playTo(1.5);
		player.next();
		await vi.waitFor(() => expect(player.status).toBe('playing'));
		expect(player.current?.key).toBe('b');
		expect(buffer().removed.at(-1)).toBe(1.5);
		expect(FakeMediaSource.made).toBe(made);
	});

	test('the track appended ahead is replaced when the queue changes', async () => {
		void player.start(track('a'));
		player.enqueue(track('b', 'Breve.'));
		player.enqueue(track('c', 'Altro.'));
		await vi.waitFor(() => expect(player.status).toBe('playing'));
		await settled();
		const before = synth.mock.calls.length;
		const cuts = buffer().removed.length;

		player.dequeue('b');
		// "b" is cut from the stream, "c" written and appended in its place.
		await settled();
		expect(synth.mock.calls.slice(before).map(([text]) => text)).toEqual(['Altro.']);
		expect(buffer().removed.length).toBe(cuts + 1);
		playTo(end() - 0.5);
		expect(player.current?.key).toBe('c');
	});
});
