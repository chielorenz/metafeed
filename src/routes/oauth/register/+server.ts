import { CORS, errorResponse, jsonResponse, OAuthError, registerClient } from '#lib/server/oauth.js';
import type { RequestHandler } from './$types';

// Dynamic client registration (RFC 7591): public clients, PKCE required.
export const POST: RequestHandler = async ({ request }) => {
	try {
		const metadata = (await request.json().catch(() => null)) as Record<string, unknown> | null;
		if (!metadata || typeof metadata !== 'object') throw new OAuthError('invalid_client_metadata', 'Expected JSON');
		return jsonResponse(registerClient(metadata), 201);
	} catch (error) {
		return errorResponse(error);
	}
};

export const OPTIONS: RequestHandler = () => new Response(null, { status: 204, headers: CORS });
