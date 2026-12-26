import { getDb } from './db.js';
import { claim, cleanup, complete, enqueue as enqueueIn, failed, MAX_ATTEMPTS } from './queue.js';

type Handler = (payload: any) => Promise<void>;
// Called when the last attempt fails, to record the failure where the UI sees it.
type GiveUp = (payload: any, message: string) => void;

const handlers = new Map<string, { run: Handler; giveUp?: GiveUp }>();

export function registerJob(type: string, run: Handler, giveUp?: GiveUp) {
	handlers.set(type, { run, giveUp });
}

// Set by startWorker, after every job type is registered.
let started = false;

export function enqueue(type: string, payload: object = {}, unique = false) {
	const id = enqueueIn(getDb(), type, payload, unique);
	if (started) void runJobs();
	return id;
}

let running = false;

// Runs due jobs one at a time until none is left.
export async function runJobs() {
	if (running) return;
	running = true;
	try {
		const db = getDb();
		for (let job = claim(db); job; job = claim(db)) {
			const handler = handlers.get(job.type);
			try {
				if (!handler) throw new Error(`Tipo di job sconosciuto: ${job.type}`);
				await handler.run(JSON.parse(job.payload));
				complete(db, job.id);
			} catch (error) {
				const message = error instanceof Error ? error.message : String(error);
				console.error(`job ${job.id} (${job.type}) attempt ${job.attempts}: ${message}`);
				failed(db, job, message);
				if (job.attempts >= MAX_ATTEMPTS) handler?.giveUp?.(JSON.parse(job.payload), message);
			}
		}
	} finally {
		running = false;
	}
}

export function startWorker() {
	const g = globalThis as { metafeedWorker?: NodeJS.Timeout };
	started = true;
	if (g.metafeedWorker) return;
	cleanup(getDb());
	g.metafeedWorker = setInterval(() => void runJobs(), 15_000);
	void runJobs();
}

// Latest job of a type for a payload (to show "in progress" / "failed" in the UI).
export function lastJobStatus(type: string, payload: object) {
	const row = getDb()
		.prepare('SELECT status FROM jobs WHERE type = ? AND payload = ? ORDER BY id DESC LIMIT 1')
		.get(type, JSON.stringify(payload)) as { status: string } | undefined;
	return row?.status ?? null;
}
