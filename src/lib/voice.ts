// The Phonon voice model, loaded once per page in a Web Worker. Its files are
// served by /voice/[file] and kept by the package in the browser's Cache API.
import type { LoadProgress, PhononTTS } from 'phonon-tts';

let loading: Promise<PhononTTS> | undefined;

export function loadVoice(onProgress?: (progress: LoadProgress) => void) {
	loading ??= import('phonon-tts')
		.then(({ PhononTTS }) =>
			PhononTTS.load({
				lang: 'it',
				model: {
					weights: { q8: '/voice/model.q8.gguf' },
					tokenizer: '/voice/tokenizer.json',
					config: '/voice/config.json',
					voices: { giulia: '/voice/giulia.safetensors' },
					defaultVoice: 'giulia'
				},
				device: 'auto',
				onProgress
			})
		)
		.catch((error) => {
			loading = undefined;
			throw error;
		});
	return loading;
}

/** Turns the voice's samples into a WAV file (loaded with the voice, not before). */
export const loadWavEncoder = () => import('phonon-tts').then((m) => m.encodeWav);
