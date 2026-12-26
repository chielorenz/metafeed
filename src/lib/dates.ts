// Dates for the UI and the server (server time zone: TZ=Europe/Rome in production).

// YYYY-MM-DD of a local date.
export function localDate(date = new Date()) {
	const pad = (n: number) => String(n).padStart(2, '0');
	return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

// Start and end (exclusive) of a local day, as Date objects.
export function dayRange(day: string) {
	const [y, m, d] = day.split('-').map(Number);
	return { start: new Date(y, m - 1, d), end: new Date(y, m - 1, d + 1) };
}

export function isDay(value: string) {
	return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));
}

export function formatDay(day: string) {
	const { start } = dayRange(day);
	return start.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' });
}

const relative = new Intl.RelativeTimeFormat('it', { numeric: 'auto' });

// "5 minuti fa", "ieri", or "12 giu" for older dates.
export function timeAgo(iso: string, now = Date.now()) {
	const seconds = (Date.parse(iso) - now) / 1000;
	const abs = Math.abs(seconds);
	if (abs < 60) return 'ora';
	if (abs < 3600) return relative.format(Math.round(seconds / 60), 'minute');
	if (abs < 86400) return relative.format(Math.round(seconds / 3600), 'hour');
	if (abs < 7 * 86400) return relative.format(Math.round(seconds / 86400), 'day');
	return new Date(iso).toLocaleDateString('it-IT', { day: 'numeric', month: 'short' });
}
