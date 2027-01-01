import { hasSession } from '#lib/server/auth.js';
import { getQueue } from '#lib/server/playlist.js';
import type { LayoutServerLoad } from './$types';

// The listening queue, for the player bar and panel, from the
// first paint. Not on the login page.
export const load: LayoutServerLoad = ({ cookies }) => ({
	queue: hasSession(cookies) ? getQueue() : []
});
