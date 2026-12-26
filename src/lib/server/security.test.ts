import { describe, expect, test } from 'vitest';
import { isCrossSiteForm, isPublic, loginUrl, nextPath } from './security.js';

const origin = 'https://metafeed.example.com';
const post = (path: string, headers: Record<string, string>) =>
	[new Request(`${origin}${path}`, { method: 'POST', headers }), new URL(`${origin}${path}`)] as const;

describe('isPublic', () => {
	test('login, health, MCP and OAuth endpoints need no session', () => {
		for (const path of ['/login', '/up', '/mcp', '/oauth/token', '/oauth/register', '/.well-known/oauth-authorization-server']) {
			expect(isPublic(path)).toBe(true);
		}
	});

	test('pages, API and the consent page need the session', () => {
		for (const path of ['/', '/settings', '/api/sync', '/articles/1', '/oauth/authorize', '/mcpx']) {
			expect(isPublic(path)).toBe(false);
		}
	});
});

describe('isCrossSiteForm', () => {
	test('blocks forms posted from another site or without Origin', () => {
		expect(isCrossSiteForm(...post('/settings', { 'content-type': 'application/x-www-form-urlencoded', origin: 'https://evil.example' }))).toBe(true);
		expect(isCrossSiteForm(...post('/api/sync', {}))).toBe(true);
		expect(isCrossSiteForm(...post('/api/articles/1', { 'content-type': 'text/plain', origin: 'https://evil.example' }))).toBe(true);
	});

	test('allows same-origin forms, JSON (needs a CORS preflight) and GET', () => {
		expect(isCrossSiteForm(...post('/settings', { 'content-type': 'multipart/form-data; boundary=x', origin }))).toBe(false);
		expect(isCrossSiteForm(...post('/api/articles/1', { 'content-type': 'application/json', origin: 'https://evil.example' }))).toBe(false);
		expect(isCrossSiteForm(new Request(`${origin}/`), new URL(`${origin}/`))).toBe(false);
	});

	test('lets server-to-server OAuth and MCP calls through', () => {
		expect(isCrossSiteForm(...post('/oauth/token', { 'content-type': 'application/x-www-form-urlencoded' }))).toBe(false);
		expect(isCrossSiteForm(...post('/mcp', {}))).toBe(false);
	});
});

describe('login redirects', () => {
	test('the login page remembers the page asked for', () => {
		expect(loginUrl(new URL(`${origin}/`))).toBe('/login');
		expect(loginUrl(new URL(`${origin}/oauth/authorize?client_id=a&state=b`))).toBe(
			'/login?next=%2Foauth%2Fauthorize%3Fclient_id%3Da%26state%3Db'
		);
	});

	test('after login only local paths are followed', () => {
		const next = (value: string) => nextPath(new URL(`${origin}/login?next=${encodeURIComponent(value)}`));
		expect(next('/articles/3?x=1')).toBe('/articles/3?x=1');
		expect(next('//evil.example')).toBe('/');
		expect(next('/\\evil.example')).toBe('/');
		expect(next('https://evil.example')).toBe('/');
		expect(nextPath(new URL(`${origin}/login`))).toBe('/');
	});
});
