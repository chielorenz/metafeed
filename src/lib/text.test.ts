import { expect, test } from 'vitest';
import { count } from './text.js';

test('singular for one, plural otherwise (zero too)', () => {
	expect([0, 1, 2].map((n) => count(n, 'article', 'articles'))).toEqual(['0 articles', '1 article', '2 articles']);
});
