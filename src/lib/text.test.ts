import { expect, test } from 'vitest';
import { count } from './text.js';

test('singular for one, plural otherwise (zero too)', () => {
	expect([0, 1, 2].map((n) => count(n, 'articolo', 'articoli'))).toEqual(['0 articoli', '1 articolo', '2 articoli']);
});
