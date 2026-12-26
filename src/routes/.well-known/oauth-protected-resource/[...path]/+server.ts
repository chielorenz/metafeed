import { CORS, jsonResponse, protectedResourceMetadata } from '#lib/server/oauth.js';
import type { RequestHandler } from './$types';

// /.well-known/oauth-protected-resource and /.well-known/oauth-protected-resource/mcp
export const GET: RequestHandler = ({ url }) => jsonResponse(protectedResourceMetadata(url.origin));
export const OPTIONS: RequestHandler = () => new Response(null, { status: 204, headers: CORS });
