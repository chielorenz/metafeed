import assert from 'node:assert/strict';
import { test } from 'vitest';
import { forSpeech, speechPieces } from './speech.ts';

test('forSpeech reads the dot inside numbers', () => {
	assert.equal(forSpeech('È pre-1.0, Python 3.12.1. Fine.'), 'È pre-1 punto 0, Python 3 punto 12 punto 1. Fine.');
});

test('speechPieces: whole sentences, a short first piece, no short tail', () => {
	const sentence = (n: number) => `Frase numero ${n} di una certa lunghezza per la prova.`;
	const text = Array.from({ length: 12 }, (_, i) => sentence(i + 1)).join(' ');
	const pieces = speechPieces(text, 100, 200);
	assert.deepEqual(
		pieces.map((p) => p.split('. ').length),
		[2, 4, 4, 2]
	);
	assert.equal(pieces.join(' '), text);

	// Sentences end at . ! ? and at line breaks.
	assert.deepEqual(speechPieces('Uno.\n\nDue!  Tre? Quattro', 1, 1), ['Uno.', 'Due!', 'Tre?', 'Quattro']);
	assert.deepEqual(speechPieces('Breve.', 100), ['Breve.']);
	assert.deepEqual(speechPieces('   '), []);
	// A tail under 80 characters joins the last piece.
	assert.deepEqual(speechPieces(`${'a'.repeat(120)}. Fine.`, 100), [`${'a'.repeat(120)}. Fine.`]);
});
