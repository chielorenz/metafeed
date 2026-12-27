// The player with a fake voice and a fake <audio>: the pieces play in order,
// the next track is prepared while the current one plays, pause and errors.
import { afterAll, beforeEach, expect, test, vi } from 'vitest';

const synth = vi.fn(async (text: string) => new Float32Array(text.length));
vi.mock('./voice.js', () => ({
	loadVoice: async () => ({ sampleRate: 24000, synth }),
	loadWavEncoder: async () => (pcm: Float32Array) => new Blob([String(pcm.length)])
}));

class FakeAudio extends EventTarget {
	static last: FakeAudio;
	src = '';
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

const { player, textTrack } = await import('./player.svelte.js');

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
