import type { Cookies } from '@sveltejs/kit';
import { expect, test } from 'vitest';
import { checkToken, endSession, hasSession, startSession, tooManyAttempts } from './auth.js';

function cookieJar() {
	const values = new Map<string, string>();
	return {
		values,
		cookies: {
			get: (name: string) => values.get(name),
			set: (name: string, value: string) => void values.set(name, value),
			delete: (name: string) => void values.delete(name)
		} as unknown as Cookies
	};
}

test('only the configured login token is accepted', () => {
	expect(checkToken('test-login-token')).toBe(true);
	expect(checkToken('test-login-toke')).toBe(false);
	expect(checkToken('')).toBe(false);
});

test('a session cookie is valid only with its signature', () => {
	const { cookies, values } = cookieJar();
	expect(hasSession(cookies)).toBe(false);
	startSession(cookies);
	expect(hasSession(cookies)).toBe(true);

	const [issued] = values.get('session')!.split('.');
	values.set('session', `${issued}.forged`);
	expect(hasSession(cookies)).toBe(false);
	values.set('session', `${Number(issued) + 1}.${values.get('session')!.split('.')[1]}`);
	expect(hasSession(cookies)).toBe(false);

	startSession(cookies);
	expect(hasSession(cookies, Date.now() + 364 * 86_400_000)).toBe(true);
	expect(hasSession(cookies, Date.now() + 366 * 86_400_000)).toBe(false);
	endSession(cookies);
	expect(hasSession(cookies)).toBe(false);
});

test('at most 5 login attempts per IP per minute', () => {
	const now = Date.UTC(2026, 0, 1);
	for (let i = 0; i < 5; i++) expect(tooManyAttempts('1.2.3.4', now + i)).toBe(false);
	expect(tooManyAttempts('1.2.3.4', now + 10)).toBe(true);
	expect(tooManyAttempts('5.6.7.8', now + 10)).toBe(false);
	expect(tooManyAttempts('1.2.3.4', now + 61_000)).toBe(false);
});

test('rejected attempts still count in the rolling login window', () => {
	const now = Date.UTC(2026, 0, 1);
	const ip = '192.0.2.1';
	for (let i = 0; i < 10; i++) expect(tooManyAttempts(ip, now + i)).toBe(i >= 5);
	expect(tooManyAttempts(ip, now + 60_004)).toBe(true);
	expect(tooManyAttempts(ip, now + 60_010)).toBe(false);
});

test('the session cookie is Secure unless the app is served over plain http', () => {
	const options: unknown[] = [];
	const cookies = { set: (_name: string, _value: string, opts: unknown) => void options.push(opts) } as unknown as Cookies;
	startSession(cookies);
	startSession(cookies, false);
	expect(options).toMatchObject([{ secure: true }, { secure: false }]);
});
