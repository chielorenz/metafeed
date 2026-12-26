// Generates the app icons (PNG) without dependencies: node scripts/make-icons.ts
// Design: accent (purple) square, three white "feed" bars and a dot. The drawing stays in
// the central 60%, so the same image works as a maskable icon.
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const BG = [0x60, 0x3d, 0xb5]; // --accent #603db5
const FG = [0xff, 0xff, 0xff];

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

function png(size: number) {
	// Shapes in units of the icon size (0..1).
	const bars = [
		{ x: 0.2, y: 0.28, w: 0.6, h: 0.09 },
		{ x: 0.2, y: 0.455, w: 0.45, h: 0.09 },
		{ x: 0.2, y: 0.63, w: 0.3, h: 0.09 }
	];
	const dot = { x: 0.72, y: 0.675, r: 0.075 };

	const rows: Buffer[] = [];
	for (let y = 0; y < size; y++) {
		const row = Buffer.alloc(1 + size * 3);
		for (let x = 0; x < size; x++) {
			const u = (x + 0.5) / size;
			const v = (y + 0.5) / size;
			const inBar = bars.some((b) => u >= b.x && u <= b.x + b.w && v >= b.y && v <= b.y + b.h);
			const inDot = (u - dot.x) ** 2 + (v - dot.y) ** 2 <= dot.r ** 2;
			const color = inBar || inDot ? FG : BG;
			row.set(color, 1 + x * 3);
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

writeFileSync(
	new URL('../static/icons/icon.svg', import.meta.url),
	`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
<rect width="100" height="100" rx="22" fill="#2563eb"/>
<g fill="#fff"><rect x="20" y="28" width="60" height="9"/><rect x="20" y="45.5" width="45" height="9"/><rect x="20" y="63" width="30" height="9"/><circle cx="72" cy="67.5" r="7.5"/></g>
</svg>
`
);
console.log('icons written');
