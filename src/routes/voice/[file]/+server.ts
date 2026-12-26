import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { error } from '@sveltejs/kit';
import { VOICE_FILES, voiceDir } from '#lib/server/voice.js';
import type { RequestHandler } from './$types';

const TYPES: Record<string, string> = {
	json: 'application/json',
	gguf: 'application/octet-stream',
	safetensors: 'application/octet-stream'
};

// Model files for the in-browser voice (behind login, like every page).
export const GET: RequestHandler = async ({ params, request }) => {
	if (!Object.hasOwn(VOICE_FILES, params.file)) error(404);
	const path = join(voiceDir(), params.file);
	const info = await stat(path).catch(() => error(503, 'Modello vocale non ancora scaricato'));
	const etag = `"${info.size.toString(36)}-${info.mtimeMs.toString(36)}"`;
	const headers = {
		etag,
		'cache-control': 'private, no-cache',
		'content-type': TYPES[params.file.split('.').pop()!]
	};
	if (request.headers.get('if-none-match') === etag) return new Response(null, { status: 304, headers });
	const body = Readable.toWeb(createReadStream(path)) as ReadableStream;
	return new Response(body, { headers: { ...headers, 'content-length': String(info.size) } });
};
