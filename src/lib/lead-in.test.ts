import { expect, test } from 'vitest';
import { withLeadIn } from './lead-in.js';

const voice = new Float32Array([0.5, -0.5, 0.25]);

test('the reading starts after a moment of silence, then the voice as it is', () => {
	const out = withLeadIn(voice, 1000, 'start');
	expect(out.length).toBe(400 + voice.length);
	expect(out.subarray(0, 400).every((s) => s === 0)).toBe(true);
	expect([...out.subarray(400)]).toEqual([...voice]);
});

test('between two tracks: a pause, two quiet notes, a pause, then the voice', () => {
	const out = withLeadIn(voice, 8000, 'between');
	const lead = out.length - voice.length;
	expect(lead).toBe(4800 + 2 * 1120 + 4800);
	expect(out.subarray(0, 4800).every((s) => s === 0)).toBe(true);
	const notes = out.subarray(4800, 4800 + 2240);
	expect(Math.max(...notes.map(Math.abs))).toBeGreaterThan(0.1);
	expect(Math.max(...notes.map(Math.abs))).toBeLessThanOrEqual(0.18);
	expect(out.subarray(4800 + 2240, lead).every((s) => s === 0)).toBe(true);
	expect([...out.subarray(lead)]).toEqual([...voice]);
});
