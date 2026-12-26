import { error } from '@sveltejs/kit';
import { isDay } from '#lib/dates.js';
import { getRecap, requestRecap } from '#lib/server/recap.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ params }) => {
	const recap = isDay(params.date) ? getRecap(params.date) : null;
	if (!recap) error(404, 'Recap non trovato');
	return { recap, picks: recap.picks };
};

export const actions = {
	regenerate: async ({ params }) => {
		if (isDay(params.date)) requestRecap(params.date);
	}
} satisfies Actions;
