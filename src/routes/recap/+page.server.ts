import { fail } from '@sveltejs/kit';
import { parseIds } from '#lib/articles.js';
import { archiveRecap, countToRead, getRecap, requestRecap, restoreArchived } from '#lib/server/recap.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = () => ({ recap: getRecap(), toRead: countToRead() });

export const actions = {
	refresh: () => requestRecap(),
	archive: () => ({ archived: archiveRecap() }),
	// Undo of archive: the ids it returned.
	restore: async ({ request }) => {
		const ids = parseIds(String((await request.formData()).get('ids') ?? ''), 500);
		if (!ids.length) return fail(400);
		restoreArchived(ids);
	}
} satisfies Actions;
