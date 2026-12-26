import { fail, redirect } from '@sveltejs/kit';
import { authorizationRedirect, OAuthError, parseAuthorization } from '#lib/server/oauth.js';
import type { Actions, PageServerLoad } from './$types';

// Reached only when logged in (see hooks): asks the user to allow the assistant.
export const load: PageServerLoad = ({ url }) => {
	try {
		const { client, redirectUri } = parseAuthorization(url.searchParams, url.origin);
		// The form posts to ?/allow or ?/deny, which replaces this query: it is
		// sent back in a hidden field.
		return { name: client.name, host: new URL(redirectUri).host, query: url.search.slice(1), error: null };
	} catch (error) {
		if (error instanceof OAuthError) return { name: null, host: null, query: '', error: error.message };
		throw error;
	}
};

async function decide(request: Request, url: URL, approved: boolean) {
	const params = new URLSearchParams(String((await request.formData()).get('query') ?? ''));
	let target: string;
	try {
		target = authorizationRedirect(parseAuthorization(params, url.origin), url.origin, approved);
	} catch (error) {
		if (error instanceof OAuthError) return fail(400, { error: error.message });
		throw error;
	}
	// Back to the assistant: its redirect URI, checked against the registered ones.
	redirect(303, target, { external: true });
}

export const actions = {
	allow: ({ request, url }) => decide(request, url, true),
	deny: ({ request, url }) => decide(request, url, false)
} satisfies Actions;
