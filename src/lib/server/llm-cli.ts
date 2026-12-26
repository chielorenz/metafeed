// Runs Claude Code or Codex in non-interactive mode. No SvelteKit imports, so
// it can be used from tests and scripts.
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export type Provider = 'claude' | 'codex';

type CliOptions = {
	system: string;
	model?: string;
	timeoutMs?: number;
	// Lets Claude read web pages (WebFetch). Codex cannot open a given URL, so it
	// works only with what the prompt contains.
	web?: boolean;
};

// Tokens used by one call. `input` includes the `cached` ones; `costUsd` is
// the API list price (Claude only), not what a subscription pays.
export type Usage = {
	provider: Provider;
	model: string;
	input: number;
	cached: number;
	output: number;
	costUsd?: number;
};

export type Answer = { text: string; usage: Usage };

type ClaudeModelUsage = {
	inputTokens?: number;
	outputTokens?: number;
	cacheReadInputTokens?: number;
	cacheCreationInputTokens?: number;
};

// Sums the per-model usage of a Claude JSON result (WebFetch runs its own model).
export function claudeUsage(output: { modelUsage?: Record<string, ClaudeModelUsage>; total_cost_usd?: number }): Usage {
	const models = Object.entries(output.modelUsage ?? {});
	const sum = (pick: (u: ClaudeModelUsage) => number | undefined) =>
		models.reduce((total, [, u]) => total + (pick(u) ?? 0), 0);
	return {
		provider: 'claude',
		model: models.map(([name]) => name).join(' + '),
		input: sum((u) => (u.inputTokens ?? 0) + (u.cacheReadInputTokens ?? 0) + (u.cacheCreationInputTokens ?? 0)),
		cached: sum((u) => u.cacheReadInputTokens),
		output: sum((u) => u.outputTokens),
		costUsd: output.total_cost_usd
	};
}

// Sums the turn.completed events of `codex exec --json` output.
export function codexUsage(jsonl: string, model: string): Usage {
	const usage: Usage = { provider: 'codex', model, input: 0, cached: 0, output: 0 };
	for (const line of jsonl.split('\n')) {
		if (!line.includes('"turn.completed"')) continue;
		try {
			const u = JSON.parse(line).usage ?? {};
			usage.input += u.input_tokens ?? 0;
			usage.cached += u.cached_input_tokens ?? 0;
			usage.output += u.output_tokens ?? 0;
		} catch {
			// not a JSON line
		}
	}
	return usage;
}

// Article text is untrusted (prompt injection), so the CLIs run with no tools
// except, when asked, WebFetch (Claude), or in a read-only, offline sandbox
// (Codex), in an empty directory. The prompts hold no secrets to leak.
const workdir = join(tmpdir(), 'metafeed-llm');

// The end of the CLI output, where the error is (Codex echoes the prompt before it).
function lastLines(text: string, count = 3) {
	return text.trim().split('\n').slice(-count).join(' ').slice(-400);
}

function run(command: string, args: string[], input: string, timeoutMs: number) {
	mkdirSync(workdir, { recursive: true });
	return new Promise<string>((resolve, reject) => {
		const child = spawn(command, args, { cwd: workdir, stdio: ['pipe', 'pipe', 'pipe'] });
		let stdout = '';
		let stderr = '';
		const timer = setTimeout(() => {
			child.kill('SIGKILL');
			reject(new Error(`${command}: timeout dopo ${timeoutMs / 1000}s`));
		}, timeoutMs);

		child.stdout.on('data', (chunk) => (stdout += chunk));
		child.stderr.on('data', (chunk) => (stderr += chunk));
		child.on('error', (error) => {
			clearTimeout(timer);
			reject(error);
		});
		child.on('close', (code) => {
			clearTimeout(timer);
			if (code === 0) resolve(stdout);
			else reject(new Error(`${command} exit ${code}: ${lastLines(stderr || stdout)}`));
		});
		child.stdin.end(input);
	});
}

async function claude(prompt: string, options: CliOptions): Promise<Answer> {
	const args = [
		'-p',
		'--output-format', 'json',
		'--tools', options.web ? 'WebFetch' : '',
		'--no-session-persistence',
		'--setting-sources', '',
		'--strict-mcp-config',
		'--system-prompt', options.system
	];
	if (options.web) args.push('--allowedTools', 'WebFetch');
	if (options.model) args.push('--model', options.model);

	const output = JSON.parse(await run('claude', args, prompt, options.timeoutMs ?? 120_000));
	if (output.is_error || typeof output.result !== 'string') {
		throw new Error(`claude: ${output.subtype ?? 'errore'} ${output.result ?? ''}`.trim());
	}
	return { text: output.result as string, usage: claudeUsage(output) };
}

async function codex(prompt: string, options: CliOptions): Promise<Answer> {
	const outDir = mkdtempSync(join(tmpdir(), 'metafeed-codex-'));
	const outFile = join(outDir, 'last-message.txt');
	const args = [
		'exec',
		'--json',
		'--sandbox', 'read-only',
		'--skip-git-repo-check',
		'--ephemeral',
		'--ignore-user-config',
		'--ignore-rules',
		'--web-search', 'disabled',
		'--color', 'never',
		'-C', workdir,
		'-o', outFile
	];
	if (options.model) args.push('--model', options.model);
	args.push('-');

	try {
		// Codex has no system prompt option: it goes at the top of the prompt.
		const events = await run('codex', args, `${options.system}\n\n${prompt}`, options.timeoutMs ?? 120_000);
		return { text: readFileSync(outFile, 'utf8'), usage: codexUsage(events, options.model || 'codex') };
	} finally {
		rmSync(outDir, { recursive: true, force: true });
	}
}

export function askCli(provider: Provider, prompt: string, options: CliOptions) {
	return provider === 'claude' ? claude(prompt, options) : codex(prompt, options);
}

// Takes the JSON out of a model answer, tolerating ```json fences or text around it.
export function extractJson(text: string): unknown {
	const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
	const body = (fenced ? fenced[1] : text).trim();
	try {
		return JSON.parse(body);
	} catch {
		const start = body.search(/[[{]/);
		const end = Math.max(body.lastIndexOf('}'), body.lastIndexOf(']'));
		if (start === -1 || end <= start) throw new Error('Nessun JSON nella risposta');
		return JSON.parse(body.slice(start, end + 1));
	}
}
