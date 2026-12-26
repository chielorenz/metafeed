import { json } from '@sveltejs/kit';
import { fetchDue } from '#lib/server/feeds/fetch.js';
import { lastSync } from '#lib/server/sources.js';
import type { RequestHandler } from './$types';

// POST /api/sync: fetches every enabled source now  →  {"lastSync": "..."}
export const POST: RequestHandler = async () => {
	await fetchDue(true);
	return json({ lastSync: lastSync() });
};
