import { error, json } from '@sveltejs/kit';
import { getRecap, setRecapSeen } from '#lib/server/recap.js';
import { m } from '#lib/i18n/index.js';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = () => {
	const text = getRecap()?.text;
	if (!text) error(404, m.recap.none);
	return json({ text });
};

export const POST: RequestHandler = () => {
	if (!setRecapSeen(true)) error(404);
	return new Response(null, { status: 204 });
};
