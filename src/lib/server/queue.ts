// Job queue stored in SQLite. Functions take the database as a parameter so
// they can be tested without SvelteKit.
import type { DatabaseSync } from 'node:sqlite';

type Job = {
	id: number;
	type: string;
	payload: string;
	attempts: number;
};

export const MAX_ATTEMPTS = 3;
const LOCK_MINUTES = 10;

const iso = (ms = Date.now()) => new Date(ms).toISOString();

// `unique`: skip if a job of the same type and payload is already waiting or running.
export function enqueue(db: DatabaseSync, type: string, payload: object = {}, unique = false) {
	const json = JSON.stringify(payload);
	const insert = unique
		? db.prepare(`INSERT INTO jobs (type, payload)
			SELECT ?1, ?2 WHERE NOT EXISTS (
				SELECT 1 FROM jobs WHERE type = ?1 AND payload = ?2 AND status IN ('queued', 'running')
			)`)
		: db.prepare('INSERT INTO jobs (type, payload) VALUES (?, ?)');
	const { changes, lastInsertRowid } = insert.run(type, json);
	return changes ? Number(lastInsertRowid) : null;
}

// Takes the next due job atomically. A running job whose lock expired (e.g. the
// process died) is taken again.
export function claim(db: DatabaseSync, now = Date.now()) {
	return (db
		.prepare(
			`UPDATE jobs SET status = 'running', attempts = attempts + 1, locked_until = ?
			WHERE id = (
				SELECT id FROM jobs
				WHERE (status = 'queued' AND run_after <= ?) OR (status = 'running' AND locked_until < ?)
				ORDER BY run_after, id LIMIT 1
			)
			RETURNING id, type, payload, attempts`
		)
		.get(iso(now + LOCK_MINUTES * 60_000), iso(now), iso(now)) ?? null) as Job | null;
}

export function complete(db: DatabaseSync, id: number) {
	db.prepare(`UPDATE jobs SET status = 'done', error = NULL, finished_at = ? WHERE id = ?`).run(iso(), id);
}

// Retries after 1, 4 minutes...; gives up after MAX_ATTEMPTS.
export function failed(db: DatabaseSync, job: Job, message: string, now = Date.now()) {
	if (job.attempts >= MAX_ATTEMPTS) {
		db.prepare(`UPDATE jobs SET status = 'failed', error = ?, finished_at = ? WHERE id = ?`).run(
			message,
			iso(now),
			job.id
		);
	} else {
		const delay = 4 ** (job.attempts - 1) * 60_000;
		db.prepare(`UPDATE jobs SET status = 'queued', error = ?, run_after = ? WHERE id = ?`).run(
			message,
			iso(now + delay),
			job.id
		);
	}
}

export function cleanup(db: DatabaseSync, days = 7) {
	db.prepare(`DELETE FROM jobs WHERE status IN ('done', 'failed') AND finished_at < ?`).run(
		iso(Date.now() - days * 86_400_000)
	);
}
