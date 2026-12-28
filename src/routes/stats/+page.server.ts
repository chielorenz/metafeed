import { getStats } from '#lib/server/stats.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ url }) => {
	const recent = url.searchParams.get('period') === '30';
	const since = recent ? new Date(Date.now() - 30 * 86_400_000).toISOString() : undefined;
	return { recent, ...getStats(since) };
};
