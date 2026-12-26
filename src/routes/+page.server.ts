import { parseListQuery } from '#lib/articles.js';
import { countArticles, getTagName, listArticles } from '#lib/server/articles.js';
import { countSources, getSourceName, lastSync } from '#lib/server/sources.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ url }) => {
	const query = parseListQuery(url.searchParams);
	return {
		query,
		tagName: getTagName(query.tag),
		sourceName: getSourceName(query.source),
		lastSync: lastSync(),
		count: countArticles(query),
		sources: countSources(),
		...listArticles(query)
	};
};
