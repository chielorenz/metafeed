import { expect, test, vi } from 'vitest';
import { getDb } from './db.js';
import { enqueue, registerJob, runJobs } from './jobs.js';
import { MAX_ATTEMPTS } from './queue.js';

test('invalid payloads and errors recording a final failure do not stop the next job', async () => {
	const log = vi.spyOn(console, 'error').mockImplementation(() => {});
	try {
		const db = getDb();
		const giveUp = vi.fn(() => {
			throw new Error('Cannot record the error');
		});
		const next = vi.fn(async () => {});
		registerJob('failing', async () => { throw new Error('Cannot run the job'); }, giveUp);
		registerJob('next', next);

		const damaged = enqueue('failing');
		const failed = enqueue('failing', { id: 2 });
		const following = enqueue('next', { id: 3 });
		db.prepare('UPDATE jobs SET attempts = ? WHERE id IN (?, ?)').run(MAX_ATTEMPTS - 1, damaged, failed);
		db.prepare('UPDATE jobs SET payload = ? WHERE id = ?').run('invalid JSON', damaged);

		await runJobs();

		expect(giveUp).toHaveBeenCalledExactlyOnceWith({ id: 2 }, 'Cannot run the job');
		expect(next).toHaveBeenCalledExactlyOnceWith({ id: 3 });
		expect(db.prepare('SELECT status FROM jobs WHERE id IN (?, ?, ?) ORDER BY id').all(damaged, failed, following))
			.toEqual([{ status: 'failed' }, { status: 'failed' }, { status: 'done' }]);
	} finally {
		log.mockRestore();
	}
});
