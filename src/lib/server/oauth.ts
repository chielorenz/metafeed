// A minimal OAuth 2.1 authorization server for the MCP endpoint, for a single
// user: dynamic client registration, authorization code with PKCE (S256),
// refresh tokens rotated on use. Tokens are opaque; only their hashes are stored.
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { getDb } from './db.js';

export const SCOPE = 'metafeed';
const CODE_TTL = 5 * 60_000;
const ACCESS_TTL = 60 * 60_000;
const REFRESH_TTL = 90 * 24 * 60 * 60_000;
const MAX_PENDING_CLIENTS = 50;

export type Client = { id: string; name: string; redirect_uris: string[] };

export class OAuthError extends Error {
	constructor(
		readonly code: string,
		message: string,
		readonly status = 400
	) {
		super(message);
	}
}

const hash = (value: string) => createHash('sha256').update(value).digest('base64url');
const secret = () => randomBytes(32).toString('base64url');

// ---- discovery

export const resourceOf = (origin: string) => `${origin}/mcp`;

export function protectedResourceMetadata(origin: string) {
	return {
		resource: resourceOf(origin),
		authorization_servers: [origin],
		scopes_supported: [SCOPE],
		bearer_methods_supported: ['header'],
		resource_name: 'Metafeed'
	};
}

export function authorizationServerMetadata(origin: string) {
	return {
		issuer: origin,
		authorization_endpoint: `${origin}/oauth/authorize`,
		token_endpoint: `${origin}/oauth/token`,
		registration_endpoint: `${origin}/oauth/register`,
		scopes_supported: [SCOPE],
		response_types_supported: ['code'],
		grant_types_supported: ['authorization_code', 'refresh_token'],
		token_endpoint_auth_methods_supported: ['none'],
		code_challenge_methods_supported: ['S256'],
		authorization_response_iss_parameter_supported: true
	};
}

// ---- clients

// https anywhere, http only on loopback, or an app's own scheme (e.g. cursor://).
function validRedirect(uri: unknown): uri is string {
	if (typeof uri !== 'string') return false;
	let url: URL;
	try {
		url = new URL(uri);
	} catch {
		return false;
	}
	if (url.hash) return false;
	if (url.protocol === 'https:') return true;
	if (url.protocol === 'http:') return ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
	return !['javascript:', 'data:', 'file:', 'blob:', 'vbscript:'].includes(url.protocol);
}

export function registerClient(metadata: Record<string, unknown>) {
	const uris = metadata.redirect_uris;
	if (!Array.isArray(uris) || uris.length === 0 || uris.length > 10 || !uris.every(validRedirect)) {
		throw new OAuthError('invalid_redirect_uri', 'redirect_uris must be https (or http on localhost) URLs');
	}
	const name =
		typeof metadata.client_name === 'string' && metadata.client_name.trim()
			? metadata.client_name.trim().slice(0, 100)
			: 'Assistente';

	const db = getDb();
	// Registrations never authorized are dropped after a day, and capped.
	db.prepare(
		"DELETE FROM oauth_clients WHERE authorized_at IS NULL AND created_at < strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-1 day')"
	).run();
	const { pending } = db.prepare('SELECT count(*) AS pending FROM oauth_clients WHERE authorized_at IS NULL').get() as {
		pending: number;
	};
	if (pending >= MAX_PENDING_CLIENTS) throw new OAuthError('temporarily_unavailable', 'Too many registrations', 429);

	const id = randomUUID();
	const createdAt = new Date().toISOString();
	db.prepare('INSERT INTO oauth_clients (id, name, redirect_uris, created_at) VALUES (?, ?, ?, ?)').run(
		id,
		name,
		JSON.stringify(uris),
		createdAt
	);
	return {
		client_id: id,
		client_id_issued_at: Math.floor(Date.parse(createdAt) / 1000),
		client_name: name,
		redirect_uris: uris as string[],
		grant_types: ['authorization_code', 'refresh_token'],
		response_types: ['code'],
		token_endpoint_auth_method: 'none',
		scope: SCOPE
	};
}

function getClient(id: string | null): Client | undefined {
	if (!id) return undefined;
	const row = getDb().prepare('SELECT id, name, redirect_uris FROM oauth_clients WHERE id = ?').get(id) as
		| { id: string; name: string; redirect_uris: string }
		| undefined;
	return row && { ...row, redirect_uris: JSON.parse(row.redirect_uris) as string[] };
}

// Assistants the user has connected, for the settings page.
export function connectedClients() {
	return getDb()
		.prepare(
			`SELECT id, name, authorized_at, last_used_at FROM oauth_clients
			WHERE authorized_at IS NOT NULL ORDER BY authorized_at DESC`
		)
		.all() as { id: string; name: string; authorized_at: string; last_used_at: string | null }[];
}

// Deleting the client deletes its codes and tokens too.
export function disconnectClient(id: string) {
	getDb().prepare('DELETE FROM oauth_clients WHERE id = ?').run(id);
}

// ---- authorization

type AuthorizationRequest = {
	client: Client;
	redirectUri: string;
	state: string | null;
	challenge: string;
};

// The resource indicator, when sent, must name this server's MCP endpoint.
function checkResource(resource: string | null, origin: string) {
	if (resource && resource.replace(/\/$/, '') !== resourceOf(origin)) {
		throw new OAuthError('invalid_target', `Unknown resource ${resource}`);
	}
}

// Validates the query of /oauth/authorize. Errors are shown to the user, not
// sent to the redirect URI (it may not be trustworthy).
export function parseAuthorization(params: URLSearchParams, origin: string): AuthorizationRequest {
	const client = getClient(params.get('client_id'));
	if (!client) throw new OAuthError('invalid_client', 'Assistente sconosciuto: ricollegalo dall’assistente.');
	const redirectUri = params.get('redirect_uri') ?? (client.redirect_uris.length === 1 ? client.redirect_uris[0] : '');
	if (!client.redirect_uris.includes(redirectUri)) {
		throw new OAuthError('invalid_request', 'Indirizzo di ritorno non registrato.');
	}
	if (params.get('response_type') !== 'code') throw new OAuthError('unsupported_response_type', 'Richiesta non supportata.');
	const challenge = params.get('code_challenge');
	if (!challenge || params.get('code_challenge_method') !== 'S256') {
		throw new OAuthError('invalid_request', 'Manca PKCE (S256).');
	}
	checkResource(params.get('resource'), origin);
	return { client, redirectUri, state: params.get('state'), challenge };
}

// Where to send the browser after the user's choice.
export function authorizationRedirect(request: AuthorizationRequest, origin: string, approved: boolean) {
	const url = new URL(request.redirectUri);
	if (approved) {
		const code = secret();
		const db = getDb();
		db.prepare(
			'INSERT INTO oauth_codes (hash, client_id, redirect_uri, challenge, expires_at) VALUES (?, ?, ?, ?, ?)'
		).run(hash(code), request.client.id, request.redirectUri, request.challenge, Date.now() + CODE_TTL);
		db.prepare('UPDATE oauth_clients SET authorized_at = ? WHERE id = ?').run(
			new Date().toISOString(),
			request.client.id
		);
		url.searchParams.set('code', code);
	} else {
		url.searchParams.set('error', 'access_denied');
	}
	if (request.state) url.searchParams.set('state', request.state);
	url.searchParams.set('iss', origin);
	return url.toString();
}

// ---- tokens

function issueTokens(clientId: string) {
	const db = getDb();
	const now = Date.now();
	db.prepare('DELETE FROM oauth_tokens WHERE expires_at < ?').run(now);
	db.prepare('DELETE FROM oauth_codes WHERE expires_at < ?').run(now);
	const access = secret();
	const refresh = secret();
	const insert = db.prepare('INSERT INTO oauth_tokens (hash, kind, client_id, expires_at) VALUES (?, ?, ?, ?)');
	insert.run(hash(access), 'access', clientId, now + ACCESS_TTL);
	insert.run(hash(refresh), 'refresh', clientId, now + REFRESH_TTL);
	return {
		access_token: access,
		token_type: 'Bearer',
		expires_in: ACCESS_TTL / 1000,
		refresh_token: refresh,
		scope: SCOPE
	};
}

// Takes a single-use row (code or refresh token) out of its table, atomically.
function take<T>(table: 'oauth_codes' | 'oauth_tokens', key: string) {
	return getDb().prepare(`DELETE FROM ${table} WHERE hash = ? RETURNING *`).get(key) as T | undefined;
}

// The token endpoint: form fields in, token response out.
export function exchange(form: URLSearchParams, origin: string, basicClientId: string | null) {
	const clientId = form.get('client_id') ?? basicClientId;
	if (!getClient(clientId)) throw new OAuthError('invalid_client', 'Unknown client', 401);
	checkResource(form.get('resource'), origin);

	const grant = form.get('grant_type');
	if (grant === 'authorization_code') {
		const code = take<{ client_id: string; redirect_uri: string; challenge: string; expires_at: number }>(
			'oauth_codes',
			hash(form.get('code') ?? '')
		);
		if (!code || code.expires_at < Date.now() || code.client_id !== clientId) {
			throw new OAuthError('invalid_grant', 'Invalid or expired code');
		}
		const redirect = form.get('redirect_uri');
		if (redirect && redirect !== code.redirect_uri) throw new OAuthError('invalid_grant', 'redirect_uri mismatch');
		const verifier = form.get('code_verifier') ?? '';
		if (!/^[A-Za-z0-9._~-]{43,128}$/.test(verifier) || hash(verifier) !== code.challenge) {
			throw new OAuthError('invalid_grant', 'PKCE verification failed');
		}
		return issueTokens(code.client_id);
	}

	if (grant === 'refresh_token') {
		const token = take<{ kind: string; client_id: string; expires_at: number }>(
			'oauth_tokens',
			hash(form.get('refresh_token') ?? '')
		);
		if (!token || token.kind !== 'refresh' || token.expires_at < Date.now() || token.client_id !== clientId) {
			throw new OAuthError('invalid_grant', 'Invalid or expired refresh token');
		}
		return issueTokens(token.client_id);
	}

	throw new OAuthError('unsupported_grant_type', 'Unsupported grant_type');
}

// The client a bearer access token belongs to, or undefined.
export function verifyAccessToken(authorization: string | null) {
	const token = authorization?.match(/^Bearer\s+(\S+)$/i)?.[1];
	if (!token) return undefined;
	const db = getDb();
	const row = db
		.prepare("SELECT client_id FROM oauth_tokens WHERE hash = ? AND kind = 'access' AND expires_at > ?")
		.get(hash(token), Date.now()) as { client_id: string } | undefined;
	if (row) db.prepare('UPDATE oauth_clients SET last_used_at = ? WHERE id = ?').run(new Date().toISOString(), row.client_id);
	return row?.client_id;
}

// ---- HTTP helpers

export const CORS = {
	'access-control-allow-origin': '*',
	'access-control-allow-methods': 'GET, POST, OPTIONS',
	'access-control-allow-headers': 'authorization, content-type, mcp-protocol-version'
};

export function json(body: unknown, status = 200, headers: Record<string, string> = {}) {
	return new Response(JSON.stringify(body), {
		status,
		headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers }
	});
}

// For the discovery, registration and token endpoints, open to browser clients.
export const jsonResponse = (body: unknown, status = 200) => json(body, status, CORS);

export function errorResponse(error: unknown) {
	if (error instanceof OAuthError) {
		return jsonResponse({ error: error.code, error_description: error.message }, error.status);
	}
	throw error;
}
