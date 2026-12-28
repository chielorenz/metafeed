import { articleHref, sendRead, type ReadySummary } from './articles.js';
import { m } from '#lib/i18n/index.js';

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

// A summary still being written is asked for again this often, for this long.
const SUMMARY_POLL_MS = 3000;
const SUMMARY_WAIT_MS = 10 * 60_000;

function wait(ms: number, signal: AbortSignal) {
	signal.throwIfAborted();
	return new Promise<void>((resolve, reject) => {
		const timer = setTimeout(() => {
			signal.removeEventListener('abort', abort);
			resolve();
		}, ms);
		function abort() {
			clearTimeout(timer);
			reject(signal.reason);
		}
		signal.addEventListener('abort', abort, { once: true });
	});
}

/**
 * An article's summary as a track. Its key is the article page, wherever it
 * is played from (list or page), so it is the same track everywhere. The text
 * is fetched when its turn comes; one still being written (just asked for) is
 * waited for.
 */
export function summaryTrack(
	article: ReadySummary,
	// Listening to the summary is reading the article.
	onstart: () => void = () => sendRead(article.id)
): Track {
	const href = articleHref(article.id);
	return {
		key: href,
		title: article.title,
		href,
		source: { article: article.id },
		text: async (signal) => {
			const until = Date.now() + SUMMARY_WAIT_MS;
			for (;;) {
				const response = await fetch(`/api/articles/${article.id}`, { signal });
				if (response.status === 202) {
					if (Date.now() >= until) throw new Error(m.player.stillWriting);
					await wait(SUMMARY_POLL_MS, signal);
					continue;
				}
				if (response.status === 404) throw new Error(m.player.unavailable);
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

export function savePlaylist(current: Track | null, queue: Track[], currentPosition: number, history: Track[]) {
	return {
		current: saveTracks(current ? [current] : []),
		currentPosition: saveTracks(queue.slice(0, currentPosition)).length,
		queue: saveTracks(queue),
		history: saveTracks(history)
	};
}

export function restorePlaylist(saved: {
	current?: unknown;
	queue?: unknown;
	currentPosition?: unknown;
	history?: unknown;
}) {
	const current = restoreTracks(saved.current)[0] ?? null;
	const rows: unknown[] = Array.isArray(saved.queue) ? saved.queue : [];
	const position = typeof saved.currentPosition === 'number' && Number.isInteger(saved.currentPosition)
		? Math.max(0, saved.currentPosition)
		: 0;
	const beforeCurrent = new Set(restoreTracks(rows.slice(0, position)).map((track) => track.key));
	const seen = new Set(current ? [current.key] : []);
	const queue = restoreTracks(rows).filter((track) => {
		if (seen.has(track.key)) return false;
		seen.add(track.key);
		return true;
	});

	return {
		current,
		queue,
		currentPosition: current ? queue.filter((track) => beforeCurrent.has(track.key)).length : 0,
		history: restoreTracks(saved.history)
	};
}
