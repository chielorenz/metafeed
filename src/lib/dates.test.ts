import { expect, test } from 'vitest';
import { atTime, localDate, timeAgo } from './dates.js';

test('local days', () => {
	expect(localDate(new Date(2026, 0, 5, 23, 30))).toBe('2026-01-05');
});

test('relative times in Italian', () => {
	const now = Date.UTC(2026, 11, 26, 12);
	const ago = (ms: number) => timeAgo(new Date(now - ms).toISOString(), now);
	expect(ago(10_000)).toBe('ora');
	expect(ago(5 * 60_000)).toBe('5 minuti fa');
	expect(ago(86_400_000)).toBe('ieri');
	expect(ago(30 * 86_400_000)).toMatch(/^26 nov$/);
});

test('times of day: today, yesterday, or with the date', () => {
	const now = new Date(2026, 11, 27, 15, 0);
	expect(atTime(new Date(2026, 11, 27, 8, 5).toISOString(), now)).toBe('alle 08:05');
	expect(atTime(new Date(2026, 11, 26, 20, 0).toISOString(), now)).toBe('ieri alle 20:00');
	expect(atTime(new Date(2026, 11, 20, 12, 30).toISOString(), now)).toBe('20 dic alle 12:30');
});
