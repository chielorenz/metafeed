/// <reference no-default-lib="true"/>
/// <reference lib="esnext" />
/// <reference lib="webworker" />
// Caches the app files, and keeps a copy of visited pages to show them offline.
// What comes from the cache and what from the network: see cacheRoute.
import { version } from '$app/env';
import { assets, immutable } from '$app/manifest';
import { self } from '$app/service-worker';
import { cacheRoute } from '../lib/cache-route.js';

const CACHE = `metafeed-${version}`;
// The app has no base path, so file paths are absolute from the root.
// The voice's wasm builds (about 5 MB each, one is used) are cached when first fetched.
const paths = (files: { path: string }[]) => files.map((a) => `/${a.path}`).filter((path) => !path.endsWith('.wasm'));
const IMMUTABLE = paths(immutable);
// Optional loading artwork is fetched only when a page uses it.
const ASSETS = [...IMMUTABLE, ...paths(assets).filter((path) => !path.startsWith('/volpe-loader'))];

// A new version takes over at once, without waiting for every tab of the app
// to close: it only serves files, so an open page works with it as well.
self.addEventListener('install', (event) => {
	event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
	event.waitUntil(
		caches
			.keys()
			.then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
			.then(() => self.clients.claim())
	);
});

self.addEventListener('fetch', (event) => {
	const route = cacheRoute(event.request, self.location.origin, IMMUTABLE);
	if (route === 'skip') return;
	const url = new URL(event.request.url);

	event.respondWith(
		(async () => {
			const cache = await caches.open(CACHE);
			if (route === 'cache') {
				const cached = await cache.match(url.pathname);
				if (cached) return cached;
			}
			// Network first; the cached copy is only for when the network fails.
			try {
				const response = await fetch(event.request);
				if (response.status === 200 && !response.redirected) void cache.put(event.request, response.clone());
				return response;
			} catch (error) {
				// Offline: this request as it was, or the file as installed.
				const cached = (await cache.match(event.request)) ?? (await cache.match(url.pathname));
				if (cached) return cached;
				throw error;
			}
		})()
	);
});
