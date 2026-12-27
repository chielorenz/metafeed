// One continuous audio stream for the whole listening session, as a music
// site streams a playlist: the voice's pieces are encoded as MP3 and appended,
// as they are written, to a MediaSource played by one <audio> element. Android
// Chrome silences audio that starts while the screen is off, but lets audio
// already playing go on: so the tracks follow one another in the same stream,
// and skipping replaces what is not played yet instead of changing file.

/** Whether this browser can play the stream (not on iPhone, for example). */
export function streamSupported() {
	return typeof MediaSource !== 'undefined' && MediaSource.isTypeSupported('audio/mpeg');
}

// Speech: 48 kbit/s mono is plenty.
const KBPS = 48;

/** Samples in [-1, 1] as 16-bit integers, as the encoder wants them. */
export function toInt16(pcm: Float32Array) {
	const out = new Int16Array(pcm.length);
	for (let i = 0; i < pcm.length; i++) out[i] = Math.max(-1, Math.min(1, pcm[i])) * 0x7fff;
	return out;
}

// lamejs gives the bytes as an Int8Array (its types say Uint8Array).
type Encoder = { encodeBuffer(pcm: Int16Array): ArrayBufferView; flush(): ArrayBufferView };

export class AudioStream {
	/** For the <audio> element's `src`, once. */
	readonly url: string;

	#source: MediaSource;
	#buffer: Promise<SourceBuffer>;
	#ready: SourceBuffer | undefined;
	#encoder: Encoder | undefined;
	// The operations, one after the other (a SourceBuffer does one at a time).
	#chain: Promise<unknown> = Promise.resolve();

	constructor() {
		this.#source = new MediaSource();
		this.#buffer = new Promise((resolve) =>
			this.#source.addEventListener(
				'sourceopen',
				() => {
					const buffer = this.#source.addSourceBuffer('audio/mpeg');
					// MP3 has no timestamps: each piece goes after the one before.
					buffer.mode = 'sequence';
					resolve((this.#ready = buffer));
				},
				{ once: true }
			)
		);
		this.url = URL.createObjectURL(this.#source);
	}

	/** Where what is appended ends (seconds). */
	get end() {
		const buffered = this.#ready?.buffered;
		return buffered?.length ? buffered.end(buffered.length - 1) : 0;
	}

	/** Adds a piece at the end; resolves once it is in. The element must already use `url`. */
	append(pcm: Float32Array, sampleRate: number) {
		return this.#run(async (buffer) => {
			this.#encoder ??= await createEncoder(sampleRate);
			await write(buffer, this.#encoder.encodeBuffer(toInt16(pcm)));
		});
	}

	/** The end of a track: what the encoder still holds goes in. */
	seal() {
		return this.#run(async (buffer) => {
			if (this.#encoder) await write(buffer, this.#encoder.flush());
			this.#encoder = undefined;
		});
	}

	/** Drops everything from `at` on; what is appended next goes there. */
	cut(at: number) {
		return this.#run(async (buffer) => {
			this.#encoder = undefined;
			if (this.end > at) await update(buffer, () => buffer.remove(at, Infinity));
			buffer.timestampOffset = at;
		});
	}

	/** Frees what was played, up to `before`. */
	trim(before: number) {
		return this.#run(async (buffer) => {
			const start = buffer.buffered.length ? buffer.buffered.start(0) : 0;
			if (before > start + 1) await update(buffer, () => buffer.remove(0, before));
		});
	}

	#run(op: (buffer: SourceBuffer) => Promise<void>) {
		const next = this.#chain.then(async () => op(await this.#buffer));
		// A failed operation does not block the ones after it.
		this.#chain = next.catch(() => {});
		return next;
	}
}

function update(buffer: SourceBuffer, start: () => void) {
	return new Promise<void>((resolve, reject) => {
		const done = new AbortController();
		const options = { signal: done.signal };
		buffer.addEventListener('updateend', () => (done.abort(), resolve()), options);
		buffer.addEventListener('error', () => (done.abort(), reject(new Error('Flusso audio non riuscito'))), options);
		start();
	});
}

async function write(buffer: SourceBuffer, view: ArrayBufferView) {
	if (!view.byteLength) return;
	const bytes = new Uint8Array(view.buffer as ArrayBuffer, view.byteOffset, view.byteLength);
	await update(buffer, () => buffer.appendBuffer(bytes));
}

async function createEncoder(sampleRate: number): Promise<Encoder> {
	const { Mp3Encoder } = await import('@breezystack/lamejs');
	return new Mp3Encoder(1, sampleRate, KBPS);
}
