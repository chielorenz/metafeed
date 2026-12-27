import assert from 'node:assert/strict';
import { expect, test } from 'vitest';
import { parseFeed, plainText } from './parse.ts';

test('RSS 2.0 with CDATA, entities, enclosure and content:encoded', () => {
	const feed = parseFeed(
		`<?xml version="1.0"?>
		<rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:dc="http://purl.org/dc/elements/1.1/">
		<channel>
			<title>Blog &amp; Co</title>
			<link>https://example.com/</link>
			<item>
				<title><![CDATA[Primo <b>post</b>]]></title>
				<link>https://example.com/1</link>
				<guid isPermaLink="false">id-1</guid>
				<pubDate>Tue, 10 Jun 2025 04:00:00 GMT</pubDate>
				<dc:creator>Anna</dc:creator>
				<description>Breve</description>
				<content:encoded><![CDATA[<p>Testo <img src="/img.png"></p>]]></content:encoded>
				<enclosure url="https://example.com/a.jpg" type="image/jpeg" length="1"/>
			</item>
			<item>
				<title>Caff&#232; &#x26; altro</title>
				<guid>https://example.com/2</guid>
			</item>
		</channel></rss>`,
		'https://example.com/feed.xml'
	);

	assert.equal(feed.title, 'Blog & Co');
	assert.equal(feed.items.length, 2);
	assert.deepEqual(feed.items[0], {
		guid: 'id-1',
		url: 'https://example.com/1',
		commentsUrl: null,
		title: 'Primo post',
		author: 'Anna',
		publishedAt: '2025-06-10T04:00:00.000Z',
		content: '<p>Testo <img src="/img.png"></p>',
		imageUrl: 'https://example.com/a.jpg'
	});
	assert.equal(feed.items[1].title, 'Caffè & altro');
	assert.equal(feed.items[1].url, 'https://example.com/2', 'permalink guid used as link');
	assert.equal(feed.items[1].publishedAt, null);
});

test('Atom with alternate link, author and escaped HTML content', () => {
	const feed = parseFeed(
		`<?xml version="1.0" encoding="utf-8"?>
		<feed xmlns="http://www.w3.org/2005/Atom">
			<title type="text">Atom blog</title>
			<link href="https://atom.example/" rel="alternate"/>
			<entry>
				<title>Entry</title>
				<link rel="self" href="https://atom.example/self"/>
				<link rel="alternate" type="text/html" href="/posts/1"/>
				<id>urn:uuid:1</id>
				<updated>2025-06-10T10:00:00+02:00</updated>
				<author><name>Bob</name><email>b@x</email></author>
				<content type="html">&lt;p&gt;Ciao&lt;/p&gt;</content>
			</entry>
		</feed>`,
		'https://atom.example/feed'
	);

	assert.equal(feed.title, 'Atom blog');
	assert.deepEqual(feed.items[0], {
		guid: 'urn:uuid:1',
		url: 'https://atom.example/posts/1',
		commentsUrl: null,
		title: 'Entry',
		author: 'Bob',
		publishedAt: '2025-06-10T08:00:00.000Z',
		content: '<p>Ciao</p>',
		imageUrl: null
	});
});

test('RSS 1.0 (RDF) with dc:date and media:thumbnail', () => {
	const feed = parseFeed(
		`<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#" xmlns="http://purl.org/rss/1.0/">
			<channel><title>RDF</title></channel>
			<item rdf:about="https://rdf.example/1">
				<title>Uno</title>
				<link>https://rdf.example/1</link>
				<dc:date>2025-06-10T00:00:00Z</dc:date>
				<media:thumbnail url="https://rdf.example/t.jpg"/>
			</item>
		</rdf:RDF>`,
		'https://rdf.example/rss'
	);

	assert.equal(feed.title, 'RDF');
	assert.equal(feed.items[0].guid, 'https://rdf.example/1');
	assert.equal(feed.items[0].publishedAt, '2025-06-10T00:00:00.000Z');
	assert.equal(feed.items[0].imageUrl, 'https://rdf.example/t.jpg');
});

test('HTML page is rejected', () => {
	assert.throws(() => parseFeed('<html><body>ciao</body></html>', 'https://x.org'));
});

test('links and images are kept only when http(s)', () => {
	const xml = `<rss><channel><item>
		<guid>a</guid><link>javascript:alert(1)</link><title>X</title>
		<description>&lt;img src="data:image/png;base64,AAAA"&gt;</description>
	</item><item>
		<guid>b</guid><link>/relative/path</link><title>Y</title>
		<enclosure url="//cdn.example.com/i.jpg" type="image/jpeg"/>
	</item></channel></rss>`;
	const [bad, good] = parseFeed(xml, 'https://example.com/feed.xml').items;
	expect(bad.url).toBeNull();
	expect(bad.imageUrl).toBeNull();
	expect(good.url).toBe('https://example.com/relative/path');
	expect(good.imageUrl).toBe('https://cdn.example.com/i.jpg');
});

test('RSS <comments> gives the discussion page', () => {
	const xml = `<rss><channel><item>
		<title>Link</title><link>https://example.com/post</link>
		<comments>https://news.ycombinator.com/item?id=1</comments>
	</item><item>
		<title>Blog</title><link>https://blog.org/a</link><slash:comments>4</slash:comments>
		<comments>javascript:alert(1)</comments>
	</item></channel></rss>`;
	const [hn, blog] = parseFeed(xml, 'https://news.ycombinator.com/rss').items;
	expect(hn.url).toBe('https://example.com/post');
	expect(hn.commentsUrl).toBe('https://news.ycombinator.com/item?id=1');
	expect(blog.commentsUrl).toBeNull();
});

test('<comments> pointing to the article itself is not a discussion', () => {
	const xml = `<rss><channel><item>
		<title>WordPress</title><link>https://www.ilpost.it/2026/12/24/a/</link>
		<comments>https://www.ilpost.it/2026/12/24/a/#respond</comments>
	</item><item>
		<title>Ask HN</title><link>https://news.ycombinator.com/item?id=2</link>
		<comments>https://news.ycombinator.com/item?id=2</comments>
	</item></channel></rss>`;
	const items = parseFeed(xml, 'https://example.com/feed').items;
	expect(items.map((i) => i.commentsUrl)).toEqual([null, null]);
});

test('plainText strips HTML and cuts at a word', () => {
	expect(plainText(null)).toBe('');
	expect(plainText('<p>Uno <b>due</b>&nbsp;tre</p>')).toBe('Uno due tre');
	expect(plainText('<p>parola lunghissima finale</p>', 19)).toBe('parola lunghissima…');
	expect(plainText('<p>parola lunghissima finale</p>', 18)).toBe('parola…');
	expect(plainText('corto', 18)).toBe('corto');
});
