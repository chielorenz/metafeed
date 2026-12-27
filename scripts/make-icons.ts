// Generates the app icons without dependencies: node scripts/make-icons.ts
// Design: the header logo (the RSS sign: a dot and two arcs) in white on an
// accent (purple) square. The drawing stays in the central 60%, so the same
// image works as a maskable icon (Android cuts it to a circle or a squircle).
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const ACCENT = '#603db5'; // --accent (light theme)
const BG = [0x60, 0x3d, 0xb5];
const FG = [0xff, 0xff, 0xff];

// The logo in the 24×24 grid of Icon.svelte ("rss"): arcs centered on the
// bottom-left corner (4, 20), from straight up to straight right.
const CORNER = { x: 4, y: 20 };
const ARCS = [9, 16];
const DOT = { x: 5, y: 19, r: 1.9 };
// Thicker than the 1.6 of the header: icons are seen small.
const STROKE = 2.6;

// Grid units to icon units (0..1): the logo's box (about 3..21) centered,
// 52% of the icon wide.
const SCALE = 0.52 / 18;
const toIcon = (p: number) => 0.5 + (p - 12) * SCALE;

function inLogo(u: number, v: number) {
	// Back to grid units.
	const x = 12 + (u - 0.5) / SCALE;
	const y = 12 + (v - 0.5) / SCALE;
	if ((x - DOT.x) ** 2 + (y - DOT.y) ** 2 <= DOT.r ** 2) return true;
	const dx = x - CORNER.x;
	const dy = CORNER.y - y;
	const distance = Math.hypot(dx, dy);
	for (const r of ARCS) {
		const half = STROKE / 2;
		// The quarter ring, and the round caps at both ends.
		if (dx >= 0 && dy >= 0 && Math.abs(distance - r) <= half) return true;
		if (Math.hypot(dx, dy - r) <= half || Math.hypot(dx - r, dy) <= half) return true;
	}
	return false;
}

function crc32(buf: Buffer) {
	let c = ~0;
	for (const byte of buf) {
		c ^= byte;
		for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
	}
	return ~c >>> 0;
}

function chunk(type: string, data: Buffer) {
	const length = Buffer.alloc(4);
	length.writeUInt32BE(data.length);
	const body = Buffer.concat([Buffer.from(type), data]);
	const crc = Buffer.alloc(4);
	crc.writeUInt32BE(crc32(body));
	return Buffer.concat([length, body, crc]);
}

// Full-bleed square (the launcher applies its own mask), 4×4 samples per
// pixel for smooth curves.
function png(size: number) {
	const samples = 4;
	const rows: Buffer[] = [];
	for (let y = 0; y < size; y++) {
		const row = Buffer.alloc(1 + size * 3);
		for (let x = 0; x < size; x++) {
			let hits = 0;
			for (let sy = 0; sy < samples; sy++) {
				for (let sx = 0; sx < samples; sx++) {
					if (inLogo((x + (sx + 0.5) / samples) / size, (y + (sy + 0.5) / samples) / size)) hits++;
				}
			}
			const a = hits / samples ** 2;
			row.set(
				BG.map((bg, i) => Math.round(bg + (FG[i] - bg) * a)),
				1 + x * 3
			);
		}
		rows.push(row);
	}

	const header = Buffer.alloc(13);
	header.writeUInt32BE(size, 0);
	header.writeUInt32BE(size, 4);
	header[8] = 8; // bit depth
	header[9] = 2; // RGB
	return Buffer.concat([
		Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
		chunk('IHDR', header),
		chunk('IDAT', deflateSync(Buffer.concat(rows))),
		chunk('IEND', Buffer.alloc(0))
	]);
}

for (const size of [180, 192, 512]) {
	writeFileSync(new URL(`../static/icons/icon-${size}.png`, import.meta.url), png(size));
}

// The favicon: the same drawing as vector, on a rounded square.
const n = (p: number) => Math.round(toIcon(p) * 1000) / 10;
const radius = (r: number) => Math.round(r * SCALE * 1000) / 10;
const arc = (r: number) =>
	`M${n(CORNER.x)} ${n(CORNER.y - r)}A${radius(r)} ${radius(r)} 0 0 1 ${n(CORNER.x + r)} ${n(CORNER.y)}`;
writeFileSync(
	new URL('../static/icons/icon.svg', import.meta.url),
	`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
<rect width="100" height="100" rx="22" fill="${ACCENT}"/>
<g fill="none" stroke="#fff" stroke-width="${radius(STROKE)}" stroke-linecap="round">
<path d="${ARCS.map(arc).join('')}"/>
</g>
<circle cx="${n(DOT.x)}" cy="${n(DOT.y)}" r="${radius(DOT.r)}" fill="#fff"/>
</svg>
`
);
console.log('icons written');
