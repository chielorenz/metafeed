import { json } from '@sveltejs/kit';
import { parseIds, parseListQuery } from '#lib/articles.js';
import { getArticleItems, listArticles } from '#lib/server/articles.js';
import type { RequestHandler } from './$types';

// GET /api/articles?status=&q=&source=&summary=&before=<cursor.at>&beforeId=<cursor.id>
// (the cursor is the `next` of the previous page)
// GET /api/articles?ids=1,2,3  →  {"articles": [...]}: those articles now (the
// list checks the summaries being written)
export const GET: RequestHandler = ({ url }) => {
	if (url.searchParams.has('ids')) {
		return json({ articles: getArticleItems(parseIds(url.searchParams.get('ids'))) });
	}
	const at = url.searchParams.get('before');
	const id = Number(url.searchParams.get('beforeId'));
	const before = at && id ? { at, id } : undefined;
	return json(listArticles(parseListQuery(url.searchParams), before));
};
