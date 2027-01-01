import { postArticle, RECAP_HREF, type QueueEntry } from './articles.js';
import { m } from '#lib/i18n/index.js';
import { recapTrack, summaryTrack, type Track } from './player-track.js';

import { player } from './player.svelte.js';

const ORDER_DELAY_MS = 400;

class Queue {
	entries = $state<QueueEntry[]>([]);
	loaded = $state(false);
	error = $state('');

	#orderTimer: ReturnType<typeof setTimeout> | undefined;
	#mutations = Promise.resolve();
	#inFlight = 0;
	#version = 0;

	seed(entries: QueueEntry[]) {
		if (this.#orderTimer || this.#inFlight) return;
		this.#version++;
		this.entries = entries;
		this.loaded = true;
	}

	view(fallback: QueueEntry[]) {
		return this.loaded ? this.entries : fallback;
	}

	has(key: string) {
		return this.entries.some((entry) => entry.key === key);
	}

	track(entry: QueueEntry): Track {
		return 'recap' in entry ? recapTrack() : summaryTrack(entry.article);
	}

	async load(signal?: AbortSignal) {
		if (this.#orderTimer || this.#inFlight) return;
		const version = ++this.#version;
		const response = await fetch('/api/queue', { signal });
		if (!response.ok) throw new Error(`HTTP ${response.status}`);
		const { entries }: { entries: QueueEntry[] } = await response.json();
		if (!signal?.aborted && version === this.#version) this.seed(entries);
	}

	archive(id: number) {
		return this.#send(() => postArticle(id, { status: 'done' }));
	}

	restore(entry: QueueEntry, index: number) {
		return this.#send(async () => {
			if ('article' in entry) {
				await postArticle(entry.article.id, { status: 'inbox' });
			} else {
				await this.#post({ recap: 'add' });
			}
			const order = this.entries.map((item) => item.key).filter((key) => key !== entry.key);
			order.splice(index, 0, entry.key);
			await this.#post({ order });
		});
	}

	move(from: number, to: number) {
		const entries = [...this.entries];
		if (!entries[from] || !entries[to] || from === to) return;
		entries.splice(to, 0, ...entries.splice(from, 1));
		this.#version++;
		this.entries = entries;
		clearTimeout(this.#orderTimer);
		this.#orderTimer = setTimeout(() => {
			this.#orderTimer = undefined;
			const order = this.entries.map((e) => e.key);
			void this.#send(() => this.#post({ order }));
		}, ORDER_DELAY_MS);
	}

	changeRecap(action: 'add' | 'remove') {
		return this.#send(async () => {
			await this.#post({ recap: action });
			if (action === 'add' && !this.has(RECAP_HREF)) player.resetCompletion(RECAP_HREF);
		});
	}

	async #post(body: object) {
		const response = await fetch('/api/queue', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify(body)
		});
		if (!response.ok) throw new Error(`HTTP ${response.status}`);
	}

	#send(change: () => Promise<unknown>) {
		this.#version++;
		this.#inFlight++;
		const result = this.#mutations.then(async () => {
			try {
				this.error = '';
				await change();
				return true;
			} catch {
				this.error = m.feed.saveFailed;
				return false;
			} finally {
				this.#inFlight--;
				await this.load().catch(() => {});
			}
		});
		this.#mutations = result.then(() => {});
		return result;
	}
}

export const queue = new Queue();
