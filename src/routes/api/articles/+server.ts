import { json } from '@sveltejs/kit';
import { parseListQuery } from '#lib/articles.js';
import { listArticles } from '#lib/server/articles.js';
import type { RequestHandler } from './$types';

// GET /api/articles?status=&tag=&source=&before=<published_at>&beforeId=<id>
export const GET: RequestHandler = ({ url }) => {
	const publishedAt = url.searchParams.get('before');
	const id = Number(url.searchParams.get('beforeId'));
	const before = publishedAt && id ? { publishedAt, id } : undefined;
	return json(listArticles(parseListQuery(url.searchParams), before));
};
