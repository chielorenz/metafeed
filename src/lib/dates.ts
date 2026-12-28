// Dates for the UI and the server (server time zone: the TZ environment variable),
// in the installation's language.
import { m } from './i18n/index.js';

// YYYY-MM-DD of a local date.
export function localDate(date = new Date()) {
	const pad = (n: number) => String(n).padStart(2, '0');
	return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

const LOCALE = m.locale;
const relative = new Intl.RelativeTimeFormat(LOCALE, { numeric: 'auto' });

// "5 minutes ago", "yesterday", or "12 Jun" for older dates.
export function timeAgo(iso: string, now = Date.now()) {
	const seconds = (Date.parse(iso) - now) / 1000;
	const abs = Math.abs(seconds);
	if (abs < 60) return m.dates.now;
	if (abs < 3600) return relative.format(Math.round(seconds / 60), 'minute');
	if (abs < 86400) return relative.format(Math.round(seconds / 3600), 'hour');
	if (abs < 7 * 86400) return relative.format(Math.round(seconds / 86400), 'day');
	return new Date(iso).toLocaleDateString(LOCALE, { day: 'numeric', month: 'short' });
}

// "at 14:30" today, "yesterday at 14:30", else "26 Dec at 14:30" (local time).
export function atTime(iso: string, now = new Date()) {
	const date = new Date(iso);
	const time = date.toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' });
	const yesterday = new Date(now);
	yesterday.setDate(now.getDate() - 1);
	if (localDate(date) === localDate(now)) return m.dates.at(time);
	const day =
		localDate(date) === localDate(yesterday)
			? m.dates.yesterday
			: date.toLocaleDateString(LOCALE, { day: 'numeric', month: 'short' });
	return m.dates.dayAt(day, time);
}
