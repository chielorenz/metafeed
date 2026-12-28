// The voice download, against a fake Hugging Face: which files are picked,
// the settings for the browser, and a new download when the model changes.
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeEach, expect, test, vi } from 'vitest';

const dir = mkdtempSync(join(tmpdir(), 'metafeed-voice-'));
const env = vi.hoisted(() => ({ VOICE_MODEL: '', VOICE_URL: '', HF_TOKEN: '' }));

vi.mock('$app/env/private', async (original) => ({
	...(await original<object>()),
	DATABASE_PATH: join(dir, 'metafeed.db'),
	get VOICE_MODEL() {
		return env.VOICE_MODEL;
	},
	get VOICE_URL() {
		return env.VOICE_URL;
	},
	get HF_TOKEN() {
		return env.HF_TOKEN;
	}
}));

const repos: Record<string, string[]> = {
	'gradium/phonon-31m-en': ['config.json', 'tokenizer.json', 'model.safetensors', 'model.q8.gguf', 'voices/alba.safetensors', 'README.md'],
	'gradium/phonon-40m-it': ['config.json', 'tokenizer.json', 'model.q8.gguf']
};
const requested: string[] = [];
const authorized: string[] = [];

beforeEach(() => {
	requested.length = 0;
	authorized.length = 0;
	vi.stubGlobal(
		'fetch',
		vi.fn(async (url: string, init?: RequestInit) => {
			requested.push(url);
			if ((init?.headers as Record<string, string> | undefined)?.authorization) authorized.push(url);
			const api = url.match(/\/api\/models\/(.+)$/);
			if (api) return Response.json({ sha: 'abc123', siblings: repos[api[1]].map((rfilename) => ({ rfilename })) });
			return new Response(`bytes of ${url}`);
		})
	);
	vi.resetModules();
});

afterEach(() => vi.unstubAllGlobals());
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const load = () => import('./voice.js');

test("without VOICE_MODEL: the language's model, its q8 weights and own voice, pinned to the commit", async () => {
	const voice = await load();
	expect(await voice.voiceSettings()).toBeNull();
	await voice.downloadVoiceModel();

	expect(requested.slice(1)).toEqual([
		'https://huggingface.co/gradium/phonon-31m-en/resolve/abc123/config.json',
		'https://huggingface.co/gradium/phonon-31m-en/resolve/abc123/tokenizer.json',
		'https://huggingface.co/gradium/phonon-31m-en/resolve/abc123/model.q8.gguf',
		'https://huggingface.co/gradium/phonon-31m-en/resolve/abc123/voices/alba.safetensors'
	]);
	expect(await voice.voiceFiles()).toEqual(['config.json', 'tokenizer.json', 'model.q8.gguf', 'voice.safetensors']);
	const settings = await voice.voiceSettings();
	expect(settings).toMatchObject({ lang: 'en', quant: 'q8' });
	expect(settings?.weights.q8).toMatch(/^\/voice\/model\.q8\.gguf\?v=\w{12}$/);
	expect(settings?.voice).toMatch(/^\/voice\/voice\.safetensors\?v=/);
});

test('a different model or voice replaces the files; the same one is kept', async () => {
	env.VOICE_MODEL = 'gradium/phonon-40m-it';
	env.VOICE_URL = 'https://huggingface.co/gradium/phonon-voices/resolve/main/voices/giulia.safetensors';
	const voice = await load();
	const before = (await voice.voiceSettings())?.config;
	await voice.downloadVoiceModel();

	expect(requested.at(-1)).toBe(env.VOICE_URL);
	expect(readdirSync(join(dir, 'phonon')).sort()).toEqual(
		['config.json', 'model.q8.gguf', 'source.json', 'tokenizer.json', 'voice.safetensors']
	);
	expect((await voice.voiceSettings())?.config).not.toBe(before);

	vi.resetModules();
	requested.length = 0;
	await (await load()).downloadVoiceModel();
	expect(requested).toEqual([]);
});

test('HF_TOKEN goes to Hugging Face only, not to a voice hosted elsewhere', async () => {
	env.HF_TOKEN = 'hf_test';
	env.VOICE_URL = 'https://huggingface.co.example.com/voice.safetensors';
	await (await load()).downloadVoiceModel();

	expect(requested.at(-1)).toBe(env.VOICE_URL);
	expect(authorized.length).toBeGreaterThan(0);
	expect(authorized.every((url) => url.startsWith('https://huggingface.co/'))).toBe(true);
});
