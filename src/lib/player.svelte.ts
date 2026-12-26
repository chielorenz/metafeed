// One voice player for the whole app: it lives outside the pages, so the
// reading goes on while navigating. The layout shows it as a bar.
import type { SpeechStream } from 'phonon-tts';
import { forSpeech } from './speech.js';
import { loadVoice } from './voice.js';

type Status = 'idle' | 'loading' | 'playing' | 'paused' | 'error';

class Player {
	status = $state<Status>('idle');
	/** Share of the model downloaded, while it downloads the first time. */
	progress = $state<number | null>(null);
	error = $state('');
	text = $state('');
	title = $state('');
	/** Page the text comes from. */
	href = $state('');

	#context: AudioContext | undefined;
	#speech: SpeechStream | undefined;
	#run = 0;

	/** Something is being read (or prepared, or paused). */
	get active() {
		return this.status !== 'idle' && this.status !== 'error';
	}

	/** Whether the text being read comes from the page `href`. */
	isFrom(href: string) {
		return this.active && this.href === href;
	}

	/** Pause or resume. */
	toggle() {
		if (this.status === 'playing') return this.pause();
		if (this.status === 'paused') return this.resume();
	}

	/** Whether `text` is the one loaded in the player. */
	has(text: string) {
		return this.status !== 'idle' && this.text === text;
	}

	async play(text: string, title: string, href: string) {
		this.stop();
		const run = this.#run;
		Object.assign(this, { text, title, href, error: '', status: 'loading' });
		try {
			const tts = await loadVoice((p) => {
				if (p.file === 'weights' && p.total && !p.cached) this.progress = p.loaded / p.total;
			});
			this.progress = null;
			if (run !== this.#run) return;

			const ctx = new AudioContext({ sampleRate: tts.sampleRate });
			this.#context = ctx;
			this.#speech = tts.stream(forSpeech(text));
			this.status = 'playing';
			let at = ctx.currentTime + 0.05;
			let last: AudioBufferSourceNode | undefined;
			for await (const pcm of this.#speech) {
				const buffer = ctx.createBuffer(1, pcm.length, tts.sampleRate);
				buffer.getChannelData(0).set(pcm);
				const source = ctx.createBufferSource();
				source.buffer = buffer;
				source.connect(ctx.destination);
				at = Math.max(at, ctx.currentTime);
				source.start(at);
				at += buffer.duration;
				last = source;
			}
			if (run !== this.#run) return;
			if (last) last.onended = () => run === this.#run && this.stop();
			else this.stop();
		} catch (error) {
			if (run !== this.#run) return;
			console.error(error);
			this.stop();
			this.status = 'error';
			this.text = text;
			this.error = error instanceof Error ? error.message : String(error);
		}
	}

	async pause() {
		await this.#context?.suspend();
		this.status = 'paused';
	}

	async resume() {
		await this.#context?.resume();
		this.status = 'playing';
	}

	stop() {
		this.#run++;
		this.#speech?.cancel();
		this.#speech = undefined;
		void this.#context?.close();
		this.#context = undefined;
		this.progress = null;
		this.status = 'idle';
	}
}

export const player = new Player();
