import assert from 'node:assert/strict';
import { test } from 'vitest';
import { forSpeech, speechPieces } from './speech.ts';

test('forSpeech reads the dot inside numbers', () => {
	assert.equal(forSpeech('È pre-1.0, Python 3.12.1. Fine.'), 'È pre-1 punto 0, Python 3 punto 12 punto 1. Fine.');
});

test('speechPieces: whole sentences, a short first piece, then growing ones', () => {
	const sentence = (n: number) => `Frase numero ${String(n).padStart(2, '0')} di una certa lunghezza per la prova.`; // 52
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
	assert.deepEqual(speechPieces('Uno.\n\nDue!  Tre? Quattro', 1, 1), ['Uno.', 'Due!', 'Tre?', 'Quattro']);
	assert.deepEqual(speechPieces(`Corta. ${'a'.repeat(50)}.`, 1), ['Corta.', `${'a'.repeat(50)}.`]);
	assert.deepEqual(speechPieces('Breve.'), ['Breve.']);
	assert.deepEqual(speechPieces('   '), []);
});
