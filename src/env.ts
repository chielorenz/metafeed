import { defineEnvVars } from '@sveltejs/kit/env';
import { building } from '$app/env';

// Required at runtime, optional while building the app.
function required(value: string | undefined) {
	if (!value && !building) throw new Error('missing value');
	return value ?? '';
}

export const variables = defineEnvVars({
	LOGIN_TOKEN: {
		description: 'Token asked on the login page',
		schema: required
	},
	SESSION_SECRET: {
		description: 'Secret used to sign the session cookie',
		schema: required
	},
	LLM_PROVIDER: {
		description: 'LLM tried first: claude or codex (the other is the fallback)',
		schema: (value) => {
			if (value && value !== 'claude' && value !== 'codex') throw new Error('expected claude or codex');
			return value || 'claude';
		}
	},
	CLAUDE_MODEL_FAST: {
		description: 'Claude model for frequent, simple tasks',
		schema: (value) => value || 'haiku'
	},
	CLAUDE_MODEL_SMART: {
		description: 'Claude model for summaries and chat',
		schema: (value) => value || 'sonnet'
	},
	CODEX_MODEL_FAST: {
		description: 'Codex model for frequent tasks (empty: Codex default)',
		schema: (value) => value ?? ''
	},
	CODEX_MODEL_SMART: {
		description: 'Codex model for summaries and chat (empty: Codex default)',
		schema: (value) => value ?? ''
	},
	RECAP_TIME: {
		description: 'Local time (HH:MM) when the daily recap is generated',
		schema: (value) => {
			if (value && !/^\d{2}:\d{2}$/.test(value)) throw new Error('expected HH:MM');
			return value || '21:00';
		}
	},
	RETENTION_DAYS: {
		description: 'Read articles older than this many days are deleted',
		schema: (value) => value || '90'
	},
	HF_TOKEN: {
		description: 'Hugging Face token, used once to download the Phonon voice model (empty: no voice)',
		schema: (value) => value ?? ''
	},
	DATABASE_PATH: {
		description: 'Path of the SQLite database file',
		schema: (value) => value || 'data/metafeed.db'
	}
});
