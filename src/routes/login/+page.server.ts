import { fail, redirect } from '@sveltejs/kit';
import { checkToken, hasSession, startSession, tooManyAttempts } from '#lib/server/auth.js';
import { nextPath } from '#lib/server/security.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ cookies, url }) => {
	if (hasSession(cookies)) redirect(303, nextPath(url));
};

export const actions = {
	default: async ({ request, cookies, getClientAddress, url }) => {
		if (tooManyAttempts(getClientAddress())) {
			return fail(429, { error: 'Troppi tentativi, riprova tra un minuto.' });
		}

		const token = (await request.formData()).get('token');
		if (typeof token !== 'string' || !checkToken(token)) {
			return fail(401, { error: 'Token non valido.' });
		}

		startSession(cookies);
		redirect(303, nextPath(url));
	}
} satisfies Actions;
