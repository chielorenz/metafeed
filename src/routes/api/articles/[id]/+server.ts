import { error, json } from '@sveltejs/kit';
import { STATUSES, type Status } from '#lib/articles.js';
import { getArticleDetails, getArticleItem, markRead, setStatus } from '#lib/server/articles.js';
import { requestSummary } from '#lib/server/summarize.js';
import { summarySpeech } from '#lib/speech.js';
import type { RequestHandler } from './$types';
import { m } from '#lib/i18n/index.js';

// GET /api/articles/:id  →  {"text": "..."}: the summary to listen to;
// 202 {"pending": true} while it is being written, 404 without one.
export const GET: RequestHandler = ({ params }) => {
	const id = Number(params.id);
	const summary = getArticleDetails(id)?.summary;
	if (summary) return json({ text: summarySpeech(summary) });
	if (getArticleItem(id)?.summary_status === 'pending') return json({ pending: true }, { status: 202 });
	error(404, m.article.noSummary);
};

// POST /api/articles/:id  {"status": "done"}, {"read": true} or {"summary": true}  →  the updated article
export const POST: RequestHandler = async ({ params, request }) => {
	const body = await request.json().catch(() => null);
	const id = Number(params.id);
	if (!getArticleItem(id)) error(404, m.article.notFound);
	if (body?.summary === true) {
		requestSummary(id);
	} else if (body?.read === true) {
		markRead(id);
	} else {
		const status = body?.status as Status;
		if (!STATUSES.includes(status)) error(400, m.article.invalidStatus);
		setStatus(id, status);
	}
	return json(getArticleItem(id));
};
