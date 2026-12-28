import assert from 'node:assert/strict';
import { test } from 'vitest';
import { forSpeech, speechPieces } from './speech.ts';

test("forSpeech reads the dot inside numbers, with the language's word", () => {
	assert.equal(forSpeech('It is pre-1.0, Python 3.12.1. Done.', 'point'), 'It is pre-1 point 0, Python 3 point 12 point 1. Done.');
	assert.equal(forSpeech('È pre-1.0.', 'punto'), 'È pre-1 punto 0.');
});

test('speechPieces: whole sentences, a short first piece, then growing ones', () => {
	const sentence = (n: number) => `Sentence number ${String(n).padStart(2, '0')} of a certain length for the test.`; // 52
	const text = Array.from({ length: 30 }, (_, i) => sentence(i + 1)).join(' ');
	const pieces = speechPieces(text);
	assert.equal(pieces.join(' '), text);
	// 3 sentences (≥ 120), then at most 1.5× the one before, up to 400.
	assert.deepEqual(
		pieces.map((p) => p.split('. ').length),
		[3, 4, 5, 7, 7, 4]
	);
	for (let i = 1; i < pieces.length; i++) {
		assert.ok(pieces[i].length <= Math.min(400, pieces[i - 1].length * 1.5));
	}

	// Sentences end at . ! ? and at line breaks; a sentence longer than the
	// limit stays whole.
	assert.deepEqual(speechPieces('One.\n\nTwo!  Three? Four', 1, 1), ['One.', 'Two!', 'Three?', 'Four']);
	assert.deepEqual(speechPieces(`Short. ${'a'.repeat(50)}.`, 1), ['Short.', `${'a'.repeat(50)}.`]);
	assert.deepEqual(speechPieces('Brief.'), ['Brief.']);
	assert.deepEqual(speechPieces('   '), []);
});
