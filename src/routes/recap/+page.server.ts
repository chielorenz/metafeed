import { redirect } from '@sveltejs/kit';
import { localDate } from '#lib/dates.js';
import { listRecaps, requestRecap } from '#lib/server/recap.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = () => {
	return { recaps: listRecaps(), today: localDate() };
};

export const actions = {
	today: async () => {
		const today = localDate();
		requestRecap(today);
		redirect(303, `/recap/${today}`);
	}
} satisfies Actions;
