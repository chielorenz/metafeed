import { parseListQuery } from '#lib/articles.js';
import { countFeedArticles, listArticles } from '#lib/server/articles.js';
import { sourceOptions } from '#lib/server/sources.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ depends, url }) => {
	depends('metafeed:content');
	const query = parseListQuery(url.searchParams);
	return {
		query,
		feedCount: countFeedArticles(),
		sources: sourceOptions(),
		...listArticles(query)
	};
};
