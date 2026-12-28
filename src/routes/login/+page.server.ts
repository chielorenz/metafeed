import { fail, redirect } from '@sveltejs/kit';
import { checkToken, hasSession, startSession, tooManyAttempts } from '#lib/server/auth.js';
import { nextPath } from '#lib/server/security.js';
import type { Actions, PageServerLoad } from './$types';
import { m } from '#lib/i18n/index.js';

export const load: PageServerLoad = ({ cookies, url }) => {
	if (hasSession(cookies)) redirect(303, nextPath(url));
};

export const actions = {
	default: async ({ request, cookies, getClientAddress, url }) => {
		if (tooManyAttempts(getClientAddress())) {
			return fail(429, { error: m.login.tooMany });
		}

		const token = (await request.formData()).get('token');
		if (typeof token !== 'string' || !checkToken(token)) {
			return fail(401, { error: m.login.invalid });
		}

		startSession(cookies, url.protocol === 'https:');
		redirect(303, nextPath(url));
	}
} satisfies Actions;
