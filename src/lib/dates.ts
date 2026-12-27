// Dates for the UI and the server (server time zone: TZ=Europe/Rome in production).

// YYYY-MM-DD of a local date.
export function localDate(date = new Date()) {
	const pad = (n: number) => String(n).padStart(2, '0');
	return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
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

// "alle 14:30" today, "ieri alle 14:30", else "26 dic alle 14:30" (local time).
export function atTime(iso: string, now = new Date()) {
	const date = new Date(iso);
	const time = date.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
	const yesterday = new Date(now);
	yesterday.setDate(now.getDate() - 1);
	const day =
		localDate(date) === localDate(now)
			? ''
			: localDate(date) === localDate(yesterday)
				? 'ieri '
				: `${date.toLocaleDateString('it-IT', { day: 'numeric', month: 'short' })} `;
	return `${day}alle ${time}`;
}
