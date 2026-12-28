import { expect, test } from 'vitest';
import { addArticle, addSource } from '#lib/server/test-data.js';
import { GET } from './+server.js';

const request = (params: string) =>
	GET({ url: new URL(`https://metafeed.example/api/articles/summaries?${params}`) } as Parameters<typeof GET>[0]);

test('the summaries endpoint applies filters to both response formats', async () => {
	const source = addSource();
	const summary = { tldr: 'Luna' };
	const older = addArticle(source, { title: 'Primo', summary, status: 'done' });
	const newer = addArticle(source, { title: 'Secondo', summary, status: 'done' });
	addArticle(source, { title: 'Luna senza riassunto', status: 'done' });
	addArticle(source, { title: 'Altro', summary });
	addArticle(addSource(), { summary, status: 'done' });

	const params = `status=done&source=${source}&q=luna`;
	expect(await (await request(params)).json()).toEqual({
		summaries: [{ id: newer, title: 'Secondo' }, { id: older, title: 'Primo' }]
	});
	const { ids } = await (await request(`${params}&ids=1`)).json();
	expect(ids.sort((a: number, b: number) => a - b)).toEqual([older, newer]);
});
