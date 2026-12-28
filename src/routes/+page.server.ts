import { parseListQuery } from '#lib/articles.js';
import { listArticles, readySummaryIds } from '#lib/server/articles.js';
import { sourceOptions } from '#lib/server/sources.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ url }) => {
	const query = parseListQuery(url.searchParams);
	return {
		query,
		sources: sourceOptions(),
		readyIds: readySummaryIds(query),
		...listArticles(query)
	};
};
