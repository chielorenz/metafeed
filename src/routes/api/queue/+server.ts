import { error, json } from '@sveltejs/kit';
import { getQueue, queueRecap, reorderQueue, unqueueRecap } from '#lib/server/playlist.js';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = () => json({ entries: getQueue() });

export const POST: RequestHandler = async ({ request }) => {
	const body = await request.json().catch(() => null);
	if (Array.isArray(body?.order) && body.order.every((key: unknown) => typeof key === 'string')) {
		reorderQueue(body.order);
	} else if (body?.recap === 'add') {
		if (!queueRecap()) error(409, 'Recap unavailable');
	} else if (body?.recap === 'remove') {
		unqueueRecap();
	} else {
		error(400, 'Invalid change');
	}
	return json({ entries: getQueue() });
};
