import { getDb, NOW } from './db.js';
import type { Usage } from './llm-cli.js';

export type UsageKind = 'summary' | 'recap';
type UsageTotal = {
	kind: UsageKind;
	responses: number;
	input: number;
	cached: number;
	output: number;
	costUsd: number | null;
};

/** Counts a provider response even if the generated content will need to be retried. */
export function recordLlmUsage(kind: UsageKind, usage: Usage) {
	getDb()
		.prepare(`INSERT INTO llm_usage (kind, occurred_at, input, cached, output, cost_usd)
			VALUES (?, ${NOW}, ?, ?, ?, ?)`)
		.run(kind, usage.input, usage.cached, usage.output, usage.costUsd ?? null);
}

export function getStats(since?: string) {
	const db = getDb();
	const articles = db.prepare(`SELECT
		count(*) AS total,
		count(*) FILTER (WHERE status = 'done') AS archived,
		count(*) FILTER (WHERE status = 'inbox') AS inbox,
		count(*) FILTER (WHERE status = 'inbox' AND read_at IS NULL) AS unread,
		count(read_at) AS read,
		count(*) FILTER (WHERE summary_status = 'done') AS summarized
		FROM articles`).get() as {
		total: number;
		archived: number;
		inbox: number;
		unread: number;
		read: number;
		summarized: number;
	};
	const archive = db.prepare('SELECT articles AS total, started_at AS startedAt FROM archive_stats WHERE id = 1')
		.get() as { total: number; startedAt: string };
	const sources = db.prepare(`SELECT
		s.id, coalesce(s.title, s.url) AS name, s.enabled,
		count(a.id) AS articles,
		count(*) FILTER (WHERE a.status = 'inbox' AND a.read_at IS NULL) AS unread,
		count(*) FILTER (WHERE a.status = 'done') AS archived
		FROM sources s LEFT JOIN articles a ON a.source_id = s.id
		GROUP BY s.id
		ORDER BY articles DESC, name COLLATE NOCASE, s.id`).all() as {
		id: number;
		name: string;
		enabled: 0 | 1;
		articles: number;
		unread: number;
		archived: number;
	}[];
	const usage = db.prepare(`SELECT
		kind, count(*) AS responses, sum(input) AS input, sum(cached) AS cached,
		sum(output) AS output, sum(cost_usd) AS costUsd
		FROM llm_usage
		${since ? 'WHERE occurred_at >= ?' : ''}
		GROUP BY kind`).all(...(since ? [since] : [])) as UsageTotal[];

	return { articles, archive, sources, usage };
}
