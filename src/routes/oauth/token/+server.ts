import { CORS, errorResponse, exchange, jsonResponse } from '#lib/server/oauth.js';
import type { RequestHandler } from './$types';

// Client id from HTTP Basic auth, for clients that send it there.
function basicClientId(header: string | null) {
	const encoded = header?.match(/^Basic\s+(\S+)$/i)?.[1];
	if (!encoded) return null;
	const id = Buffer.from(encoded, 'base64').toString().split(':')[0];
	try {
		return id ? decodeURIComponent(id) : null;
	} catch {
		return null; // malformed: the request fails as an unknown client
	}
}

// Token endpoint: authorization_code (with PKCE) and refresh_token grants.
export const POST: RequestHandler = async ({ request, url }) => {
	try {
		const form = new URLSearchParams(await request.text());
		return jsonResponse(exchange(form, url.origin, basicClientId(request.headers.get('authorization'))));
	} catch (error) {
		return errorResponse(error);
	}
};

export const OPTIONS: RequestHandler = () => new Response(null, { status: 204, headers: CORS });
