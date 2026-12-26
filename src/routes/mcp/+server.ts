import { handleMcp } from '#lib/server/mcp.js';
import type { RequestHandler } from './$types';

// Streamable HTTP MCP endpoint, authorized with OAuth bearer tokens.
export const fallback: RequestHandler = ({ request, url }) => handleMcp(request, url.origin);
