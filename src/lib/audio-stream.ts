// One continuous audio stream for a track, as a music site streams a song:
// the voice's pieces are encoded as MP3 and appended, as they are written, to
// a MediaSource that an <audio> element plays. To Android Chrome it is one
// long piece of media, which goes on with the screen off and has controls in
// the notifications; many short files one after the other were silenced.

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
	/** For the <audio> element's `src` (the player revokes it when done). */
	readonly url: string;

	#source: MediaSource;
	#open: Promise<void>;
	#buffer: SourceBuffer | undefined;
	#encoder: Encoder | undefined;

	constructor() {
		this.#source = new MediaSource();
		this.#open = new Promise((resolve) => this.#source.addEventListener('sourceopen', () => resolve(), { once: true }));
		this.url = URL.createObjectURL(this.#source);
	}

	/** Adds a piece at the end; resolves once it can be played. The element must already use `url`. */
	async append(pcm: Float32Array, sampleRate: number) {
		this.#encoder ??= await createEncoder(sampleRate);
		await this.#write(this.#encoder.encodeBuffer(toInt16(pcm)));
	}

	/** No more pieces: the element plays what is left, then ends. */
	async end() {
		if (this.#encoder) await this.#write(this.#encoder.flush());
		await this.#open;
		if (this.#source.readyState === 'open') this.#source.endOfStream();
	}

	async #write(view: ArrayBufferView) {
		const bytes = new Uint8Array(view.buffer as ArrayBuffer, view.byteOffset, view.byteLength);
		await this.#open;
		if (!this.#buffer) {
			this.#buffer = this.#source.addSourceBuffer('audio/mpeg');
			// MP3 has no timestamps: each piece goes after the one before.
			this.#buffer.mode = 'sequence';
		}
		if (!bytes.length) return;
		const buffer = this.#buffer;
		await new Promise<void>((resolve, reject) => {
			const done = new AbortController();
			const options = { signal: done.signal };
			buffer.addEventListener('updateend', () => (done.abort(), resolve()), options);
			buffer.addEventListener('error', () => (done.abort(), reject(new Error('Flusso audio non riuscito'))), options);
			buffer.appendBuffer(bytes);
		});
	}
}

async function createEncoder(sampleRate: number): Promise<Encoder> {
	const { Mp3Encoder } = await import('@breezystack/lamejs');
	return new Mp3Encoder(1, sampleRate, KBPS);
}
