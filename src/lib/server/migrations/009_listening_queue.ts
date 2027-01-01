import type { DatabaseSync } from 'node:sqlite';

/** Upgrades both the last release and databases that ran part of the queue migrations. */
export default function migrateListeningQueue(db: DatabaseSync, previousVersion: number) {
	if (previousVersion < 5) db.exec('ALTER TABLE articles ADD COLUMN queue_position REAL');

	if (previousVersion < 6) {
		db.exec(`
			ALTER TABLE articles ADD COLUMN queue_on_summary INTEGER NOT NULL DEFAULT 0
				CHECK (queue_on_summary IN (0, 1));
			CREATE INDEX articles_queue_position ON articles (queue_position) WHERE queue_position IS NOT NULL;
		`);

		if (previousVersion < 5) {
			// Start with the publication order of summaries in the old feed.
			db.exec(`
				WITH summaries AS (
					SELECT id, row_number() OVER (ORDER BY published_at, id) AS position
					FROM articles WHERE status = 'inbox' AND summary_status IS NOT NULL
				)
				UPDATE articles
				SET queue_position = CASE WHEN summary_status = 'done' THEN summaries.position END,
					queue_on_summary = CASE WHEN summary_status = 'pending' THEN 1 ELSE 0 END
				FROM summaries WHERE articles.id = summaries.id;
			`);
		} else {
			// Version 5 stored queue membership as an article status.
			db.exec(`
				UPDATE articles SET
					status = 'inbox',
					queue_position = CASE WHEN summary_status = 'done' THEN queue_position END,
					queue_on_summary = CASE WHEN summary_status = 'pending' THEN 1 ELSE 0 END
				WHERE status = 'queue';
			`);
		}

		// The single recap can contain both its previous text and a refresh in flight.
		const queuePosition = previousVersion === 5 ? 'CASE WHEN text IS NOT NULL THEN queue_position END' : 'NULL';
		const listenedAt = previousVersion === 5 ? 'listened_at' : 'NULL';
		db.exec(`
			CREATE TABLE recap_new (
				id INTEGER PRIMARY KEY,
				status TEXT NOT NULL CHECK (status IN ('pending', 'done', 'failed')),
				text TEXT,
				picks TEXT,
				speech TEXT,
				articles TEXT,
				error TEXT,
				slot TEXT UNIQUE,
				generated_at TEXT,
				updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
				queue_position REAL,
				listened_at TEXT,
				seen_at TEXT,
				queue_archived_at TEXT
			);

			INSERT INTO recap_new (id, status, text, picks, speech, articles, error, slot, generated_at, updated_at, queue_position, listened_at)
			SELECT id, CASE WHEN text IS NOT NULL THEN 'done' ELSE status END, text, picks, speech, articles, error, slot,
				generated_at, updated_at, ${queuePosition}, ${listenedAt}
			FROM recap;
			INSERT INTO recap_new (status) SELECT 'pending' FROM recap WHERE status = 'pending' AND text IS NOT NULL;
			DROP TABLE recap;
			ALTER TABLE recap_new RENAME TO recap;
		`);
	} else {
		if (previousVersion === 6) db.exec('ALTER TABLE recap RENAME COLUMN archived_at TO seen_at');
		db.exec('ALTER TABLE recap ADD COLUMN queue_archived_at TEXT');
	}

	if (previousVersion < 8) {
		// Keep the existing listening order and append summaries that were never queued.
		db.exec(`
			WITH missing AS (
				SELECT id, row_number() OVER (ORDER BY id) AS offset
				FROM articles
				WHERE status = 'inbox' AND summary_status = 'done' AND summary IS NOT NULL AND queue_position IS NULL
			), tail AS (
				SELECT max(
					coalesce((SELECT max(queue_position) FROM articles WHERE status = 'inbox'), 0),
					coalesce((SELECT max(queue_position) FROM recap), 0)
				) AS position
			)
			UPDATE articles
			SET queue_position = tail.position + missing.offset
			FROM missing, tail
			WHERE articles.id = missing.id;
		`);
	}
}
