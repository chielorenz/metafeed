// Last fixes before the voice reads a text. The voice splits sentences at
// every dot, so "1.0" would be read "1", pause, "0".
export function forSpeech(text: string) {
	return text.replace(/(\d)\.(?=\d)/g, '$1 punto ');
}

/**
 * The text in pieces of whole sentences, each played as an audio file of its
 * own. The first is short, so the reading starts soon; the others longer. A
 * piece lasts at least a few seconds (about 15 characters a second): Android
 * shows the lock screen controls only for media of 5 seconds or more.
 */
export function speechPieces(text: string, first = 120, rest = 400) {
	const sentences = text
		.split(/(?<=[.!?…:;])\s+|\n+/)
		.map((s) => s.trim())
		.filter(Boolean);
	const pieces: string[] = [];
	let piece = '';
	for (const sentence of sentences) {
		piece = piece ? `${piece} ${sentence}` : sentence;
		if (piece.length >= (pieces.length ? rest : first)) {
			pieces.push(piece);
			piece = '';
		}
	}
	// A short tail joins the piece before, so the last one lasts a few seconds too.
	if (piece) {
		if (pieces.length && piece.length < 80) pieces[pieces.length - 1] += ` ${piece}`;
		else pieces.push(piece);
	}
	return pieces;
}

type SummaryText = { tldr: string; points: string[]; moral?: string; verdict?: string; speech?: string };

// The text read aloud for a summary: its "speech" version, or the parts joined.
export function summarySpeech(summary: SummaryText) {
	if (summary.speech) return summary.speech;
	return [summary.tldr, ...summary.points, summary.moral && `In sintesi: ${summary.moral}`, summary.verdict]
		.filter(Boolean)
		.join('\n');
}
