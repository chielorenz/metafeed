import { RECAP_TIME } from '$app/env/private';
import { localDate } from '../dates.js';
import { fetchDue } from './feeds/fetch.js';
import { runJobs } from './jobs.js';
import { backupDatabase, deleteOldArticles } from './maintenance.js';
import { hasRecap, requestRecap } from './recap.js';
import { scheduleTagging } from './tags.js';

let lastDaily = '';

async function tick() {
	try {
		await fetchDue();
		scheduleTagging();

		const now = new Date();
		const today = localDate(now);
		const time = now.toTimeString().slice(0, 5);
		if (time >= RECAP_TIME && !hasRecap(today)) requestRecap(today);

		if (lastDaily !== today) {
			lastDaily = today;
			deleteOldArticles();
			backupDatabase();
		}
	} catch (error) {
		console.error('schedule:', error);
	}
	void runJobs();
}

// Everything periodic runs from here, once a minute. Kept on globalThis so that
// reloading the module in development does not start a second timer.
export function startSchedule() {
	const g = globalThis as { metafeedSchedule?: NodeJS.Timeout };
	if (g.metafeedSchedule) return;
	g.metafeedSchedule = setInterval(() => void tick(), 60_000);
	void tick();
}
