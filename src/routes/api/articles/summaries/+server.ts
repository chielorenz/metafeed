import { json } from '@sveltejs/kit';
import { parseListQuery } from '#lib/articles.js';
import { listReadySummaries, readySummaryIds } from '#lib/server/articles.js';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ url }) => {
	const query = parseListQuery(url.searchParams);
	return url.searchParams.has('ids')
		? json({ ids: readySummaryIds(query) })
		: json({ summaries: listReadySummaries(query) });
};
