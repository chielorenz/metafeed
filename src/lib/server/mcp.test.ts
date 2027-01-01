import { createHash, randomBytes } from 'node:crypto';
import { beforeAll, describe, expect, test } from 'vitest';
import { getArticleItem, markRead } from './articles.js';
import { getDb } from './db.js';
import { handleMcp } from './mcp.js';
import { authorizationRedirect, exchange, parseAuthorization, registerClient } from './oauth.js';
import { addArticle, addSource } from './test-data.js';

const origin = 'https://metafeed.example.com';
let token = '';
let summarized = 0;
let plain = 0;

beforeAll(() => {
	const client = registerClient({ redirect_uris: ['https://a.example/cb'] });
	const verifier = randomBytes(32).toString('base64url');
	const params = new URLSearchParams({
		response_type: 'code',
		client_id: client.client_id,
		redirect_uri: 'https://a.example/cb',
		code_challenge: createHash('sha256').update(verifier).digest('base64url'),
		code_challenge_method: 'S256'
	});
	const back = new URL(authorizationRedirect(parseAuthorization(params, origin), origin, true));
	token = exchange(
		new URLSearchParams({ grant_type: 'authorization_code', code: back.searchParams.get('code')!, client_id: client.client_id, code_verifier: verifier }),
		origin,
		null
	).access_token;

	const source = addSource('Il Post');
	summarized = addArticle(source, {
		title: 'Missili',
		url: 'https://www.ilpost.it/missili/',
		content: '<p>Testo del feed</p>',
		summary: { tldr: 'In breve', points: ['uno'], verdict: 'Leggilo', speech: 'non per MCP' }
	});
	plain = addArticle(source, { title: 'Pipì di notte' });
});

let nextId = 1;
async function call(method: string, params: object = {}, headers: Record<string, string> = {}) {
	const response = await handleMcp(
		new Request(`${origin}/mcp`, {
			method: 'POST',
			headers: {
				authorization: `Bearer ${token}`,
				'content-type': 'application/json',
				accept: 'application/json, text/event-stream',
				'mcp-protocol-version': '2025-06-18',
				...headers
			},
			body: JSON.stringify({ jsonrpc: '2.0', id: nextId++, method, params })
		}),
		origin
	);
	const body = await response.text();
	const data = body.match(/^data: (.*)$/m)?.[1] ?? body;
	return { status: response.status, json: JSON.parse(data) };
}

const tool = async (name: string, args: object = {}) => {
	const { json } = await call('tools/call', { name, arguments: args });
	return JSON.parse(json.result.content[0].text);
};

describe('authorization', () => {
	test('without a token: 401 pointing to the OAuth metadata', async () => {
		const response = await handleMcp(new Request(`${origin}/mcp`, { method: 'POST' }), origin);
		expect(response.status).toBe(401);
		expect(response.headers.get('www-authenticate')).toContain(`${origin}/.well-known/oauth-protected-resource/mcp`);
	});

	test('browsers from other sites are refused, GET is not allowed', async () => {
		expect((await call('tools/list', {}, { origin: 'https://evil.example' })).status).toBe(403);
		expect((await handleMcp(new Request(`${origin}/mcp`), origin)).status).toBe(405);
	});
});

describe('tools', () => {
	test('are all listed', async () => {
		const { json } = await call('tools/list');
		expect(json.result.tools.map((t: { name: string }) => t.name).sort()).toEqual([
			'get_article',
			'get_recap',
			'list_articles',
			'list_sources',
			'request_summary',
			'set_status'
		]);
	});

	test('list_articles filters and shows the summary verdict', async () => {
		const all = await tool('list_articles');
		expect(all.articles.map((a: { id: number }) => a.id)).toEqual(expect.arrayContaining([summarized, plain]));
		const missiles = await tool('list_articles', { query: 'missili' });
		expect(missiles.articles.map((a: { id: number }) => a.id)).toEqual([summarized]);
		expect(missiles.articles[0]).toMatchObject({ verdict: 'Leggilo', tldr: 'In breve', app_url: `${origin}/articles/${summarized}` });
		expect((await tool('list_articles', { query: 'notte' })).articles.map((a: { id: number }) => a.id)).toEqual([plain]);
		expect((await tool('list_articles', { query: '100%' })).articles).toEqual([]);
		expect((await tool('list_articles', { summarized: false })).articles.map((a: { id: number }) => a.id)).toEqual([plain]);
	});

	test('get_article by id, Metafeed link or original URL; no speech text', async () => {
		const byId = await tool('get_article', { id: summarized });
		expect(byId).toMatchObject({ title: 'Missili', feed_text: 'Testo del feed' });
		expect(byId.summary).toEqual({ verdict: 'Leggilo', tldr: 'In breve', points: ['uno'] });
		expect((await tool('get_article', { url: `${origin}/articles/${summarized}` })).id).toBe(summarized);
		expect((await tool('get_article', { url: 'https://www.ilpost.it/missili' })).id).toBe(summarized);
		expect((await tool('get_article', { url: 'https://other.example/x' })).error).toBeTruthy();
	});

	test('list_articles filters by read', async () => {
		markRead(plain);
		const ids = async (read: boolean) =>
			((await tool('list_articles', { status: 'all', read })).articles as { id: number }[]).map((a) => a.id);
		expect(await ids(true)).toContain(plain);
		expect(await ids(false)).not.toContain(plain);
	});

	test('set_status archives and restores, and request_summary leaves the article in the inbox', async () => {
		await tool('set_status', { id: plain, status: 'done' });
		expect(getArticleItem(plain)?.status).toBe('done');
		await tool('set_status', { id: plain, status: 'inbox' });
		expect(await tool('request_summary', { id: plain })).toEqual({ id: plain, status: 'inbox', summary_status: 'pending' });
		expect(getArticleItem(plain)?.status).toBe('inbox');
		expect((await tool('set_status', { id: 999_999, status: 'done' })).error).toBeTruthy();
	});

	test('invalid arguments are rejected by the schema', async () => {
		const { json } = await call('tools/call', { name: 'set_status', arguments: { id: plain, status: 'deleted' } });
		expect(json.result?.isError ?? Boolean(json.error)).toBe(true);
	});

	test('list_articles by source name, with % and _ taken literally', async () => {
		const ids = async (source: string) =>
			((await tool('list_articles', { status: 'all', source })).articles as { id: number }[]).map((a) => a.id);
		expect(await ids('post')).toEqual(expect.arrayContaining([summarized, plain]));
		expect(await ids('%')).toEqual([]);
		expect(await ids('Il_Post')).toEqual([]);
	});

	test('get_recap: an error before the first, then the recap', async () => {
		expect((await tool('get_recap')).error).toBeTruthy();
		getDb()
			.prepare("INSERT INTO recap (id, status, text, picks, articles) VALUES (1, 'done', 'Testo', ?, '[]')")
			.run(JSON.stringify([{ id: summarized, reason: 'perché sì' }]));
		const recap = await tool('get_recap');
		expect(recap).toMatchObject({ status: 'done', text: 'Testo' });
		expect(recap.picks).toEqual([
			{ id: summarized, title: 'Missili', reason: 'perché sì', app_url: `${origin}/articles/${summarized}` }
		]);
	});

	test('sources', async () => {
		expect((await tool('list_sources'))[0]).toMatchObject({ title: 'Il Post', enabled: true });
	});
});
