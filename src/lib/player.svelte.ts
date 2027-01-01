// One voice player for the whole app: it lives outside the pages, so the
// reading goes on while navigating. The layout shows it as a bar; the list it
// plays is the listening queue (the player panel, kept on the server), given by
// `use`. It plays from top to bottom, skipping what was listened to already;
// a track started from a page and not in the queue plays alone.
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
import { AudioStream, streamSupported } from './audio-stream.js';
import { withLeadIn, type LeadIn } from './lead-in.js';
import type { Track } from './player-track.js';
import { forSpeech, speechPieces } from './speech.js';
import { loadVoice, loadWavEncoder } from './voice.js';
import { m } from '#lib/i18n/index.js';

type Status = 'idle' | 'loading' | 'playing' | 'paused' | 'error';

/** A row of the list the player plays. */
export type PlaylistItem = { track: Track; listened: boolean };

type Bookmark = { version: number; piece: number };

function bookmark(key: string, value?: Bookmark | null): Bookmark | null {
	try {
		const storage = globalThis.window?.localStorage;
		if (!storage) return null;
		const storageKey = `metafeed:playback:${key}`;
		if (value === undefined) return JSON.parse(storage.getItem(storageKey) ?? 'null');
		if (value === null) storage.removeItem(storageKey);
		else storage.setItem(storageKey, JSON.stringify(value));
	} catch {
		// Storage can be unavailable in the browser.
	}
	return null;
}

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
	firstPiece = 0;
	totalPieces = 0;
	version = 0;

	#abort = new AbortController();
	#pieces: Float32Array[] = [];
	#error: unknown;
	#wake: (() => void) | undefined;

	/** `leadIn`: what plays before the voice (see lead-in.ts). */
	constructor(track: Track, leadIn: LeadIn = 'start', restart = false) {
		this.key = track.key;
		this.done = this.#render(track, leadIn, restart);
	}

	async #render(track: Track, leadIn: LeadIn, restart: boolean) {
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
			this.totalPieces = pieces.length;
			for (let i = 0; i < text.length; i++) this.version = (Math.imul(this.version, 31) + text.charCodeAt(i)) | 0;
			const saved = restart ? null : bookmark(this.key);
			if (saved?.version === this.version && Number.isInteger(saved.piece) && saved.piece > 0 && saved.piece < pieces.length) {
				this.firstPiece = saved.piece;
			}
			for (const piece of pieces.slice(this.firstPiece)) {
				signal.throwIfAborted();
				const pcm = await tts.synth(piece, { signal });
				signal.throwIfAborted();
				this.#pieces.push(this.#pieces.length ? pcm : withLeadIn(pcm, tts.sampleRate, leadIn));
				this.#notify();
			}
		} catch (error) {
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
type Segment = { track: Track; rendering: Rendering; start: number; end: number | null; pieceEnds: number[]; cancelled: boolean };

// Resolves when `audio` finishes the file it plays; rejects if the file
// cannot be played, or on abort.
const ended = (audio: HTMLAudioElement, signal: AbortSignal) =>
	new Promise<void>((resolve, reject) => {
		const stop = new AbortController();
		const settle = (fn: () => void) => () => (stop.abort(), fn());
		const options = { signal: stop.signal };
		audio.addEventListener('ended', settle(resolve), options);
		audio.addEventListener('error', settle(() => reject(audio.error ?? new Error('The audio cannot be played'))), options);
		signal.addEventListener('abort', settle(() => reject(signal.reason)), options);
	});

class Player {
	status = $state<Status>('idle');
	/** Share of the model downloaded, while it downloads the first time. */
	progress = $state<number | null>(null);
	error = $state('');
	current = $state<Track | null>(null);
	position = $state<number | null>(null);
	#completed = $state<ReadonlySet<string>>(new Set());

	isListened(key: string) {
		return this.#completed.has(key);
	}

	resetCompletion(key: string) {
		if (!this.#completed.has(key)) return;
		const completed = new Set(this.#completed);
		completed.delete(key);
		this.#completed = completed;
	}

	#savedPiece = -1;
	#filePiece = 0;

	#position(rendering: Rendering, index: number, fraction: number) {
		if (!rendering.totalPieces) return;
		const piece = index + rendering.firstPiece;
		this.position = (piece + Math.max(0, Math.min(1, fraction))) / rendering.totalPieces;
		if (this.#savedPiece === piece) return;
		this.#savedPiece = piece;
		bookmark(rendering.key, { version: rendering.version, piece });
	}

	#complete(track: Track) {
		bookmark(track.key, null);
		this.#completed = new Set([...this.#completed, track.key]);
		track.oncomplete?.();
	}

	// The list played (the queue); `playlistChanged` says when it changes.
	#source: () => PlaylistItem[] = () => [];
	// The current track is not in the list (started from a page): no next.
	#solo = false;
	// Where the current track was in the list, if it leaves it (archived).
	#lastIndex = -1;
	// Failed while prepared ahead: skipped until something is started again.
	#skipped = new Set<string>();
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

	/** The list to play, read again at every `playlistChanged`. */
	use(source: () => PlaylistItem[]) {
		this.#source = source;
	}

	/** The list changed (order, added, removed, listened): the next track may be another. */
	playlistChanged() {
		this.#queueChanged();
		this.#updateSession();
	}

	/** Something is being read (or prepared, or paused). */
	get active() {
		return this.status === 'loading' || this.status === 'playing' || this.status === 'paused';
	}

	/** Whether `key` is the track loaded now (playing, paused, loading or failed). */
	isCurrent(key: string) {
		return this.current?.key === key;
	}

	/** Shared loading and error text for the listening controls. */
	get notice() {
		if (this.status === 'error') return m.player.failed(this.error);
		if (this.status !== 'loading') return '';
		if (this.#fetching) return m.player.preparingText;
		return this.progress === null ? m.player.preparingVoice : m.player.downloading(Math.round(this.progress * 100));
	}

	/** What ▶ starts with nothing loaded: the first unplayed entry. */
	get first(): Track | null {
		const items = this.#source();
		return items.find((item) => !item.listened)?.track ?? null;
	}

	get queueComplete() {
		const items = this.#source();
		return items.length > 0 && items.every((item) => item.listened);
	}

	replayQueue() {
		const items = this.#source();
		if (!items.length) return;
		const completed = new Set(this.#completed);
		for (const { track } of items) {
			completed.delete(track.key);
			bookmark(track.key, null);
		}
		this.#completed = completed;
		return this.start(items[0].track);
	}

	// Where what follows the current track starts in the list: right after it,
	// or where it was if it left the list (archived while playing).
	#after(items: PlaylistItem[]) {
		const key = this.current?.key;
		const index = key ? items.findIndex((item) => item.track.key === key) : -1;
		return index === -1 ? Math.max(0, this.#lastIndex) : index + 1;
	}

	/** What plays after the current one: the next not listened to yet. */
	get #next(): Track | null {
		if (this.#solo || !this.current) return null;
		const items = this.#source();
		const from = this.#after(items);
		const next = items.find(
			(item, i) => i >= from && !item.listened && !this.#skipped.has(item.track.key) && item.track.key !== this.current?.key
		);
		return next?.track ?? null;
	}

	/** Whether a next track exists (⏭). */
	get hasNext() {
		return this.#next !== null;
	}

	// ---- what plays

	/** Reads `track` now: from the queue if it is there, else alone. */
	start(track: Track) {
		const items = this.#source();
		const index = items.findIndex((item) => item.track.key === track.key);
		this.#solo = index === -1;
		this.#lastIndex = index;
		this.#skipped.clear();
		return this.#load(track);
	}

	/** Play / pause; with nothing loaded, starts the queue. */
	toggle() {
		if (this.status === 'playing') return this.pause();
		if (this.status === 'paused') return this.resume();
		if (this.current) return this.#load(this.current);
		const first = this.first;
		if (first) void this.start(first);
	}

	/** The next in the queue, or the end. */
	next() {
		const track = this.#next;
		if (track) void this.#load(track);
		else this.#end();
	}

	/** The previous one in the queue; at the top (or alone), the current one from the start. */
	previous() {
		const items = this.#source();
		// The one before what follows the current track, the current one excluded.
		const before = this.#solo ? -1 : this.#after(items) - 1 - (this.#inList(items) ? 1 : 0);
		const track = before >= 0 ? items[before].track : this.current;
		if (track) void this.#load(track, true);
	}

	async pause() {
		if (this.status !== 'playing') return;
		this.#audio?.pause();
		this.status = 'paused';
		this.#playbackState('paused');
	}

	async resume() {
		if (this.status !== 'paused') return;
		// Between two pieces there is no file yet: the next one starts by itself.
		if (this.#audio?.src) await this.#audio.play();
		this.status = 'playing';
		this.#playbackState('playing');
	}

	/** Stops the current one; the queue stays. */
	stop() {
		this.#halt();
		this.#upcoming?.cancel();
		this.#upcoming = undefined;
		this.current = null;
		this.#solo = false;
		this.#lastIndex = -1;
		this.status = 'idle';
		this.#playbackState('none');
		this.#updateSession();
	}

	// ---- inside

	#end() {
		this.stop();
	}

	#inList(items: PlaylistItem[]) {
		return items.some((item) => item.track.key === this.current?.key);
	}

	// Where the current track is in the list, for when it leaves it.
	#remember() {
		if (this.#solo) return;
		const index = this.#source().findIndex((item) => item.track.key === this.current?.key);
		if (index !== -1) this.#lastIndex = index;
	}

	async #load(track: Track, restart = false) {
		// Its sound may be ready already: prepared, or appended ahead in the stream.
		const ready = restart ? undefined : [this.#upcoming, ...this.#segments.map((s) => s.rendering)].find((r) => r?.key === track.key);
		this.#halt(ready);
		if (this.#upcoming !== ready) this.#upcoming?.cancel();
		this.#upcoming = undefined;
		const run = this.#run;
		this.current = track;
		this.#remember();
		Object.assign(this, { error: '', status: 'loading' });
		const abort = (this.#abort = new AbortController());

		const rendering = ready ?? new Rendering(track, 'start', restart);
		this.#rendering = rendering;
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
			// A failed one with more in the queue is skipped; otherwise it stays,
			// with the error, to retry.
			if (this.#next) return this.next();
			this.#halt();
			this.status = 'error';
			this.error = error instanceof Error ? error.message : String(error);
		}
	}

	// The <audio> element, made once: it follows the playback position.
	#element() {
		if (this.#audio) return this.#audio;
		const audio = (this.#audio = new Audio());
		for (const type of ['timeupdate', 'waiting', 'ended']) audio.addEventListener(type, () => {
			if (this.#stream) this.#follow();
			else if (this.#rendering && Number.isFinite(audio.duration) && audio.duration > 0) {
				this.#position(this.#rendering, this.#filePiece, audio.currentTime / audio.duration);
			}
		});
		audio.addEventListener('error', () => {
			// A broken stream is not used again: the next play makes a new one.
			if (this.#stream) this.#stream = undefined;
		});
		return audio;
	}

	// Plays what the element has (unless paused meanwhile); the first time,
	// the track has started.
	async #play(audio: HTMLAudioElement, track: Track) {
		if (this.status !== 'paused') await audio.play();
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
		}
		const at = audio.currentTime;
		await this.#stream.cut(at);
		if (run !== this.#run) return;
		const segment: Segment = { track, rendering, start: at, end: null, pieceEnds: [], cancelled: false };
		this.#segments = [segment];
		await this.#feed(segment, run, () => this.#play(audio, track));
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
			segment.pieceEnds.push(stream.end);
			if (i === 0) await onfirst?.();
		}
		await stream.seal();
		if (live()) segment.end = stream.end;
	}

	// Once the current track is all in the stream, the first in the queue goes
	// after it, so the playback goes on by itself (with the screen off too).
	#lookAhead(run: number) {
		const [current, ahead] = this.#segments;
		const track = this.#next;
		if (run !== this.#run || this.#lookingAhead || !current || current.end === null || ahead || !track) return;
		this.#lookingAhead = true;
		const rendering = new Rendering(track, 'between');
		const segment: Segment = { track, rendering, start: current.end, end: null, pieceEnds: [], cancelled: false };
		this.#segments.push(segment);
		this.#feed(segment, run)
			.catch((error) => {
				if (run !== this.#run || segment.cancelled) return;
				// Skipped, as a failed track is when more follow.
				console.error(error);
				this.#dropAhead();
				this.#skipped.add(track.key);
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
		if (ahead && ahead.track.key !== this.#next?.key) this.#dropAhead();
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
			this.#complete(current.track);
			this.#savedPiece = -1;
			this.position = null;
			this.#segments = [ahead];
			this.current = ahead.track;
			this.#remember();
			this.#rendering = ahead.rendering;
			ahead.track.onstart?.();
			this.#updateSession();
			void this.#stream.trim(ahead.start - 1).catch(() => {});
			this.#lookAhead(this.#run);
		} else if (!ahead && !this.#next && current.end !== null && at >= current.end - END_SLACK) {
			this.#complete(current.track);
			this.position = null;
			this.#segments = [];
			this.#rendering = undefined;
			audio.pause();
			this.current = null;
			this.#solo = false;
			this.#lastIndex = -1;
			this.status = 'idle';
			this.#playbackState('none');
			this.#updateSession();
		}
		const segment = this.#segments[0];
		if (!segment) return;
		const index = segment.pieceEnds.findIndex((end) => end > at);
		if (index === -1) return;
		const start = segment.pieceEnds[index - 1] ?? segment.start;
		const duration = segment.pieceEnds[index] - start;
		if (duration > 0) this.#position(segment.rendering, index, (at - start) / duration);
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
			this.#filePiece = i;
			this.#position(rendering, i, 0);
			await this.#play(audio, track);
			await ended(audio, signal);
		}
		if (run !== this.#run) return;
		this.#complete(track);
		this.next();
	}

	// The first in the queue starts being written, once the current one is
	// done (one at a time: the voice is one), so it plays without a wait.
	#prepare() {
		const next = this.#next;
		if (this.#upcoming && this.#upcoming.key === next?.key) return;
		this.#upcoming?.cancel();
		this.#upcoming = undefined;
		if (next && this.#rendering?.finished) this.#upcoming = new Rendering(next, 'between');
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
		this.position = null;
		this.#savedPiece = -1;
	}

	// Lock screen: title and the buttons that make sense now.
	#updateSession() {
		if (!('mediaSession' in navigator)) return;
		const session = navigator.mediaSession;
		session.metadata = this.current ? new MediaMetadata({ title: this.current.title, artist: 'Metafeed' }) : null;
		session.setActionHandler('play', () => void this.toggle());
		session.setActionHandler('pause', () => void this.pause());
		session.setActionHandler('stop', () => this.stop());
		session.setActionHandler('nexttrack', this.#next ? () => this.next() : null);
		session.setActionHandler('previoustrack', this.current ? () => this.previous() : null);
	}

	#playbackState(state: MediaSessionPlaybackState) {
		if ('mediaSession' in navigator) navigator.mediaSession.playbackState = state;
	}
}

export const player = new Player();
