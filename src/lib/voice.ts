// The Phonon voice model, loaded once per page in a Web Worker. Which model,
// voice and language come from the server (/api/voice: APP_LANGUAGE and the
// VOICE_* variables); its files are served by /voice/[file] and kept by the package in
// the browser's Cache API.
import type { LoadProgress, PhononTTS } from 'phonon-tts';
import { m } from './i18n/index.js';

/** How to load the voice: what /api/voice answers. */
export type VoiceSettings = {
	lang: string;
	config: string;
	tokenizer: string;
	weights: { q8?: string; f32?: string };
	quant: 'q8' | 'f32';
	voice: string | null;
};

let loading: Promise<PhononTTS> | undefined;
async function settings(): Promise<VoiceSettings> {
	const response = await fetch('/api/voice');
	if (!response.ok) throw new Error(m.player.noVoice);
	return response.json();
}

export function loadVoice(onProgress?: (progress: LoadProgress) => void) {
	loading ??= Promise.all([settings(), import('phonon-tts')])
		.then(async ([voice, { PhononTTS }]) => {
			return PhononTTS.load({
				lang: voice.lang as Parameters<typeof PhononTTS.load>[0]['lang'],
				quant: voice.quant,
				model: {
					weights: voice.weights,
					tokenizer: voice.tokenizer,
					config: voice.config,
					...(voice.voice ? { voices: { default: voice.voice }, defaultVoice: 'default' } : {})
				},
				device: 'auto',
				onProgress
			});
		})
		.catch((error) => {
			loading = undefined;
			throw error;
		});
	return loading;
}

/** Turns the voice's samples into a WAV file (loaded with the voice, not before). */
export const loadWavEncoder = () => import('phonon-tts').then((m) => m.encodeWav);
