import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'vitest';
import { claim, complete, enqueue, failed, MAX_ATTEMPTS } from './queue.ts';

function db() {
	const db = new DatabaseSync(':memory:');
	db.exec(readFileSync(new URL('./migrations/001_init.sql', import.meta.url), 'utf8'));
	return db;
}

const status = (d: DatabaseSync, id: number) =>
	(d.prepare('SELECT status FROM jobs WHERE id = ?').get(id) as { status: string }).status;

test('jobs are claimed once, in order, and completed', () => {
	const d = db();
	const a = enqueue(d, 'x', { n: 1 })!;
	const b = enqueue(d, 'x', { n: 2 })!;

	const first = claim(d)!;
	assert.equal(first.id, a);
	assert.equal(first.attempts, 1);
	assert.deepEqual(JSON.parse(first.payload), { n: 1 });
	assert.equal(claim(d)!.id, b);
	assert.equal(claim(d), null, 'nothing left while both are running');

	complete(d, a);
	assert.equal(status(d, a), 'done');
});

test('unique skips waiting and running jobs, and allows a new job after completion', () => {
	const d = db();
	const id = enqueue(d, 'x', { n: 1 }, true)!;
	assert.equal(enqueue(d, 'x', { n: 1 }, true), null);
	assert.ok(enqueue(d, 'x', { n: 2 }, true));
	assert.equal(claim(d)?.id, id);
	assert.equal(enqueue(d, 'x', { n: 1 }, true), null);
	complete(d, id);
	assert.ok(enqueue(d, 'x', { n: 1 }, true));
});

test('failed jobs are retried later, then marked failed', () => {
	const d = db();
	const id = enqueue(d, 'x')!;
	let now = Date.now();

	for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
		const job = claim(d, now)!;
		assert.equal(job.attempts, attempt);
		failed(d, job, 'boom', now);
		assert.equal(claim(d, now), null, 'not due yet');
		now += 30 * 60_000;
	}
	assert.equal(status(d, id), 'failed');
	assert.equal(claim(d, now), null);
});

test('a running job with an expired lock is taken again', () => {
	const d = db();
	enqueue(d, 'x');
	const now = Date.now();
	claim(d, now);
	assert.equal(claim(d, now + 60_000), null);
	assert.equal(claim(d, now + 11 * 60_000)!.attempts, 2);
});
