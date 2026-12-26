import { createHash, randomBytes } from 'node:crypto';
import { describe, expect, test } from 'vitest';
import {
	authorizationRedirect,
	connectedClients,
	disconnectClient,
	exchange,
	OAuthError,
	parseAuthorization,
	registerClient,
	verifyAccessToken
} from './oauth.js';

const origin = 'https://metafeed.example.com';
const redirectUri = 'https://chatgpt.example/callback';

function pkce() {
	const verifier = randomBytes(32).toString('base64url');
	return { verifier, challenge: createHash('sha256').update(verifier).digest('base64url') };
}

function authorize(clientId: string, challenge: string, extra: Record<string, string> = {}) {
	return new URLSearchParams({
		response_type: 'code',
		client_id: clientId,
		redirect_uri: redirectUri,
		code_challenge: challenge,
		code_challenge_method: 'S256',
		state: 'state-1',
		...extra
	});
}

// Registration, consent and code exchange: returns the tokens.
function connect() {
	const client = registerClient({ client_name: 'ChatGPT', redirect_uris: [redirectUri] });
	const { verifier, challenge } = pkce();
	const request = parseAuthorization(authorize(client.client_id, challenge), origin);
	const back = new URL(authorizationRedirect(request, origin, true));
	const tokens = exchange(
		new URLSearchParams({
			grant_type: 'authorization_code',
			code: back.searchParams.get('code')!,
			client_id: client.client_id,
			redirect_uri: redirectUri,
			code_verifier: verifier
		}),
		origin,
		null
	);
	return { client, back, tokens };
}

const code = (fn: () => unknown) => {
	try {
		fn();
	} catch (error) {
		if (error instanceof OAuthError) return error.code;
		throw error;
	}
	return 'no error';
};

describe('client registration', () => {
	test('accepts https redirects, loopback http and app schemes', () => {
		for (const uri of ['https://a.example/cb', 'http://localhost:5173/cb', 'http://127.0.0.1:9/cb', 'cursor://cb']) {
			expect(registerClient({ redirect_uris: [uri] }).client_id).toMatch(/^[0-9a-f-]{36}$/);
		}
	});

	test('refuses dangerous or missing redirects', () => {
		for (const uris of [[], ['http://evil.example/cb'], ['javascript:alert(1)'], ['data:text/html,x'], ['https://a.example/cb#x'], 'x']) {
			expect(code(() => registerClient({ redirect_uris: uris }))).toBe('invalid_redirect_uri');
		}
	});
});

describe('authorization', () => {
	test('the full flow gives working, refreshable tokens', () => {
		const { client, back, tokens } = connect();
		expect(back.origin + back.pathname).toBe(redirectUri);
		expect(back.searchParams.get('state')).toBe('state-1');
		expect(back.searchParams.get('iss')).toBe(origin);
		expect(tokens.token_type).toBe('Bearer');
		expect(verifyAccessToken(`Bearer ${tokens.access_token}`)).toBe(client.client_id);
		expect(connectedClients().map((c) => c.name)).toContain('ChatGPT');

		const refreshed = exchange(
			new URLSearchParams({ grant_type: 'refresh_token', refresh_token: tokens.refresh_token, client_id: client.client_id }),
			origin,
			null
		);
		expect(verifyAccessToken(`Bearer ${refreshed.access_token}`)).toBe(client.client_id);
		// Refresh tokens are single use.
		expect(
			code(() =>
				exchange(new URLSearchParams({ grant_type: 'refresh_token', refresh_token: tokens.refresh_token, client_id: client.client_id }), origin, null)
			)
		).toBe('invalid_grant');
	});

	test('a denied request sends the error back to the assistant', () => {
		const client = registerClient({ redirect_uris: [redirectUri] });
		const request = parseAuthorization(authorize(client.client_id, pkce().challenge), origin);
		const back = new URL(authorizationRedirect(request, origin, false));
		expect(back.searchParams.get('error')).toBe('access_denied');
		expect(back.searchParams.get('code')).toBeNull();
	});

	test('rejects unknown clients, other redirects, no PKCE and other resources', () => {
		const client = registerClient({ redirect_uris: [redirectUri] });
		const { challenge } = pkce();
		expect(code(() => parseAuthorization(authorize('nope', challenge), origin))).toBe('invalid_client');
		expect(code(() => parseAuthorization(authorize(client.client_id, challenge, { redirect_uri: 'https://evil.example/cb' }), origin))).toBe('invalid_request');
		expect(code(() => parseAuthorization(authorize(client.client_id, challenge, { code_challenge_method: 'plain' }), origin))).toBe('invalid_request');
		expect(code(() => parseAuthorization(authorize(client.client_id, challenge, { response_type: 'token' }), origin))).toBe('unsupported_response_type');
		expect(code(() => parseAuthorization(authorize(client.client_id, challenge, { resource: 'https://other.example/mcp' }), origin))).toBe('invalid_target');
		expect(code(() => parseAuthorization(authorize(client.client_id, challenge, { resource: `${origin}/mcp` }), origin))).toBe('no error');
	});

	test('a code needs the right verifier and works once', () => {
		const client = registerClient({ redirect_uris: [redirectUri] });
		const { verifier, challenge } = pkce();
		const back = new URL(authorizationRedirect(parseAuthorization(authorize(client.client_id, challenge), origin), origin, true));
		const form = (v: string) =>
			new URLSearchParams({ grant_type: 'authorization_code', code: back.searchParams.get('code')!, client_id: client.client_id, code_verifier: v });

		expect(code(() => exchange(form(pkce().verifier), origin, null))).toBe('invalid_grant');
		// The failed attempt used up the code too.
		expect(code(() => exchange(form(verifier), origin, null))).toBe('invalid_grant');
	});

	test('a code is bound to its client', () => {
		const owner = registerClient({ redirect_uris: [redirectUri] });
		const other = registerClient({ redirect_uris: [redirectUri] });
		const { verifier, challenge } = pkce();
		const back = new URL(authorizationRedirect(parseAuthorization(authorize(owner.client_id, challenge), origin), origin, true));
		const form = new URLSearchParams({ grant_type: 'authorization_code', code: back.searchParams.get('code')!, client_id: other.client_id, code_verifier: verifier });
		expect(code(() => exchange(form, origin, null))).toBe('invalid_grant');
	});

	test('the client id can come from HTTP Basic auth', () => {
		const client = registerClient({ redirect_uris: [redirectUri] });
		const { verifier, challenge } = pkce();
		const back = new URL(authorizationRedirect(parseAuthorization(authorize(client.client_id, challenge), origin), origin, true));
		const form = new URLSearchParams({ grant_type: 'authorization_code', code: back.searchParams.get('code')!, code_verifier: verifier });
		expect(exchange(form, origin, client.client_id).access_token).toBeTruthy();
	});
});

describe('access tokens', () => {
	test('unknown or malformed tokens are refused', () => {
		expect(verifyAccessToken(null)).toBeUndefined();
		expect(verifyAccessToken('Bearer nope')).toBeUndefined();
		expect(verifyAccessToken('Basic abc')).toBeUndefined();
	});

	test('a refresh token is not an access token', () => {
		const { tokens } = connect();
		expect(verifyAccessToken(`Bearer ${tokens.refresh_token}`)).toBeUndefined();
	});

	test('disconnecting a client revokes its tokens', () => {
		const { client, tokens } = connect();
		disconnectClient(client.client_id);
		expect(verifyAccessToken(`Bearer ${tokens.access_token}`)).toBeUndefined();
		expect(connectedClients().map((c) => c.id)).not.toContain(client.client_id);
	});
});
