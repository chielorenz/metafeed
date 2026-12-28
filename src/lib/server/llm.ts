import { CLAUDE_MODEL, CODEX_MODEL, LLM_PROVIDER } from '$app/env/private';
import { askCli, type Answer, type Provider } from './llm-cli.js';
import { recordLlmUsage, type UsageKind } from './stats.js';

export { extractJson } from './llm-cli.js';

// One model per provider, for summaries and recap.
const models: Record<Provider, string> = { claude: CLAUDE_MODEL, codex: CODEX_MODEL };

type AskOptions = { system: string; web?: boolean };

export async function ask(kind: UsageKind, prompt: string, options: AskOptions) {
	const answer = await askWithUsage(prompt, options);
	recordLlmUsage(kind, answer.usage);
	return answer.text;
}

// Tries the configured provider first, then the other one.
async function askWithUsage(prompt: string, options: AskOptions): Promise<Answer> {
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
