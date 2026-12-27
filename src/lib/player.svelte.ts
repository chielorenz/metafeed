// One voice player for the whole app: it lives outside the pages, so the
// reading goes on while navigating. The layout shows it as a bar that opens
// into the queue. Like a music player: what plays now (`current`), what plays
// next (`queue`, in order, editable) and what was played (`history`, for "back").
// They are kept in the browser, so a reload does not lose them.
//
// How it sounds: the voice writes the text in pieces of a few sentences,
// appended as they come to one continuous stream (AudioStream) played by one
// <audio> element, for the whole session. Android Chrome silences audio that
// starts with the screen off, but lets audio already playing go on (with
// controls in the notifications): so the next track is appended to the same
// stream once the current one is written, and the player follows the playback
// position to know which track is playing ("segments"). Skipping cuts what is
// not played yet and appends the new track there. Where the stream is not
// supported (iPhone) the pieces play as WAV files in a row, and the next track
// is prepared while the current one plays.
import { sendRead } from './articles.js';
import { AudioStream, streamSupported } from './audio-stream.js';
import { playerLog } from './player-log.svelte.js';
import { forSpeech, speechPieces } from './speech.js';
import { loadVoice, loadWavEncoder } from './voice.js';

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
	/** What it reads, to keep it across reloads (without it, it is not kept). */
	source?: TrackSource;
};

/** An article's summary, or a text as it is (the recap, an answer). */
type TrackSource = { article: number } | { text: string };
type SavedTrack = { key: string; title: string; href: string; source: TrackSource };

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
export function summaryTrack(
	article: { id: number; title: string },
	// Listening to the summary is reading the article.
	onstart: () => void = () => sendRead(article.id)
): Track {
	const href = `/articles/${article.id}`;
	return {
		key: href,
		title: article.title,
		href,
		source: { article: article.id },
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

/** A text read as it is: the recap, an answer, the summary on its page. */
export function textTrack(track: { key: string; title: string; href: string; text: string }): Track {
	return { ...track, source: { text: track.text }, text: async () => track.text };
}

/** What to keep of the tracks: the ones that can be made again. */
export function saveTracks(tracks: Track[]): SavedTrack[] {
	return tracks.flatMap(({ key, title, href, source }) => (source ? [{ key, title, href, source }] : []));
}

/** The kept tracks made again; anything odd (an older format) is dropped. */
export function restoreTracks(saved: unknown): Track[] {
	if (!Array.isArray(saved)) return [];
	return saved.flatMap((t: Partial<SavedTrack>) => {
		if (typeof t?.title !== 'string' || typeof t.key !== 'string' || typeof t.href !== 'string') return [];
		const source = t.source as Partial<{ article: unknown; text: unknown }> | undefined;
		if (typeof source?.article === 'number') return [summaryTrack({ id: source.article, title: t.title })];
		if (typeof source?.text === 'string') return [textTrack({ key: t.key, title: t.title, href: t.href, text: source.text })];
		return [];
	});
}

const STORAGE_KEY = 'metafeed.player';

/**
 * A track turned into sound: the text fetched, then written by the voice
 * piece by piece (samples at `sampleRate`). It goes on by itself, ahead of
 * the playback; `cancel` stops it.
 */
class Rendering {
	readonly key: string;
	/** The text is here (from then on it waits for the voice). */
	hasText = false;
	/** All the pieces are ready (or it failed). */
	finished = false;
	readonly done: Promise<void>;
	/** Told when the text arrives and while the voice downloads (the player's label). */
	hooks: { ontext?: () => void; onprogress?: (share: number | null) => void } = {};

	sampleRate = 0;

	#abort = new AbortController();
	#pieces: Float32Array[] = [];
	#error: unknown;
	#wake: (() => void) | undefined;

	constructor(track: Track) {
		this.key = track.key;
		this.done = this.#render(track);
	}

	async #render(track: Track) {
		const signal = this.#abort.signal;
		try {
			const text = await track.text(signal);
			signal.throwIfAborted();
			this.hasText = true;
			this.hooks.ontext?.();
			const tts = await loadVoice((p) => {
				if (p.file === 'weights' && p.total && !p.cached) this.hooks.onprogress?.(p.loaded / p.total);
			});
			this.hooks.onprogress?.(null);
			this.sampleRate = tts.sampleRate;
			const pieces = speechPieces(forSpeech(text));
			playerLog.add(`«${track.title}»: testo pronto, ${pieces.length} pezzi`);
			for (const [i, piece] of pieces.entries()) {
				signal.throwIfAborted();
				const start = performance.now();
				const pcm = await tts.synth(piece, { signal });
				signal.throwIfAborted();
				const took = (performance.now() - start) / 1000;
				const seconds = pcm.length / tts.sampleRate;
				playerLog.add(
					`pezzo ${i + 1}/${pieces.length} pronto: ${seconds.toFixed(1)} s di audio in ${took.toFixed(1)} s (${piece.length} caratteri)`
				);
				this.#pieces.push(pcm);
				this.#notify();
			}
		} catch (error) {
			if (!signal.aborted) playerLog.add(`generazione fallita: ${describe(error)}`);
			this.#error = error;
		} finally {
			this.finished = true;
			this.#notify();
		}
	}

	#notify() {
		const wake = this.#wake;
		this.#wake = undefined;
		wake?.();
	}

	/** The samples of piece `i`, once ready; null after the last one. */
	async piece(i: number): Promise<Float32Array | null> {
		while (i >= this.#pieces.length) {
			if (this.#error !== undefined) throw this.#error;
			if (this.finished) return null;
			await new Promise<void>((resolve) => (this.#wake = resolve));
		}
		return this.#pieces[i];
	}

	cancel() {
		this.#abort.abort();
		this.#pieces = [];
	}
}

// Chrome stops a little before the end of what is appended (about 0.1 s):
// that close, the last track has ended.
const END_SLACK = 0.3;

/** A track in the stream: where it starts, and ends once all written. */
type Segment = { track: Track; rendering: Rendering; start: number; end: number | null; cancelled: boolean };

// Resolves when `audio` finishes the file it plays; rejects if the file
// cannot be played, or on abort.
const ended = (audio: HTMLAudioElement, signal: AbortSignal) =>
	new Promise<void>((resolve, reject) => {
		const stop = new AbortController();
		const settle = (fn: () => void) => () => (stop.abort(), fn());
		const options = { signal: stop.signal };
		audio.addEventListener('ended', settle(resolve), options);
		audio.addEventListener('error', settle(() => reject(audio.error ?? new Error('Audio non riproducibile'))), options);
		signal.addEventListener('abort', settle(() => reject(signal.reason)), options);
	});

const describe = (error: unknown) =>
	error instanceof Error ? `${error.name}: ${error.message}` : String(error);

// The <audio> element's own events: a pause or a stall the player did not ask for.
function watchAudio(audio: HTMLAudioElement) {
	for (const type of ['pause', 'stalled', 'suspend', 'waiting', 'error']) {
		audio.addEventListener(type, () => {
			if (type === 'suspend' && audio.readyState >= 3) return; // fully loaded: normal
			playerLog.add(`audio: ${type}${type === 'error' ? ` (${audio.error?.message || audio.error?.code})` : ''}`);
		});
	}
}

class Player {
	status = $state<Status>('idle');
	/** Share of the model downloaded, while it downloads the first time. */
	progress = $state<number | null>(null);
	error = $state('');
	current = $state<Track | null>(null);
	queue = $state<Track[]>([]);
	history = $state<Track[]>([]);

	// Waiting for the current track's text (a summary may still be written).
	#fetching = $state(false);
	#abort: AbortController | undefined;
	#run = 0;
	#audio: HTMLAudioElement | undefined;
	// The session's stream; the current track, and the next one once appended.
	#stream: AudioStream | undefined;
	#segments: Segment[] = [];
	#lookingAhead = false;
	// Without the stream: the current track's WAV files, freed when it stops.
	#urls: string[] = [];
	// The current track's sound, and (without the stream) the next one's.
	#rendering: Rendering | undefined;
	#upcoming: Rendering | undefined;

	constructor() {
		if (typeof window === 'undefined') return;
		this.#restore();
		// Kept at every change of what plays, of the queue and of the history.
		$effect.root(() => {
			$effect(() => {
				const saved = {
					current: saveTracks(this.current ? [this.current] : []),
					queue: saveTracks(this.queue),
					history: saveTracks(this.history)
				};
				try {
					localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
				} catch {
					// Private mode or full: it just is not kept.
				}
			});
		});
	}

	// After a reload: the same tracks, stopped (▶ starts the current one again).
	#restore() {
		try {
			const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
			this.current = restoreTracks(saved.current)[0] ?? null;
			this.queue = restoreTracks(saved.queue);
			this.history = restoreTracks(saved.history).slice(-HISTORY);
		} catch {
			// Nothing kept, or unreadable: an empty player.
		}
		this.#updateSession();
	}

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
		playerLog.add('pausa');
		this.#audio?.pause();
		this.status = 'paused';
		this.#playbackState('paused');
	}

	async resume() {
		if (this.status !== 'paused') return;
		playerLog.add('ripresa');
		// Between two pieces there is no file yet: the next one starts by itself.
		if (this.#audio?.src) await this.#audio.play();
		this.status = 'playing';
		this.#playbackState('playing');
	}

	/** Stops the current one; the queue stays. */
	stop() {
		if (this.current) playerLog.add('stop');
		this.#halt();
		this.#upcoming?.cancel();
		this.#upcoming = undefined;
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
		this.#queueChanged();
	}

	dequeue(key: string) {
		this.queue = this.queue.filter((t) => t.key !== key);
		this.#updateSession();
		this.#queueChanged();
	}

	/** Moves the track at `from` to `to` (indexes in the queue). */
	move(from: number, to: number) {
		if (to < 0 || to >= this.queue.length || from === to) return;
		const queue = [...this.queue];
		const [track] = queue.splice(from, 1);
		queue.splice(to, 0, track);
		this.queue = queue;
		this.#queueChanged();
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
		// Its sound may be ready already: prepared, or appended ahead in the stream.
		const ready = [this.#upcoming, ...this.#segments.map((s) => s.rendering)].find((r) => r?.key === track.key);
		this.#halt(ready);
		if (this.#upcoming !== ready) this.#upcoming?.cancel();
		this.#upcoming = undefined;
		const run = this.#run;
		this.current = track;
		Object.assign(this, { error: '', status: 'loading' });
		const abort = (this.#abort = new AbortController());

		const rendering = ready ?? new Rendering(track);
		this.#rendering = rendering;
		playerLog.add(`«${track.title}»: avvio${rendering.hasText ? ' (già preparato)' : ''}`);
		rendering.hooks = {
			ontext: () => run === this.#run && (this.#fetching = false),
			onprogress: (share) => run === this.#run && (this.progress = share)
		};
		this.#fetching = !rendering.hasText;

		try {
			if (streamSupported()) await this.#playStream(track, rendering, run);
			else await this.#playFiles(track, rendering, run, abort.signal);
		} catch (error) {
			if (run !== this.#run) return;
			console.error(error);
			playerLog.add(`«${track.title}»: errore, ${describe(error)}`);
			// A failed one with more in the queue is skipped; otherwise it stays,
			// with the error, to retry.
			if (this.queue.length) return this.next();
			this.#halt();
			this.status = 'error';
			this.error = error instanceof Error ? error.message : String(error);
		}
	}

	// The <audio> element, made once: it follows the playback position.
	#element() {
		if (this.#audio) return this.#audio;
		const audio = (this.#audio = new Audio());
		watchAudio(audio);
		for (const type of ['timeupdate', 'waiting']) audio.addEventListener(type, () => this.#follow());
		audio.addEventListener('error', () => {
			// A broken stream is not used again: the next play makes a new one.
			if (this.#stream) this.#stream = undefined;
		});
		return audio;
	}

	// Plays what the element has (unless paused meanwhile); the first time,
	// the track has started.
	async #play(audio: HTMLAudioElement, track: Track, what: string) {
		if (this.status !== 'paused') {
			try {
				await audio.play();
			} catch (error) {
				playerLog.add(`play rifiutato (${what}): ${describe(error)}`);
				throw error;
			}
		}
		if (this.status === 'loading') {
			this.status = 'playing';
			this.#updateSession();
			this.#playbackState('playing');
			track.onstart?.();
		}
	}

	// ---- with the stream

	// The track now: what was not played yet is cut, the track goes there.
	async #playStream(track: Track, rendering: Rendering, run: number) {
		const audio = this.#element();
		if (!this.#stream) {
			this.#stream = new AudioStream();
			audio.src = this.#stream.url;
			playerLog.add('flusso nuovo');
		}
		const at = audio.currentTime;
		await this.#stream.cut(at);
		if (run !== this.#run) return;
		const segment: Segment = { track, rendering, start: at, end: null, cancelled: false };
		this.#segments = [segment];
		await this.#feed(segment, run, () => this.#play(audio, track, 'flusso'));
		this.#lookAhead(run);
	}

	// Appends a track's pieces to the stream as the voice writes them.
	async #feed(segment: Segment, run: number, onfirst?: () => Promise<void>) {
		const stream = this.#stream!;
		const live = () => run === this.#run && !segment.cancelled;
		for (let i = 0; ; i++) {
			const pcm = await segment.rendering.piece(i);
			if (!live()) return;
			if (!pcm) break;
			await stream.append(pcm, segment.rendering.sampleRate);
			if (!live()) return;
			playerLog.add(`«${segment.track.title}»: pezzo ${i + 1} nel flusso`);
			if (i === 0) await onfirst?.();
		}
		await stream.seal();
		if (live()) segment.end = stream.end;
	}

	// Once the current track is all in the stream, the first in the queue goes
	// after it, so the playback goes on by itself (with the screen off too).
	#lookAhead(run: number) {
		const [current, ahead] = this.#segments;
		const track = this.queue[0];
		if (run !== this.#run || this.#lookingAhead || !current || current.end === null || ahead || !track) return;
		this.#lookingAhead = true;
		const segment: Segment = { track, rendering: new Rendering(track), start: current.end, end: null, cancelled: false };
		this.#segments.push(segment);
		playerLog.add(`«${track.title}»: in coda nel flusso`);
		this.#feed(segment, run)
			.catch((error) => {
				if (run !== this.#run || segment.cancelled) return;
				// Skipped, as a failed track is when more follow.
				playerLog.add(`«${track.title}»: errore, saltato (${describe(error)})`);
				this.#dropAhead();
				this.queue = this.queue.filter((t) => t.key !== track.key);
			})
			.finally(() => {
				this.#lookingAhead = false;
				// It may be playing already, or have been replaced: the next one.
				this.#lookAhead(run);
			});
	}

	// The track appended ahead is no longer next (queue changed, or failed).
	#dropAhead() {
		const ahead = this.#segments[1];
		if (!ahead) return;
		ahead.cancelled = true;
		ahead.rendering.cancel();
		this.#segments = this.#segments.slice(0, 1);
		void this.#stream?.cut(ahead.start).catch(() => {});
	}

	#queueChanged() {
		if (!streamSupported()) return this.#prepare();
		const ahead = this.#segments[1];
		if (ahead && ahead.track.key !== this.queue[0]?.key) this.#dropAhead();
		this.#lookAhead(this.#run);
	}

	// Where the playback is: into the next track (it becomes the current one),
	// or at the end of the last one.
	#follow() {
		const audio = this.#audio;
		const [current, ahead] = this.#segments;
		if (!audio || !this.#stream || !current) return;
		const at = audio.currentTime;
		if (ahead && at > ahead.start + 0.05) {
			playerLog.add(`«${ahead.track.title}»: avvio (nel flusso)`);
			this.#remember(current.track);
			this.#segments = [ahead];
			this.current = ahead.track;
			this.queue = this.queue.filter((t) => t.key !== ahead.track.key);
			this.#rendering = ahead.rendering;
			ahead.track.onstart?.();
			this.#updateSession();
			void this.#stream.trim(ahead.start - 1).catch(() => {});
			this.#lookAhead(this.#run);
		} else if (!ahead && !this.queue.length && current.end !== null && at >= current.end - END_SLACK) {
			playerLog.add(`«${current.track.title}»: finito`);
			this.#remember(current.track);
			this.#segments = [];
			this.#rendering = undefined;
			audio.pause();
			this.current = null;
			this.status = 'idle';
			this.#playbackState('none');
			this.#updateSession();
		}
	}

	// ---- without the stream: one WAV file per piece, in a row

	async #playFiles(track: Track, rendering: Rendering, run: number, signal: AbortSignal) {
		// Once it is all written, the voice is free for the next one.
		void rendering.done.then(() => run === this.#run && this.#prepare());
		const encodeWav = await loadWavEncoder();
		const audio = this.#element();
		for (let i = 0, pcm = await rendering.piece(0); pcm; pcm = await rendering.piece(++i)) {
			if (run !== this.#run) return;
			const url = URL.createObjectURL(encodeWav(pcm, rendering.sampleRate));
			this.#urls.push(url);
			audio.src = url;
			await this.#play(audio, track, `pezzo ${i + 1}`);
			await ended(audio, signal);
		}
		if (run !== this.#run) return;
		playerLog.add(`«${track.title}»: finito`);
		this.next();
	}

	// The first in the queue starts being written, once the current one is
	// done (one at a time: the voice is one), so it plays without a wait.
	#prepare() {
		const next = this.queue[0];
		if (this.#upcoming && this.#upcoming.key === next?.key) return;
		this.#upcoming?.cancel();
		this.#upcoming = undefined;
		if (next && this.#rendering?.finished) this.#upcoming = new Rendering(next);
	}

	// Stops what is playing now (keeping `keep`, a sound to reuse), nothing
	// else. The stream stays: the next track cuts it where it is.
	#halt(keep?: Rendering) {
		this.#run++;
		this.#abort?.abort();
		this.#fetching = false;
		for (const rendering of [this.#rendering, ...this.#segments.map((s) => s.rendering)]) {
			if (rendering !== keep) rendering?.cancel();
		}
		for (const segment of this.#segments) segment.cancelled = true;
		this.#segments = [];
		this.#lookingAhead = false;
		this.#rendering = undefined;
		if (this.#audio) {
			this.#audio.pause();
			if (!this.#stream) {
				for (const url of this.#urls) URL.revokeObjectURL(url);
				this.#urls = [];
				this.#audio.removeAttribute('src');
				this.#audio.load();
			}
		}
		this.progress = null;
	}

	// Lock screen: title and the buttons that make sense now.
	#updateSession() {
		if (!('mediaSession' in navigator)) return;
		const session = navigator.mediaSession;
		session.metadata = this.current ? new MediaMetadata({ title: this.current.title, artist: 'Metafeed' }) : null;
		// Logged: a pause from the system (call, headphones) comes this way too.
		const action = (name: string, run: () => void) => () => (playerLog.add(`schermata di blocco: ${name}`), run());
		session.setActionHandler('play', action('play', () => void this.toggle()));
		session.setActionHandler('pause', action('pausa', () => void this.pause()));
		session.setActionHandler('stop', action('stop', () => this.stop()));
		session.setActionHandler('nexttrack', this.queue.length ? action('successivo', () => this.next()) : null);
		session.setActionHandler('previoustrack', this.current ? action('precedente', () => this.previous()) : null);
	}

	#playbackState(state: MediaSessionPlaybackState) {
		if ('mediaSession' in navigator) navigator.mediaSession.playbackState = state;
	}
}

export const player = new Player();
