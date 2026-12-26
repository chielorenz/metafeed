// Last fixes before the voice reads a text. The voice splits sentences at
// every dot, so "1.0" would be read "1", pause, "0".
export function forSpeech(text: string) {
	return text.replace(/(\d)\.(?=\d)/g, '$1 punto ');
}

type SummaryText = { tldr: string; points: string[]; moral?: string; verdict?: string; speech?: string };

// The text read aloud for a summary: its "speech" version, or the parts joined.
export function summarySpeech(summary: SummaryText) {
	if (summary.speech) return summary.speech;
	return [summary.tldr, ...summary.points, summary.moral && `In sintesi: ${summary.moral}`, summary.verdict]
		.filter(Boolean)
		.join('\n');
}
