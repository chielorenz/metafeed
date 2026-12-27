import { expect, test } from 'vitest';
import { cacheRoute } from './cache-route.js';

const origin = 'https://metafeed.example';
const immutable = ['/_app/immutable/entry/app.1a2b3c.js'];
const route = (path: string, method = 'GET', base = origin) =>
	cacheRoute({ method, url: `${base}${path}` }, origin, immutable);

test("the build's hashed files come from the cache", () => {
	expect(route('/_app/immutable/entry/app.1a2b3c.js')).toBe('cache');
});

test('static files and pages come from the network first (a new icon shows at once)', () => {
	expect(route('/icons/icon.svg?v=2')).toBe('network');
	expect(route('/manifest.webmanifest')).toBe('network');
	expect(route('/recap')).toBe('network');
	expect(route('/?status=done')).toBe('network');
});

test('left alone: other sites, writes, login, voice model, OAuth and MCP', () => {
	expect(route('/icons/icon.svg', 'GET', 'https://cdn.example')).toBe('skip');
	expect(route('/api/articles/1', 'POST')).toBe('skip');
	for (const path of ['/login', '/logout', '/up', '/voice/model.bin', '/oauth/authorize', '/.well-known/oauth-authorization-server', '/mcp']) {
		expect(route(path)).toBe('skip');
	}
});
