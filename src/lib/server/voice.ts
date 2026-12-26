import { createWriteStream } from 'node:fs';
import { mkdir, rename, rm, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { DATABASE_PATH, HF_TOKEN } from '$app/env/private';

// Phonon 40m Italian (CC BY-NC 4.0, gated: the token's account must accept the
// terms) and the voice Giulia from the open voice catalog (Apache 2.0). The
// files are downloaded once next to the database and served to the browser,
// which runs the model on the device.
const MODEL = 'https://huggingface.co/gradium/phonon-40m-it/resolve/main';
const VOICES = 'https://huggingface.co/gradium/phonon-voices/resolve/main/voices';

export const VOICE_FILES: Record<string, string> = {
	'config.json': `${MODEL}/config.json`,
	'tokenizer.json': `${MODEL}/tokenizer.json`,
	'model.q8.gguf': `${MODEL}/model.q8.gguf`,
	'giulia.safetensors': `${VOICES}/63hMklyfBFgOe0Im.safetensors`
};

export function voiceDir() {
	return join(dirname(DATABASE_PATH), 'phonon');
}

async function exists(path: string) {
	return stat(path).then(
		() => true,
		() => false
	);
}

async function download(url: string, path: string) {
	const response = await fetch(url, {
		headers: HF_TOKEN ? { authorization: `Bearer ${HF_TOKEN}` } : {}
	});
	if (!response.ok || !response.body) throw new Error(`HTTP ${response.status} for ${url}`);
	const part = `${path}.part`;
	try {
		await pipeline(Readable.fromWeb(response.body as import("node:stream/web").ReadableStream), createWriteStream(part));
		await rename(part, path);
	} finally {
		await rm(part, { force: true });
	}
}

let downloading: Promise<void> | undefined;

/** Downloads the missing model files; logs and gives up on errors (retried at the next start). */
export function downloadVoiceModel() {
	downloading ??= (async () => {
		const dir = voiceDir();
		await mkdir(dir, { recursive: true });
		for (const [name, url] of Object.entries(VOICE_FILES)) {
			const path = join(dir, name);
			if (await exists(path)) continue;
			if (!HF_TOKEN && url.startsWith(MODEL)) {
				console.warn('voice: HF_TOKEN missing, the voice model is not downloaded');
				return;
			}
			console.log(`voice: downloading ${name}`);
			await download(url, path);
		}
	})().catch((error) => {
		console.error('voice: download failed:', error instanceof Error ? `${error.message} ${error.cause ?? ''}` : error);
		downloading = undefined;
	});
	return downloading;
}
