import { countToRead, getRecap, requestRecap } from '#lib/server/recap.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = () => ({ recap: getRecap(), toRead: countToRead() });

export const actions = {
	refresh: () => requestRecap()
} satisfies Actions;
