import { fail, redirect } from '@sveltejs/kit';
import { countToRead, getRecap, requestRecap, setRecapSeen } from '#lib/server/recap.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ depends }) => {
	depends('metafeed:content');
	return { recap: getRecap(), toRead: countToRead() };
};

export const actions = {
	seen: async ({ request }) => {
		const seen = (await request.formData()).get('seen');
		if (seen !== 'true' && seen !== 'false') return fail(400);
		if (!setRecapSeen(seen === 'true')) return fail(404);
		redirect(303, '/recap');
	},
	refresh: () => {
		requestRecap();
		redirect(303, '/recap');
	}
} satisfies Actions;
