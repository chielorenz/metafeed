/// <reference no-default-lib="true"/>
/// <reference lib="esnext" />
/// <reference lib="webworker" />
// Caches the app files, and keeps a copy of visited pages to show them offline.
import { version } from '$app/env';
import { assets, immutable } from '$app/manifest';
import { self } from '$app/service-worker';

const CACHE = `metafeed-${version}`;
// The app has no base path, so file paths are absolute from the root.
// The voice's wasm builds (about 5 MB each, one is used) are cached when first fetched.
const ASSETS: string[] = [...immutable, ...assets]
	.map((a) => `/${a.path}`)
	.filter((path) => !path.endsWith('.wasm'));
const NEVER_CACHE = ['/login', '/logout', '/up'];

self.addEventListener('install', (event) => {
	event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(ASSETS)));
});

self.addEventListener('activate', (event) => {
	event.waitUntil(
		caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
	);
});

self.addEventListener('fetch', (event) => {
	const url = new URL(event.request.url);
	if (event.request.method !== 'GET' || url.origin !== self.location.origin) return;
	if (NEVER_CACHE.includes(url.pathname)) return;
	// The voice model files are cached by phonon-tts itself.
	if (url.pathname.startsWith('/voice/')) return;
	// Assistant authorization and MCP: always live.
	if (['/oauth/', '/.well-known/', '/mcp'].some((prefix) => url.pathname.startsWith(prefix))) return;

	event.respondWith(
		(async () => {
			const cache = await caches.open(CACHE);
			if (ASSETS.includes(url.pathname)) {
				const cached = await cache.match(url.pathname);
				if (cached) return cached;
			}
			// Network first; the cached copy is only for when the network fails.
			try {
				const response = await fetch(event.request);
				if (response.status === 200 && !response.redirected) void cache.put(event.request, response.clone());
				return response;
			} catch (error) {
				const cached = await cache.match(event.request);
				if (cached) return cached;
				throw error;
			}
		})()
	);
});
