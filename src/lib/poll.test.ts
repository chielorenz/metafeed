import { afterEach, expect, test, vi } from 'vitest';
import { pollWhileVisible } from './poll.js';

afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllGlobals();
});

test('polling skips hidden pages and never overlaps an unfinished update', async () => {
	vi.useFakeTimers();
	const document = { hidden: true };
	vi.stubGlobal('document', document);
	const pending = Promise.withResolvers<void>();
	const update = vi.fn(() => pending.promise);
	const stop = pollWhileVisible(100, update);
	await vi.advanceTimersByTimeAsync(200);
	expect(update).not.toHaveBeenCalled();

	document.hidden = false;
	await vi.advanceTimersByTimeAsync(300);
	expect(update).toHaveBeenCalledTimes(1);
	pending.resolve();
	await vi.advanceTimersByTimeAsync(100);
	expect(update).toHaveBeenCalledTimes(2);
	stop();
});

test('polling retries failures and aborts in-flight work on cleanup', async () => {
	vi.useFakeTimers();
	vi.stubGlobal('document', { hidden: false });
	const pending = Promise.withResolvers<void>();
	const update = vi.fn<(signal: AbortSignal) => Promise<void>>()
		.mockRejectedValueOnce(new Error('offline'))
		.mockReturnValue(pending.promise);
	const stop = pollWhileVisible(100, update);
	await vi.advanceTimersByTimeAsync(200);
	expect(update).toHaveBeenCalledTimes(2);
	stop();
	expect(update.mock.calls[1][0].aborted).toBe(true);
	pending.resolve();
	await vi.advanceTimersByTimeAsync(200);
	expect(update).toHaveBeenCalledTimes(2);
});
