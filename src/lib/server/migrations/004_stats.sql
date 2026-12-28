CREATE TABLE llm_usage (
	id INTEGER PRIMARY KEY,
	kind TEXT NOT NULL CHECK (kind IN ('summary', 'recap')),
	-- Legacy summaries have usage but do not have a generation date.
	occurred_at TEXT,
	input INTEGER NOT NULL,
	cached INTEGER NOT NULL,
	output INTEGER NOT NULL,
	cost_usd REAL
);

CREATE INDEX llm_usage_occurred_at ON llm_usage (occurred_at);

WITH legacy AS (
	SELECT CASE WHEN json_valid(summary) THEN
		CASE WHEN json_type(summary, '$.usage') = 'object' THEN json_extract(summary, '$.usage') END
	END AS usage
	FROM articles
	WHERE summary IS NOT NULL
)
INSERT INTO llm_usage (kind, occurred_at, input, cached, output, cost_usd)
SELECT 'summary', NULL,
	json_extract(usage, '$.input'),
	coalesce(json_extract(usage, '$.cached'), 0),
	json_extract(usage, '$.output'),
	CASE WHEN json_type(usage, '$.costUsd') IN ('integer', 'real') THEN json_extract(usage, '$.costUsd') END
FROM legacy
WHERE json_type(usage, '$.input') = 'integer'
	AND json_type(usage, '$.output') = 'integer';

ALTER TABLE articles ADD COLUMN ever_archived INTEGER NOT NULL DEFAULT 0 CHECK (ever_archived IN (0, 1));
UPDATE articles SET ever_archived = 1 WHERE status = 'done';

CREATE TABLE archive_stats (
	id INTEGER PRIMARY KEY CHECK (id = 1),
	articles INTEGER NOT NULL,
	started_at TEXT NOT NULL
);

INSERT INTO archive_stats (id, articles, started_at)
SELECT 1, count(*), strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
FROM articles WHERE ever_archived = 1;

-- Count each stored article once, even if it is restored and archived again.
CREATE TRIGGER count_first_archive AFTER UPDATE OF status ON articles
WHEN NEW.status = 'done' AND OLD.ever_archived = 0
BEGIN
	UPDATE articles SET ever_archived = 1 WHERE id = NEW.id;
	UPDATE archive_stats SET articles = articles + 1 WHERE id = 1;
END;

CREATE TRIGGER count_inserted_archive AFTER INSERT ON articles
WHEN NEW.status = 'done'
BEGIN
	UPDATE articles SET ever_archived = 1 WHERE id = NEW.id;
	UPDATE archive_stats SET articles = articles + 1 WHERE id = 1;
END;
