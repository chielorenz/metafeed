import { m } from './i18n/index.js';

// Last fixes before the voice reads a text. The voice splits sentences at
// every dot, so "1.0" would be read "1", pause, "0": the dot becomes a word
// of the language ("1 point 0").
export function forSpeech(text: string, point = m.point) {
	return text.replace(/(\d)\.(?=\d)/g, `$1 ${point} `);
}

/**
 * The text in pieces of whole sentences, each played as an audio file of its
 * own while the voice writes the next ones. The first is short, so the reading
 * starts soon (but lasts a few seconds, about 15 characters a second: Android
 * shows the lock screen controls only for media of 5 seconds or more). Each
 * other piece is at most `growth` times the one before, up to `max`: the voice
 * writes it while the one before plays, so it is ready in time if the voice is
 * at least `growth` times faster than speech. A gap would stop the reading
 * with the screen off (Chrome freezes a page that is not playing).
 */
export function speechPieces(text: string, first = 120, max = 400, growth = 1.5) {
	const sentences = text
		.split(/(?<=[.!?…:;])\s+|\n+/)
		.map((s) => s.trim())
		.filter(Boolean);
	const pieces: string[] = [];
	let piece = '';
	for (const sentence of sentences) {
		const joined = piece ? `${piece} ${sentence}` : sentence;
		const previous = pieces.at(-1);
		if (!previous) {
			// The first: sentences until it is long enough.
			piece = joined;
			if (piece.length >= first) (pieces.push(piece), (piece = ''));
			continue;
		}
		// The others: as many sentences as fit (at least one).
		const limit = Math.min(max, previous.length * growth);
		if (piece && joined.length > limit) {
			pieces.push(piece);
			piece = sentence;
		} else piece = joined;
	}
	if (piece) pieces.push(piece);
	return pieces;
}

type SummaryText = { tldr: string; points: string[]; moral?: string; verdict?: string; speech?: string };

// The text read aloud for a summary: its "speech" version, or the parts joined.
export function summarySpeech(summary: SummaryText) {
	if (summary.speech) return summary.speech;
	return [summary.tldr, ...summary.points, summary.moral && `${m.takeaway}: ${summary.moral}`, summary.verdict]
		.filter(Boolean)
		.join('\n');
}
