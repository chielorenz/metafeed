import assert from 'node:assert/strict';
import { test } from 'vitest';
import { claudeUsage, codexUsage, extractJson } from './llm-cli.ts';

test('extractJson accepts plain, fenced and surrounded JSON', () => {
	assert.deepEqual(extractJson('{"a":1}'), { a: 1 });
	assert.deepEqual(extractJson('```json\n[1, 2]\n```'), [1, 2]);
	assert.deepEqual(extractJson('Ecco il risultato: {"a": {"b": 2}} spero vada bene'), { a: { b: 2 } });
	assert.throws(() => extractJson('nessun json qui'));
});

test('claudeUsage sums every model, cache included', () => {
	const usage = claudeUsage({
		total_cost_usd: 0.05,
		modelUsage: {
			'claude-sonnet': { inputTokens: 10, cacheReadInputTokens: 1000, cacheCreationInputTokens: 200, outputTokens: 300 },
			'claude-haiku': { inputTokens: 5000, outputTokens: 100 }
		}
	});
	assert.deepEqual(usage, {
		provider: 'claude',
		model: 'claude-sonnet + claude-haiku',
		input: 6210,
		cached: 1000,
		output: 400,
		costUsd: 0.05
	});
});

test('codexUsage reads turn.completed events', () => {
	const jsonl = [
		'{"type":"thread.started"}',
		'{"type":"turn.completed","usage":{"input_tokens":10872,"cached_input_tokens":8064,"output_tokens":5}}',
		'not json'
	].join('\n');
	assert.deepEqual(codexUsage(jsonl, 'codex'), { provider: 'codex', model: 'codex', input: 10872, cached: 8064, output: 5 });
});
