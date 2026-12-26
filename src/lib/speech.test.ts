import assert from 'node:assert/strict';
import { test } from 'vitest';
import { forSpeech } from './speech.ts';

test('forSpeech reads the dot inside numbers', () => {
	assert.equal(forSpeech('È pre-1.0, Python 3.12.1. Fine.'), 'È pre-1 punto 0, Python 3 punto 12 punto 1. Fine.');
});
