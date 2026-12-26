import { fail } from '@sveltejs/kit';
import { fetchDue, fetchSourceById } from '#lib/server/feeds/fetch.js';
import { connectedClients, disconnectClient } from '#lib/server/oauth.js';
import { addSource, deleteSource, listSources, toggleSource } from '#lib/server/sources.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ url }) => {
	return { sources: listSources(), assistants: connectedClients(), mcpUrl: `${url.origin}/mcp` };
};

function idFrom(data: FormData) {
	return Number(data.get('id'));
}

export const actions = {
	disconnect: async ({ request }) => {
		disconnectClient(String((await request.formData()).get('id') ?? ''));
	},

	add: async ({ request }) => {
		const url = String((await request.formData()).get('url') ?? '').trim();

		let parsed: URL;
		try {
			parsed = new URL(url);
		} catch {
			return fail(400, { url, error: 'URL non valido.' });
		}
		if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
			return fail(400, { url, error: "L'URL deve iniziare con http:// o https://." });
		}

		const id = addSource(parsed.href);
		if (!id) return fail(400, { url, error: 'Questo feed è già presente.' });

		// Fetch it right away, so the result (articles or error) is visible immediately.
		await fetchSourceById(id);
	},

	refresh: async () => {
		await fetchDue(true);
	},

	toggle: async ({ request }) => {
		const id = idFrom(await request.formData());
		toggleSource(id);
		await fetchSourceById(id);
	},

	delete: async ({ request }) => {
		deleteSource(idFrom(await request.formData()));
	}
} satisfies Actions;
