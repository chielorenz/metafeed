import { articleHref, postRecapRead, RECAP_HREF, sendRead, type ReadySummary } from './articles.js';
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
	/** Called when audio starts. */
	onstart?: () => void;
	/** Called when audio reaches the end of the track. */
	oncomplete?: () => void;
};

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
export function summaryTrack(article: ReadySummary): Track {
	const href = articleHref(article.id);
	return {
		key: href,
		title: article.title,
		href,
		oncomplete: () => sendRead(article.id),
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
		}
	};
}

/** The recap: its current text is fetched when its turn comes. */
export function recapTrack(): Track {
	return {
		key: RECAP_HREF,
		title: m.nav.recap,
		href: RECAP_HREF,
		oncomplete: () => {
			void postRecapRead().catch(() => {});
		},
		text: async (signal) => {
			const response = await fetch('/api/recap', { signal });
			if (!response.ok) throw new Error(`HTTP ${response.status}`);
			return ((await response.json()) as { text: string }).text;
		}
	};
}

/** A text read as it is: the summary on an archived article's page. */
export function textTrack(track: { key: string; title: string; href: string; text: string }): Track {
	return { ...track, text: async () => track.text };
}
