// An article's page downloaded by the server, and its text: what the summary
// is written from. Reading it here, instead of letting the model open it with
// its WebFetch tool, gives the model the whole text (WebFetch passes the page
// through a second, small model that summarizes and cuts it, and a site may
// refuse it).
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { decodeEntities } from './parse.js';

const TIMEOUT = 15_000;
const MAX_BYTES = 5 * 1024 * 1024;
const MAX_TEXT = 30_000;

// The URL comes from a feed: no addresses of this machine or its network.
function isPrivateAddress(address: string) {
	if (isIP(address) === 6) {
		const a = address.toLowerCase();
		if (a.startsWith('::ffff:')) return isPrivateAddress(a.slice(7));
		return a === '::1' || a === '::' || /^f[cd]/.test(a) || /^fe[89ab]/.test(a);
	}
	const [a, b] = address.split('.').map(Number);
	return (
		a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
		(a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224
	);
}

async function checkUrl(text: string) {
	const url = new URL(text);
	if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error('Not a web page');
	const host = url.hostname.replace(/^\[|\]$/g, '');
	const addresses = isIP(host) ? [host] : (await lookup(host, { all: true })).map((a) => a.address);
	if (addresses.some(isPrivateAddress)) throw new Error('Private address');
	return url;
}

async function readCapped(response: Response) {
	if (!response.body) return '';
	const chunks: Uint8Array[] = [];
	let size = 0;
	for await (const chunk of response.body) {
		size += chunk.byteLength;
		if (size > MAX_BYTES) break;
		chunks.push(chunk);
	}
	return new TextDecoder().decode(Buffer.concat(chunks));
}

// Elements that are never the article.
const NOISE = /<(script|style|noscript|svg|template|nav|header|footer|aside|form|figure|button|select)\b[\s\S]*?<\/\1\s*>/gi;
// Blocks of text: paragraphs, headings, list items, quotes.
const BLOCK = /<(p|h[1-6]|li|blockquote|pre)\b[^>]*>([\s\S]*?)<\/\1\s*>/gi;

const clean = (html: string) =>
	decodeEntities(html.replace(/<[^>]*>/g, ' '))
		.replace(/\s+/g, ' ')
		.trim();

function blocksText(html: string) {
	return [...html.matchAll(BLOCK)]
		.map((match) => clean(match[2]))
		.filter(Boolean)
		.join('\n');
}

/**
 * The readable text of an HTML page: the paragraphs of its <article> (the
 * longest, when there are several, as on pages listing other articles), of
 * <main>, or of the whole page; cut at `max` characters.
 */
export function pageText(html: string, max = MAX_TEXT) {
	const body = html.replace(/<!--[\s\S]*?-->/g, '').replace(NOISE, ' ');
	const regions = (tag: string) =>
		[...body.matchAll(new RegExp(`<${tag}\\b[\\s\\S]*?</${tag}\\s*>`, 'gi'))].map((match) => blocksText(match[0]));
	const longest = (texts: string[]) => texts.reduce((a, b) => (b.length > a.length ? b : a), '');
	// The longest <article> (a page may list others too), else <main>, else the
	// paragraphs of the whole page, else all its text.
	let text = longest(regions('article'));
	if (text.length < 300) text = longest([text, ...regions('main')]);
	if (text.length < 300) text = longest([text, blocksText(body)]);
	if (text.length < 200) text = clean(body.replace(/^[\s\S]*?<body\b[^>]*>/i, ''));
	return text.length > max ? `${text.slice(0, max).replace(/\s+\S*$/, '')}…` : text;
}

/** The text of the page at `url`; throws if it cannot be downloaded or is not HTML. */
export async function fetchPageText(url: string) {
	let current = await checkUrl(url);
	// Redirects are followed by hand, to check each address.
	for (let hops = 0; ; hops++) {
		const response = await fetch(current, {
			redirect: 'manual',
			headers: {
				'user-agent': 'Mozilla/5.0 (compatible; Metafeed/1.0; RSS reader)',
				accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.5'
			},
			signal: AbortSignal.timeout(TIMEOUT)
		});
		const location = response.headers.get('location');
		if (response.status >= 300 && response.status < 400 && location) {
			if (hops >= 5) throw new Error('Too many redirects');
			await response.body?.cancel();
			current = await checkUrl(new URL(location, current).href);
			continue;
		}
		if (!response.ok) throw new Error(`HTTP ${response.status}`);
		const type = response.headers.get('content-type') ?? '';
		if (!/html/i.test(type)) {
			await response.body?.cancel();
			throw new Error(`Not HTML: ${type}`);
		}
		return pageText(await readCapped(response));
	}
}
