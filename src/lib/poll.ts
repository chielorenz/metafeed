/** Polls on a visible page, with at most one request in flight. */
export function pollWhileVisible(interval: number, update: (signal: AbortSignal) => Promise<unknown>) {
	const controller = new AbortController();
	let running = false;
	const timer = setInterval(async () => {
		if (document.hidden || running) return;
		running = true;
		try {
			await update(controller.signal);
		} catch {
			// A temporary failure will be retried on the next tick.
		} finally {
			running = false;
		}
	}, interval);
	return () => {
		clearInterval(timer);
		controller.abort();
	};
}
