// Minimal RSS 2.0 / RSS 1.0 (RDF) / Atom parser, based on regular expressions.
// Good enough for well-formed feeds; it does not try to be a full XML parser.
import { m } from '#lib/i18n/index.js';

type FeedItem = {
	guid: string;
	url: string | null;
	// Discussion page (RSS <comments>), e.g. the Hacker News thread of a link.
	commentsUrl: string | null;
	title: string;
	author: string | null;
	publishedAt: string | null;
	content: string | null;
	imageUrl: string | null;
};

type Feed = {
	title: string | null;
	items: FeedItem[];
};

const ENTITIES: Record<string, string> = {
	amp: '&',
	lt: '<',
	gt: '>',
	quot: '"',
	apos: "'",
	nbsp: ' '
};

export function decodeEntities(text: string) {
	return text.replace(/&(#x[0-9a-f]+|#[0-9]+|[a-z]+);/gi, (match, code: string) => {
		if (code[0] === '#') {
			const n = code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
			return Number.isNaN(n) ? match : String.fromCodePoint(n);
		}
		return ENTITIES[code.toLowerCase()] ?? match;
	});
}

// Text of an element: CDATA is kept as is, everything else is entity-decoded.
function text(raw: string) {
	const parts = raw.split(/<!\[CDATA\[([\s\S]*?)\]\]>/);
	return parts
		.map((part, i) => (i % 2 === 1 ? part : decodeEntities(part)))
		.join('')
		.trim();
}

function stripTags(html: string) {
	return decodeEntities(html.replace(/<[^>]*>/g, ' '))
		.replace(/\s+/g, ' ')
		.trim();
}

// The text of feed HTML (content or summary), cut at a word within `max` characters.
export function plainText(html: string | null, max = Infinity) {
	const text = html ? stripTags(html) : '';
	return text.length > max ? `${text.slice(0, max).replace(/\s+\S*$/, '')}…` : text;
}

function escape(name: string) {
	return name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// First element with one of the given names (namespace prefix included, e.g. "dc:creator").
function element(xml: string, ...names: string[]) {
	for (const name of names) {
		const match = xml.match(new RegExp(`<${escape(name)}(\\s[^>]*)?>([\\s\\S]*?)</${escape(name)}>`, 'i'));
		if (match) return { attrs: match[1] ?? '', body: match[2] };
	}
	return null;
}

function value(xml: string, ...names: string[]) {
	const found = element(xml, ...names);
	const result = found ? text(found.body) : '';
	return result || null;
}

function attr(attrs: string, name: string) {
	const match = attrs.match(new RegExp(`\\s${escape(name)}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i'));
	return match ? decodeEntities(match[1] ?? match[2]) : null;
}

// Self-closing or not: <tag a="b"/> or <tag a="b">...</tag>
function tags(xml: string, name: string) {
	return [...xml.matchAll(new RegExp(`<${escape(name)}(\\s[^>]*?)?/?>`, 'gi'))].map((m) => m[1] ?? '');
}

function blocks(xml: string, name: string) {
	return [...xml.matchAll(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'gi'))].map(
		(m) => m[1]
	);
}

function toIso(date: string | null) {
	if (!date) return null;
	const time = Date.parse(date);
	return Number.isNaN(time) ? null : new Date(time).toISOString();
}

// Absolute http(s) URL, or null: links and images end up in href and src, where
// a "javascript:" URL from a feed would run in the app.
function absolute(url: string | null, base: string) {
	if (!url) return null;
	try {
		const parsed = new URL(url, base);
		return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.href : null;
	} catch {
		return null;
	}
}

// The discussion page, only when it is not the article itself: WordPress puts
// the article's own "#respond" form in <comments>, and on Hacker News or Macchina
// Zero a text post is its own discussion.
function discussion(comments: string | null, url: string | null) {
	if (!comments) return null;
	const page = (u: string) => u.replace(/#.*$/, '');
	return url && page(comments) === page(url) ? null : comments;
}

function imageFrom(item: string, content: string | null) {
	for (const attrs of tags(item, 'enclosure')) {
		if (attr(attrs, 'type')?.startsWith('image/')) return attr(attrs, 'url');
	}
	for (const name of ['media:thumbnail', 'media:content']) {
		for (const attrs of tags(item, name)) {
			const medium = attr(attrs, 'medium');
			const type = attr(attrs, 'type');
			if (name === 'media:thumbnail' || medium === 'image' || type?.startsWith('image/')) {
				const url = attr(attrs, 'url');
				if (url) return url;
			}
		}
	}
	const img = content?.match(/<img\s[^>]*src\s*=\s*["']([^"']+)["']/i);
	return img ? decodeEntities(img[1]) : null;
}

function atomLink(entry: string) {
	const links = tags(entry, 'link');
	const alternate = links.find((a) => (attr(a, 'rel') ?? 'alternate') === 'alternate');
	return attr(alternate ?? links[0] ?? '', 'href');
}

function parseItem(xml: string, isAtom: boolean, base: string): FeedItem | null {
	const rawTitle = value(xml, 'title');
	const content = value(xml, 'content:encoded', 'content', 'description', 'summary');
	const id = value(xml, 'guid', 'id');
	// Some RSS feeds have no <link> and use a permalink <guid> instead.
	const link = isAtom ? atomLink(xml) : (value(xml, 'link') ?? (id?.match(/^https?:\/\//) ? id : null));
	const url = absolute(link, base);
	const guid = id ?? url;
	if (!guid) return null;

	const author = isAtom
		? value(element(xml, 'author')?.body ?? '', 'name')
		: value(xml, 'dc:creator', 'author');

	return {
		guid,
		url,
		commentsUrl: isAtom ? null : discussion(absolute(value(xml, 'comments'), base), url),
		title: (rawTitle && stripTags(rawTitle)) || (content && stripTags(content).slice(0, 120)) || m.errors.untitled,
		author: author && stripTags(author),
		publishedAt: toIso(value(xml, 'pubDate', 'published', 'dc:date', 'updated')),
		content,
		imageUrl: absolute(imageFrom(xml, content), base)
	};
}

export function parseFeed(xml: string, feedUrl: string): Feed {
	// Comments may contain fake markup.
	xml = xml.replace(/<!--[\s\S]*?-->/g, '');

	const isAtom = /<feed[\s>]/i.test(xml) && !/<rss[\s>]/i.test(xml);
	const itemBlocks = isAtom ? blocks(xml, 'entry') : blocks(xml, 'item');
	if (itemBlocks.length === 0 && !/<(rss|feed|rdf:RDF)[\s>]/i.test(xml)) {
		throw new Error(m.errors.notAFeed);
	}

	// The feed title is the first <title> outside of items.
	const head = xml.split(isAtom ? /<entry[\s>]/i : /<item[\s>]/i)[0];
	const title = value(head, 'title');

	return {
		title: title && stripTags(title),
		items: itemBlocks.map((b) => parseItem(b, isAtom, feedUrl)).filter((i) => i !== null)
	};
}
