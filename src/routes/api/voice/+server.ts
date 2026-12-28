import { error, json } from '@sveltejs/kit';
import { voiceSettings } from '#lib/server/voice.js';
import type { RequestHandler } from './$types';
import { m } from '#lib/i18n/index.js';

// GET /api/voice  →  how the browser loads the voice (language, file URLs);
// 503 while the model is not downloaded (no HF_TOKEN for a gated model, or still downloading).
export const GET: RequestHandler = async () => {
	const settings = await voiceSettings();
	if (!settings) error(503, m.player.noVoice);
	return json(settings, { headers: { 'cache-control': 'no-store' } });
};
