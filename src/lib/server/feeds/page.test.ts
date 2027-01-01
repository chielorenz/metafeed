import { expect, test } from 'vitest';
import { fetchPageText, pageText } from './page.js';

const paragraph = (n: number) => `<p>${'Parola '.repeat(60)}${n}.</p>`;

test('the text of the longest article, without menus, scripts or other articles', () => {
	const html = `<html><head><title>T</title><script>var x = "<p>no</p>";</script></head><body>
		<nav><p>Menu</p></nav>
		<article><h1>Il titolo</h1>${paragraph(1)}${paragraph(2)}<p>Fine &amp; basta</p></article>
		<article><p>Un altro articolo</p></article>
		<footer><p>Copyright</p></footer></body></html>`;
	const text = pageText(html);
	expect(text.split('\n')[0]).toBe('Il titolo');
	expect(text).toContain('Parola Parola');
	expect(text).toContain('Fine & basta');
	expect(text).not.toMatch(/Menu|Copyright|Un altro|var x/);
});

test('without an article, the main paragraphs, else all the text of the page', () => {
	expect(pageText(`<body><div>${paragraph(1)}${paragraph(2)}</div></body>`)).toContain('2.');
	expect(pageText('<body><div>Solo testo</div></body>')).toBe('Solo testo');
});

test('a long text is cut at a word', () => {
	const text = pageText(`<article>${paragraph(1)}</article>`, 50);
	expect(text.length).toBeLessThanOrEqual(51);
	expect(text.endsWith('Parola…')).toBe(true);
});

test('addresses of this machine or its network are refused', async () => {
	for (const url of ['http://127.0.0.1/', 'http://localhost:5173/', 'http://192.168.1.1/', 'http://[::1]/', 'file:///etc/passwd']) {
		await expect(fetchPageText(url)).rejects.toThrow();
	}
});
