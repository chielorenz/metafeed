import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { error } from '@sveltejs/kit';
import { voiceDir, voiceFiles } from '#lib/server/voice.js';
import type { RequestHandler } from './$types';

const TYPES: Record<string, string> = {
	json: 'application/json',
	gguf: 'application/octet-stream',
	safetensors: 'application/octet-stream'
};

// Model files for the in-browser voice (behind login, like every page).
export const GET: RequestHandler = async ({ params, request }) => {
	if (!(await voiceFiles()).includes(params.file)) error(404, 'Voice model not downloaded');
	const path = join(voiceDir(), params.file);
	const info = await stat(path).catch(() => error(404, 'Voice model not downloaded'));
	const etag = `"${info.size.toString(36)}-${info.mtimeMs.toString(36)}"`;
	// The URL carries the model's version (see voiceSettings): a file never changes under it.
	const headers = {
		etag,
		'cache-control': 'private, max-age=31536000, immutable',
		'content-type': TYPES[params.file.split('.').pop()!]
	};
	if (request.headers.get('if-none-match') === etag) return new Response(null, { status: 304, headers });
	const body = Readable.toWeb(createReadStream(path)) as ReadableStream;
	return new Response(body, { headers: { ...headers, 'content-length': String(info.size) } });
};
