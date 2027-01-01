import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import type { Cookies } from '@sveltejs/kit';
import { LOGIN_TOKEN, SESSION_SECRET } from '$app/env/private';

const COOKIE = 'session';
const ONE_YEAR = 60 * 60 * 24 * 365;

function sign(value: string) {
	return createHmac('sha256', SESSION_SECRET).update(value).digest('base64url');
}

// Hashing both sides first gives equal lengths, as timingSafeEqual requires.
function safeEqual(a: string, b: string) {
	const hash = (s: string) => createHash('sha256').update(s).digest();
	return timingSafeEqual(hash(a), hash(b));
}

export function checkToken(token: string) {
	return safeEqual(token, LOGIN_TOKEN);
}

// `secure` when the app is served over https (behind a TLS proxy, ORIGIN says
// so): a self-hosted install reached over plain http on the home network
// could never keep a Secure cookie.
export function startSession(cookies: Cookies, secure = true) {
	const issued = Date.now().toString();
	cookies.set(COOKIE, `${issued}.${sign(issued)}`, {
		path: '/',
		httpOnly: true,
		secure,
		sameSite: 'lax',
		maxAge: ONE_YEAR
	});
}

export function endSession(cookies: Cookies) {
	cookies.delete(COOKIE, { path: '/' });
}

// Signed and less than a year old (the expiry is checked here too: a copied
// cookie does not live forever). Changing SESSION_SECRET logs everyone out.
export function hasSession(cookies: Cookies, now = Date.now()) {
	const [issued, signature] = cookies.get(COOKIE)?.split('.') ?? [];
	if (!issued || !signature || !safeEqual(signature, sign(issued))) return false;
	return now - Number(issued) < ONE_YEAR * 1000;
}

// At most 5 login attempts per IP per minute, kept in memory. Old entries are
// dropped on every attempt, so the map stays small.
const LOGIN_ATTEMPTS = 5;
const attempts = new Map<string, number[]>();

export function tooManyAttempts(ip: string, now = Date.now()) {
	for (const [key, times] of attempts) {
		if (times.every((t) => now - t >= 60_000)) attempts.delete(key);
	}
	const recent = (attempts.get(ip) ?? []).filter((t) => now - t < 60_000);
	const limited = recent.length >= LOGIN_ATTEMPTS;
	// Rejected attempts still count, but only the latest five can affect the decision.
	attempts.set(ip, [...recent, now].slice(-LOGIN_ATTEMPTS));
	return limited;
}
