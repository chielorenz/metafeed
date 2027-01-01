// What plays before a track's voice. At the start of the reading, a moment of
// silence: an audio output that is waking up (Bluetooth headphones, a phone
// speaker after a pause) would otherwise swallow the first word. Between two
// tracks of the queue, a pause, two soft notes and another pause, so the end
// of one summary and the start of the next are clear.

export type LeadIn = 'start' | 'between';

const START_SILENCE = 0.4;
const PAUSE = 0.6;
// Two rising notes (E5, A5), short and quiet.
const NOTES = [659.25, 880];
const NOTE = 0.14;
const VOLUME = 0.18;

function silence(seconds: number, sampleRate: number) {
	return new Float32Array(Math.round(seconds * sampleRate));
}

// A sine note with a smooth rise and fall (no clicks).
function note(frequency: number, seconds: number, sampleRate: number) {
	const samples = new Float32Array(Math.round(seconds * sampleRate));
	for (let i = 0; i < samples.length; i++) {
		const envelope = Math.sin((Math.PI * i) / samples.length) ** 2;
		samples[i] = VOLUME * envelope * Math.sin((2 * Math.PI * frequency * i) / sampleRate);
	}
	return samples;
}

function concat(parts: Float32Array[]) {
	const out = new Float32Array(parts.reduce((n, part) => n + part.length, 0));
	let offset = 0;
	for (const part of parts) {
		out.set(part, offset);
		offset += part.length;
	}
	return out;
}

/** The first piece of a track's voice, with what goes before it. */
export function withLeadIn(pcm: Float32Array, sampleRate: number, kind: LeadIn) {
	const before =
		kind === 'start'
			? [silence(START_SILENCE, sampleRate)]
			: [silence(PAUSE, sampleRate), ...NOTES.map((f) => note(f, NOTE, sampleRate)), silence(PAUSE, sampleRate)];
	return concat([...before, pcm]);
}
