import { authorizationServerMetadata, CORS, jsonResponse } from '#lib/server/oauth.js';
import type { RequestHandler } from './$types';

// /.well-known/oauth-authorization-server (also with a path suffix, as some clients ask)
export const GET: RequestHandler = ({ url }) => jsonResponse(authorizationServerMetadata(url.origin));
export const OPTIONS: RequestHandler = () => new Response(null, { status: 204, headers: CORS });
