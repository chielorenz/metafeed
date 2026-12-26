import { error, json } from '@sveltejs/kit';
import { STATUSES, type Status } from '#lib/articles.js';
import { getArticleDetails, getArticleItem, setStatus } from '#lib/server/articles.js';
import { requestSummary } from '#lib/server/summarize.js';
import { summarySpeech } from '#lib/speech.js';
import type { RequestHandler } from './$types';

// GET /api/articles/:id  →  {"text": "..."}: the summary to listen to (404 without one)
export const GET: RequestHandler = ({ params }) => {
	const summary = getArticleDetails(Number(params.id))?.summary;
	if (!summary) error(404, 'Nessun riassunto');
	return json({ text: summarySpeech(summary) });
};

// POST /api/articles/:id  {"status": "read"} or {"summary": true}  →  the updated article
export const POST: RequestHandler = async ({ params, request }) => {
	const body = await request.json().catch(() => null);
	const id = Number(params.id);
	if (!getArticleItem(id)) error(404, 'Articolo non trovato');
	if (body?.summary === true) {
		requestSummary(id);
	} else {
		const status = body?.status as Status;
		if (!STATUSES.includes(status)) error(400, 'Stato non valido');
		setStatus(id, status);
	}
	return json(getArticleItem(id));
};
