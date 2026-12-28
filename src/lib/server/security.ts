// Request rules applied by hooks.server.ts: what needs the session, the CSRF
// check, where to go after logging in, and the security headers.

// Reachable without the session cookie. The MCP and OAuth endpoints do their
// own authorization (bearer tokens, PKCE).
const PUBLIC_PATHS = ['/login', '/up', '/manifest.webmanifest', '/robots.txt', '/mcp', '/oauth/token', '/oauth/register'];

export const isPublic = (path: string) => PUBLIC_PATHS.includes(path) || path.startsWith('/.well-known/');

// Exempt from the CSRF check: called server to server, without an Origin
// header, and authorized by bearer tokens or PKCE rather than cookies.
const CROSS_SITE_PATHS = ['/mcp', '/oauth/token', '/oauth/register'];

const FORM_TYPES = ['application/x-www-form-urlencoded', 'multipart/form-data', 'text/plain', 'text/ping'];

// SvelteKit's own CSRF check (off in vite.config.ts: it would also block the
// token endpoint): requests a browser could send from another site without a
// CORS preflight.
export function isCrossSiteForm(request: Request, url: URL) {
	const type = request.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
	return (
		(!type || FORM_TYPES.includes(type)) &&
		['POST', 'PUT', 'PATCH', 'DELETE'].includes(request.method) &&
		request.headers.get('origin') !== url.origin &&
		!CROSS_SITE_PATHS.includes(url.pathname)
	);
}

// The login page, remembering where to come back to.
export function loginUrl(url: URL) {
	return url.pathname === '/' ? '/login' : `/login?next=${encodeURIComponent(url.pathname + url.search)}`;
}

// Where to go after logging in: a local path only (no open redirect).
export function nextPath(url: URL) {
	const next = url.searchParams.get('next') ?? '/';
	return next.startsWith('/') && !next.startsWith('//') && !next.startsWith('/\\') ? next : '/';
}

// No framing (the OAuth consent page must not be clickjacked), no MIME
// sniffing, no full URLs (article ids) leaked to the sites the app links to,
// https only (browsers ignore HSTS over plain http, so local dev is unaffected).
export const SECURITY_HEADERS = {
	'x-frame-options': 'DENY',
	'content-security-policy': "frame-ancestors 'none'",
	'x-content-type-options': 'nosniff',
	'referrer-policy': 'strict-origin-when-cross-origin',
	'strict-transport-security': 'max-age=31536000'
};
