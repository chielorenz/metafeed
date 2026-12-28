import { defineEnvVars } from '@sveltejs/kit/env';
import { building } from '$app/env';
import { isLanguage, LANGUAGES } from './lib/i18n/languages.js';


// Required at runtime, optional while building the app. The placeholders of
// .env.example are refused, so a copied file cannot go live unchanged.
function required(value: string | undefined) {
	if (building) return value ?? '';
	if (!value) throw new Error('missing value');
	if (value.startsWith('change-me')) throw new Error('still the placeholder of .env.example');
	return value;
}

export const variables = defineEnvVars({
	LOGIN_TOKEN: {
		description: 'Token asked on the login page',
		schema: required
	},
	SESSION_SECRET: {
		description: 'Secret used to sign the session cookie (at least 32 characters: openssl rand -hex 32)',
		schema: (value) => {
			const secret = required(value);
			if (!building && secret.length < 32) throw new Error('at least 32 characters (openssl rand -hex 32)');
			return secret;
		}
	},
	LLM_PROVIDER: {
		description: 'LLM tried first: claude or codex (the other is the fallback)',
		schema: (value) => {
			if (value && value !== 'claude' && value !== 'codex') throw new Error('expected claude or codex');
			return value || 'claude';
		}
	},
	CLAUDE_MODEL: {
		description: 'Claude model for summaries and recap',
		schema: (value) => value || 'sonnet'
	},
	CODEX_MODEL: {
		description: 'Codex model for summaries and recap (empty: Codex default)',
		schema: (value) => value ?? ''
	},
	RECAP_TIMES: {
		description: 'Local times (HH:MM, comma separated) when the recap is refreshed, if new articles arrived',
		schema: (value) => {
			if (value && !/^\d{2}:\d{2}(,\d{2}:\d{2})*$/.test(value)) throw new Error('expected HH:MM,HH:MM,…');
			return value || '08:00,12:00,16:00,20:00';
		}
	},
	RETENTION_DAYS: {
		description: 'Articles archived more than this many days ago are deleted (the ones in the list are kept)',
		schema: (value) => value || '90'
	},
	APP_LANGUAGE: {
		description: 'Language of the interface, the summaries, the recap and the voice: en, it (one file each in src/lib/i18n)',
		public: true,
		schema: (value) => {
			const code = value?.trim() || 'en';
			if (!isLanguage(code)) throw new Error(`expected one of ${Object.keys(LANGUAGES).join(', ')}`);
			return code;
		}
	},
	VOICE_MODEL: {
		description: "Hugging Face repo of the Phonon voice model (empty: the language's default, e.g. gradium/phonon-31m-en)",
		schema: (value) => {
			const repo = value?.trim() ?? '';
			if (repo && !/^[\w.-]+\/[\w.-]+$/.test(repo)) throw new Error('expected owner/name');
			return repo;
		}
	},
	VOICE_URL: {
		description: "URL of a voice .safetensors file (e.g. from gradium/phonon-voices); empty: the language's default voice",
		schema: (value) => {
			const url = value?.trim() ?? '';
			if (url && !url.startsWith('https://')) throw new Error('expected an https URL');
			return url;
		}
	},
	HF_TOKEN: {
		description: 'Hugging Face token, to download a gated voice model (e.g. the Phonon 40m ones)',
		schema: (value) => value ?? ''
	},
	DATABASE_PATH: {
		description: 'Path of the SQLite database file',
		schema: (value) => value || 'data/metafeed.db'
	}
});
