// How the service worker answers a request (see src/service-worker): pure, so
// it can be tested.
//
// - "skip": not its business, the browser goes to the network as usual: other
//   sites, non-GET, login, the voice model (cached by phonon-tts), assistant
//   authorization and MCP.
// - "cache": the build's files, with a hash in their name (a change makes a
//   new file): from the cache, the network only if missing.
// - "network": everything else, pages and the files in static/ (same name,
//   new content): from the network, the cache only offline.

export type CacheRoute = 'skip' | 'cache' | 'network';

const NEVER = ['/login', '/logout', '/up'];
const LIVE_PREFIXES = ['/voice/', '/oauth/', '/.well-known/', '/mcp'];

export function cacheRoute(request: { method: string; url: string }, origin: string, immutable: string[]): CacheRoute {
	const url = new URL(request.url);
	if (request.method !== 'GET' || url.origin !== origin) return 'skip';
	if (NEVER.includes(url.pathname)) return 'skip';
	if (LIVE_PREFIXES.some((prefix) => url.pathname.startsWith(prefix))) return 'skip';
	return immutable.includes(url.pathname) ? 'cache' : 'network';
}
