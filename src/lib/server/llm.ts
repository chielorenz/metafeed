import { CLAUDE_MODEL, CODEX_MODEL, LLM_PROVIDER } from '$app/env/private';
import { askCli, type Answer, type Provider } from './llm-cli.js';

export { extractJson, type Usage } from './llm-cli.js';

// One model per provider, for summaries, chat and recap.
const models: Record<Provider, string> = { claude: CLAUDE_MODEL, codex: CODEX_MODEL };

type AskOptions = { system: string; web?: boolean };

export async function ask(prompt: string, options: AskOptions) {
	return (await askWithUsage(prompt, options)).text;
}

// Tries the configured provider first, then the other one.
export async function askWithUsage(prompt: string, options: AskOptions): Promise<Answer> {
	const first = LLM_PROVIDER as Provider;
	const order: Provider[] = first === 'codex' ? ['codex', 'claude'] : ['claude', 'codex'];
	const errors: string[] = [];

	for (const provider of order) {
		try {
			const model = models[provider] || undefined;
			return await askCli(provider, prompt, {
				system: options.system,
				model,
				web: options.web,
				timeoutMs: options.web ? 240_000 : 120_000
			});
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error);
			console.error(`llm ${provider}: ${message}`);
			errors.push(`${provider}: ${message}`);
		}
	}
	throw new Error(errors.join(' | '));
}
