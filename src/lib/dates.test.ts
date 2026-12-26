import { expect, test } from 'vitest';
import { dayRange, isDay, localDate, timeAgo } from './dates.js';

test('local days', () => {
	expect(localDate(new Date(2026, 0, 5, 23, 30))).toBe('2026-01-05');
	const { start, end } = dayRange('2026-03-01');
	expect([start.getDate(), end.getMonth(), end.getDate()]).toEqual([1, 2, 2]);
	expect(isDay('2026-12-26')).toBe(true);
	expect(isDay('2026-13-40')).toBe(false);
	expect(isDay('../etc')).toBe(false);
});

test('relative times in Italian', () => {
	const now = Date.UTC(2026, 11, 26, 12);
	const ago = (ms: number) => timeAgo(new Date(now - ms).toISOString(), now);
	expect(ago(10_000)).toBe('ora');
	expect(ago(5 * 60_000)).toBe('5 minuti fa');
	expect(ago(86_400_000)).toBe('ieri');
	expect(ago(30 * 86_400_000)).toMatch(/^26 nov$/);
});
