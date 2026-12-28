// The Phonon voice model, run in the browser. The server downloads its files
// once (next to the database) and serves them at /voice/[file], so a gated
// model works too (HF_TOKEN) and the browser never talks to Hugging Face.
// The model is any Phonon repo (VOICE_MODEL, or the language's default), its
// files picked as phonon-tts picks them.
import { createHash } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { DATABASE_PATH, HF_TOKEN, VOICE_MODEL, VOICE_URL } from '$app/env/private';
import { lang, m } from '../i18n/index.js';
import type { VoiceSettings } from '../voice.js';

// The language's default model and voice, unless VOICE_MODEL picks another
// model (then the voice is VOICE_URL, or that model's own).
const MODEL = VOICE_MODEL || m.voice.model;
const VOICE_FILE = VOICE_URL || (VOICE_MODEL ? '' : m.voice.url);

const HUB = 'https://huggingface.co';
const WEIGHTS = ['model.q8.gguf', 'model.safetensors'];
const VOICE_DIRS = ['voices/', 'embeddings/'];
const VOICE = 'voice.safetensors';
// Everything a download may have written, this version or the one before (giulia).
const OWN_FILES = ['config.json', 'tokenizer.json', ...WEIGHTS, VOICE, 'giulia.safetensors'];

/** What is downloaded: written last, so a half download is never used. */
type Installed = {
	model: string;
	voiceUrl: string;
	revision: string;
	weights: string;
	voice: boolean;
};

export function voiceDir() {
	return join(dirname(DATABASE_PATH), 'phonon');
}

const marker = () => join(voiceDir(), 'source.json');

async function installed(): Promise<Installed | null> {
	try {
		const data = JSON.parse(await readFile(marker(), 'utf8')) as Installed;
		return data.model === MODEL && data.voiceUrl === VOICE_FILE ? data : null;
	} catch {
		return null;
	}
}

// The token goes to Hugging Face only (not to a VOICE_URL elsewhere).
const auth = (url: string): Record<string, string> =>
	HF_TOKEN && new URL(url).origin === HUB ? { authorization: `Bearer ${HF_TOKEN}` } : {};

async function download(url: string, path: string) {
	const response = await fetch(url, { headers: auth(url) });
	if (!response.ok || !response.body) throw new Error(`HTTP ${response.status} for ${url}`);
	const part = `${path}.part`;
	try {
		await pipeline(Readable.fromWeb(response.body as import('node:stream/web').ReadableStream), createWriteStream(part));
		await rename(part, path);
	} finally {
		await rm(part, { force: true });
	}
}

// The repo's commit and file list, as phonon-tts reads them.
async function lookUp(repo: string) {
	const url = `${HUB}/api/models/${repo}`;
	const response = await fetch(url, { headers: auth(url), signal: AbortSignal.timeout(30_000) });
	if (response.status === 401 || response.status === 403) {
		throw new Error(`${repo} is gated: set HF_TOKEN, from an account that accepted its terms`);
	}
	if (!response.ok) throw new Error(`HTTP ${response.status} looking up ${repo}`);
	const info = (await response.json()) as { sha: string; siblings: { rfilename: string }[] };
	return { revision: info.sha, files: info.siblings.map((s) => s.rfilename) };
}

async function install(): Promise<Installed> {
	const { revision, files } = await lookUp(MODEL);
	const weights = WEIGHTS.find((name) => files.includes(name));
	for (const required of ['config.json', 'tokenizer.json']) {
		if (!files.includes(required)) throw new Error(`${MODEL} has no ${required}: not a Phonon model`);
	}
	if (!weights) throw new Error(`${MODEL} has no ${WEIGHTS.join(' or ')}`);
	const ownVoice =
		VOICE_DIRS.flatMap((dir) => files.filter((f) => f.startsWith(dir) && f.endsWith('.safetensors')))[0] ??
		(files.includes('default-voice.safetensors') ? 'default-voice.safetensors' : undefined);

	// Only the files this module writes go, never the folder: it sits next to the database.
	const dir = voiceDir();
	await mkdir(dir, { recursive: true });
	for (const name of [...OWN_FILES, 'source.json']) await rm(join(dir, name), { force: true });
	const file = (name: string) => `${HUB}/${MODEL}/resolve/${revision}/${name}`;
	for (const name of ['config.json', 'tokenizer.json', weights]) {
		console.log(`voice: downloading ${MODEL}/${name}`);
		await download(file(name), join(dir, name));
	}
	const voiceUrl = VOICE_FILE || (ownVoice ? file(ownVoice) : '');
	if (voiceUrl) {
		console.log(`voice: downloading the voice ${voiceUrl}`);
		await download(voiceUrl, join(dir, VOICE));
	}
	const done: Installed = { model: MODEL, voiceUrl: VOICE_FILE, revision, weights, voice: Boolean(voiceUrl) };
	await writeFile(marker(), JSON.stringify(done));
	return done;
}

let downloading: Promise<Installed | null> | undefined;

/**
 * Downloads the model when missing or changed (VOICE_MODEL, VOICE_URL); logs
 * and gives up on errors (retried at the next start).
 */
export function downloadVoiceModel() {
	downloading ??= (async () => (await installed()) ?? (await install()))().catch((error) => {
		console.error('voice: download failed:', error instanceof Error ? `${error.message} ${error.cause ?? ''}` : error);
		downloading = undefined;
		return null;
	});
	return downloading;
}

/** The files the browser may ask for, once downloaded. */
export async function voiceFiles() {
	const done = await installed();
	return done ? ['config.json', 'tokenizer.json', done.weights, ...(done.voice ? [VOICE] : [])] : [];
}

/**
 * What the browser needs to load the voice, or null while it is not there.
 * `version` changes with the model, so the browser's cached files are not reused.
 */
export async function voiceSettings(): Promise<VoiceSettings | null> {
	const done = await installed();
	if (!done) return null;
	const version = createHash('sha256').update(`${done.model} ${done.revision} ${done.voiceUrl}`).digest('hex').slice(0, 12);
	const url = (name: string) => `/voice/${name}?v=${version}`;
	return {
		lang,
		config: url('config.json'),
		tokenizer: url('tokenizer.json'),
		weights: done.weights.endsWith('.gguf') ? { q8: url(done.weights) } : { f32: url(done.weights) },
		quant: done.weights.endsWith('.gguf') ? 'q8' : 'f32',
		voice: done.voice ? url(VOICE) : null
	};
}
