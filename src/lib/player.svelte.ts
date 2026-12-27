// One voice player for the whole app: it lives outside the pages, so the
// reading goes on while navigating. The layout shows it as a bar that opens
// into the queue. Like a music player: what plays now (`current`), what plays
// next (`queue`, in order, editable) and what was played (`history`, for "back").
import type { SpeechStream } from 'phonon-tts';
import { forSpeech } from './speech.js';
import { loadVoice } from './voice.js';

type Status = 'idle' | 'loading' | 'playing' | 'paused' | 'error';

/** Something to read: the text is fetched only when its turn comes. */
export type Track = {
	/** Identifies it, e.g. the article page or the text itself. */
	key: string;
	title: string;
	/** Page the text comes from. */
	href: string;
	/** The text; `signal` aborts when the player moves on before it arrives. */
	text: (signal: AbortSignal) => Promise<string>;
	/** When it starts playing (e.g. to mark the article read). */
	onstart?: () => void;
};

const HISTORY = 30;

// A summary still being written is asked for again this often, for this long.
const SUMMARY_POLL_MS = 3000;
const SUMMARY_WAIT_MS = 10 * 60_000;

const wait = (ms: number, signal: AbortSignal) =>
	new Promise<void>((resolve, reject) => {
		const timer = setTimeout(resolve, ms);
		signal.addEventListener('abort', () => (clearTimeout(timer), reject(signal.reason)), { once: true });
	});

/**
 * An article's summary as a track. Its key is the article page, wherever it
 * is played from (list or page), so it is the same track everywhere. The text
 * is fetched when its turn comes; one still being written (just asked for) is
 * waited for.
 */
export function summaryTrack(article: { id: number; title: string }, onstart?: () => void): Track {
	const href = `/articles/${article.id}`;
	return {
		key: href,
		title: article.title,
		href,
		text: async (signal) => {
			const until = Date.now() + SUMMARY_WAIT_MS;
			for (;;) {
				const response = await fetch(`/api/articles/${article.id}`, { signal });
				if (response.status === 202 && Date.now() < until) {
					await wait(SUMMARY_POLL_MS, signal);
					continue;
				}
				if (response.status === 404) throw new Error('Riassunto non disponibile');
				if (!response.ok) throw new Error(`HTTP ${response.status}`);
				return ((await response.json()) as { text: string }).text;
			}
		},
		onstart
	};
}

class Player {
	status = $state<Status>('idle');
	/** Share of the model downloaded, while it downloads the first time. */
	progress = $state<number | null>(null);
	error = $state('');
	current = $state<Track | null>(null);
	queue = $state<Track[]>([]);
	history = $state<Track[]>([]);

	#context: AudioContext | undefined;
	// Waiting for the current track's text (a summary may still be written).
	#fetching = $state(false);
	#abort: AbortController | undefined;
	#speech: SpeechStream | undefined;
	#run = 0;
	// Web Audio alone is not "media" for Android Chrome: with the screen off its
	// output is muted while the clock runs on, so the reading skips ahead. Sent
	// through an <audio> element with a Media Session, it plays like music, with
	// controls on the lock screen.
	#audio: HTMLAudioElement | undefined;

	get title() {
		return this.current?.title ?? '';
	}

	get href() {
		return this.current?.href ?? '';
	}

	/** Something is being read (or prepared, or paused). */
	get active() {
		return this.status === 'loading' || this.status === 'playing' || this.status === 'paused';
	}

	/** The player bar is shown: something is loaded or waiting in the queue. */
	get visible() {
		return Boolean(this.current) || this.queue.length > 0;
	}

	/** Whether `key` is the track loaded now (playing, paused, loading or failed). */
	isCurrent(key: string) {
		return this.current?.key === key;
	}

	/** While loading: what it is waiting for (the text, then the voice, downloaded once). */
	get loadingLabel() {
		if (this.status !== 'loading') return '';
		if (this.#fetching) return 'Preparo il testo…';
		return this.progress === null ? 'Preparo la voce…' : `Scarico la voce… ${Math.round(this.progress * 100)}%`;
	}

	isQueued(key: string) {
		return this.queue.some((t) => t.key === key);
	}

	// ---- what plays

	/** Reads `track` now; what was playing goes to the history, the queue stays. */
	start(track: Track) {
		if (this.current && this.current.key !== track.key) this.#remember(this.current);
		this.queue = this.queue.filter((t) => t.key !== track.key);
		return this.#load(track);
	}

	/** Play / pause; with nothing loaded, starts the queue. */
	toggle() {
		if (this.status === 'playing') return this.pause();
		if (this.status === 'paused') return this.resume();
		if (this.current) return this.#load(this.current);
		this.next();
	}

	/** The next in the queue, or the end. */
	next() {
		const [track, ...rest] = this.queue;
		if (this.current) this.#remember(this.current);
		this.queue = rest;
		if (track) void this.#load(track);
		else this.#end();
	}

	/** The previous one; with no history, the current one from the start. */
	previous() {
		const track = this.history.at(-1);
		if (!track) {
			if (this.current) void this.#load(this.current);
			return;
		}
		this.history = this.history.slice(0, -1);
		if (this.current) this.queue = [this.current, ...this.queue];
		void this.#load(track);
	}

	async pause() {
		if (this.status !== 'playing') return;
		this.#audio?.pause();
		await this.#context?.suspend();
		this.status = 'paused';
		this.#playbackState('paused');
	}

	async resume() {
		if (this.status !== 'paused') return;
		await this.#context?.resume();
		await this.#audio?.play();
		this.status = 'playing';
		this.#playbackState('playing');
	}

	/** Stops the current one; the queue stays. */
	stop() {
		this.#halt();
		this.current = null;
		this.status = 'idle';
		this.#playbackState('none');
	}

	/** Stops and empties everything. */
	clear() {
		this.queue = [];
		this.history = [];
		this.stop();
		this.#updateSession();
	}

	// ---- the queue

	/** Adds `track` at the end of the queue (nothing starts). */
	enqueue(track: Track) {
		if (this.current?.key === track.key || this.isQueued(track.key)) return;
		this.queue = [...this.queue, track];
		this.#updateSession();
	}

	dequeue(key: string) {
		this.queue = this.queue.filter((t) => t.key !== key);
		this.#updateSession();
	}

	/** Moves the track at `from` to `to` (indexes in the queue). */
	move(from: number, to: number) {
		if (to < 0 || to >= this.queue.length || from === to) return;
		const queue = [...this.queue];
		const [track] = queue.splice(from, 1);
		queue.splice(to, 0, track);
		this.queue = queue;
	}

	// ---- inside

	#remember(track: Track) {
		this.history = [...this.history.filter((t) => t.key !== track.key), track].slice(-HISTORY);
	}

	#end() {
		this.stop();
		this.#updateSession();
	}

	async #load(track: Track) {
		this.#halt();
		const run = this.#run;
		this.current = track;
		Object.assign(this, { error: '', status: 'loading' });
		this.#abort = new AbortController();
		try {
			this.#fetching = true;
			const text = await track.text(this.#abort.signal);
			if (run !== this.#run) return;
			this.#fetching = false;
			const tts = await loadVoice((p) => {
				if (p.file === 'weights' && p.total && !p.cached) this.progress = p.loaded / p.total;
			});
			this.progress = null;
			if (run !== this.#run) return;

			const ctx = new AudioContext({ sampleRate: tts.sampleRate });
			this.#context = ctx;
			const output = ctx.createMediaStreamDestination();
			this.#audio ??= new Audio();
			this.#audio.srcObject = output.stream;
			await this.#audio.play();
			this.#updateSession();
			this.#playbackState('playing');
			track.onstart?.();
			this.#speech = tts.stream(forSpeech(text));
			this.status = 'playing';
			let at = ctx.currentTime + 0.05;
			let last: AudioBufferSourceNode | undefined;
			for await (const pcm of this.#speech) {
				const buffer = ctx.createBuffer(1, pcm.length, tts.sampleRate);
				buffer.getChannelData(0).set(pcm);
				const source = ctx.createBufferSource();
				source.buffer = buffer;
				source.connect(output);
				at = Math.max(at, ctx.currentTime);
				source.start(at);
				at += buffer.duration;
				last = source;
			}
			if (run !== this.#run) return;
			if (last) last.onended = () => run === this.#run && this.next();
			else this.next();
		} catch (error) {
			if (run !== this.#run) return;
			console.error(error);
			// A failed one with more in the queue is skipped; otherwise it stays,
			// with the error, to retry.
			if (this.queue.length) return this.next();
			this.#halt();
			this.status = 'error';
			this.error = error instanceof Error ? error.message : String(error);
		}
	}

	// Stops what is playing now, nothing else.
	#halt() {
		this.#run++;
		this.#abort?.abort();
		this.#fetching = false;
		this.#speech?.cancel();
		this.#speech = undefined;
		void this.#context?.close();
		this.#context = undefined;
		if (this.#audio) {
			this.#audio.pause();
			this.#audio.srcObject = null;
		}
		this.progress = null;
	}

	// Lock screen: title and the buttons that make sense now.
	#updateSession() {
		if (!('mediaSession' in navigator)) return;
		const session = navigator.mediaSession;
		session.metadata = this.current ? new MediaMetadata({ title: this.current.title, artist: 'Metafeed' }) : null;
		session.setActionHandler('play', () => void this.toggle());
		session.setActionHandler('pause', () => void this.pause());
		session.setActionHandler('stop', () => this.stop());
		session.setActionHandler('nexttrack', this.queue.length ? () => this.next() : null);
		session.setActionHandler('previoustrack', this.current ? () => this.previous() : null);
	}

	#playbackState(state: MediaSessionPlaybackState) {
		if ('mediaSession' in navigator) navigator.mediaSession.playbackState = state;
	}
}

export const player = new Player();
