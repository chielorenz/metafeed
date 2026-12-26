import { redirect } from '@sveltejs/kit';
import type { Handle } from '@sveltejs/kit/hooks';
import { building } from '$app/env';
import { hasSession } from '#lib/server/auth.js';
import { setupChat } from '#lib/server/chat.js';
import { getDb } from '#lib/server/db.js';
import { startWorker } from '#lib/server/jobs.js';
import { setupRecap } from '#lib/server/recap.js';
import { startSchedule } from '#lib/server/schedule.js';
import { isCrossSiteForm, isPublic, loginUrl, SECURITY_HEADERS } from '#lib/server/security.js';
import { setupSummarize } from '#lib/server/summarize.js';
import { setupTagging } from '#lib/server/tags.js';
import { downloadVoiceModel } from '#lib/server/voice.js';

// Open the database (applying migrations), register the jobs and start the
// periodic tasks (feeds, tagging, recap, cleanup, backup), and fetch
// the voice model if it is missing.
if (!building) {
	getDb();
	setupTagging();
	setupSummarize();
	setupChat();
	setupRecap();
	startWorker();
	startSchedule();
	void downloadVoiceModel();
}

export const handle: Handle = async ({ event, resolve }) => {
	const { url, request } = event;
	if (isCrossSiteForm(request, url)) {
		return new Response(`Cross-site ${request.method} form submissions are forbidden`, { status: 403 });
	}
	if (!isPublic(url.pathname) && !hasSession(event.cookies)) {
		if (url.pathname.startsWith('/api/')) return new Response('Unauthorized', { status: 401 });
		// Come back here after logging in (e.g. an assistant's authorization page).
		redirect(303, loginUrl(url));
	}
	const response = await resolve(event);
	try {
		for (const [name, value] of Object.entries(SECURITY_HEADERS)) response.headers.set(name, value);
	} catch {
		// immutable headers (e.g. a Response.redirect): nothing to protect there
	}
	return response;
};
