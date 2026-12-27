import { error, fail } from '@sveltejs/kit';
import { STATUSES, type Status } from '#lib/articles.js';
import { getArticleDetails, getArticleItem, markRead, setStatus } from '#lib/server/articles.js';
import { redoSummary, requestSummary } from '#lib/server/summarize.js';
import type { Actions, PageServerLoad } from './$types';

function articleId(params: { id: string }) {
	const id = Number(params.id);
	if (!Number.isInteger(id)) error(404, 'Articolo non trovato');
	return id;
}

export const load: PageServerLoad = ({ params }) => {
	const id = articleId(params);
	// This page is the summary: opening it is reading the article.
	markRead(id);
	const article = getArticleItem(id);
	const details = getArticleDetails(id);
	if (!article || !details) error(404, 'Articolo non trovato');

	return {
		article,
		summary: details.summary,
		summaryError: details.summaryError,
		// The beginning of the feed text, as on the card.
		excerpt: article.excerpt
	};
};

export const actions = {
	status: async ({ params, request }) => {
		const status = (await request.formData()).get('status') as Status;
		if (!STATUSES.includes(status)) return fail(400, { error: 'Stato non valido' });
		setStatus(articleId(params), status);
	},

	summarize: async ({ params }) => {
		requestSummary(articleId(params));
	},

	resummarize: async ({ params }) => {
		redoSummary(articleId(params));
	}
} satisfies Actions;
