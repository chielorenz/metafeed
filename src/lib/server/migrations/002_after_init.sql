-- Everything after the first release, in one step.
--
-- Articles: reading and archiving are two things. read_at is set when the
-- article is opened (link, summary page, summary listened to), and it stays in
-- the list, dimmed; status 'done' takes it out of the list (archived), at
-- archived_at. The old "read" articles were archived by hand: they become
-- done, read and archived when they were added. comments_url is the discussion
-- page (RSS <comments>, e.g. Hacker News). Tags are gone (the list has a text
-- search instead). The CHECK on status changes, so the table is rebuilt
-- (foreign keys are off while migrating).
DROP TABLE article_tags;
DROP TABLE tags;

CREATE TABLE articles_new (
	id INTEGER PRIMARY KEY,
	source_id INTEGER NOT NULL REFERENCES sources (id) ON DELETE CASCADE,
	guid TEXT NOT NULL,
	-- Original page and image: http(s) only.
	url TEXT,
	-- Discussion page (RSS <comments>), when it is not the article itself.
	comments_url TEXT,
	title TEXT NOT NULL,
	author TEXT,
	published_at TEXT,
	-- HTML of the feed item (content or description).
	content TEXT,
	image_url TEXT,
	status TEXT NOT NULL DEFAULT 'inbox' CHECK (status IN ('inbox', 'done')),
	read_at TEXT,
	-- When it was archived (status 'done'): the archive's order.
	archived_at TEXT,
	created_at TEXT NOT NULL DEFAULT (datetime('now')),
	-- JSON written by summarize.ts.
	summary TEXT,
	summary_status TEXT CHECK (summary_status IN ('pending', 'done', 'failed')),
	summary_error TEXT,
	UNIQUE (source_id, guid)
);

INSERT INTO articles_new (id, source_id, guid, url, title, author, published_at, content, image_url,
	status, read_at, archived_at, created_at, summary, summary_status, summary_error)
SELECT id, source_id, guid, url, title, author, published_at, content, image_url,
	CASE status WHEN 'read' THEN 'done' ELSE 'inbox' END,
	CASE status WHEN 'read' THEN strftime('%Y-%m-%dT%H:%M:%fZ', created_at) END,
	CASE status WHEN 'read' THEN strftime('%Y-%m-%dT%H:%M:%fZ', created_at) END,
	created_at, summary, summary_status, summary_error
FROM articles;

DROP TABLE articles;
ALTER TABLE articles_new RENAME TO articles;

CREATE INDEX articles_status_published ON articles (status, published_at DESC);
CREATE INDEX articles_archived ON articles (archived_at DESC) WHERE status = 'done';

-- Recap: one, always the current one, a summary of what is still to read,
-- refreshed at set times. The daily recaps (one per date) are dropped.
DROP TABLE recaps;
DELETE FROM jobs WHERE type IN ('tag', 'recap');

CREATE TABLE recap (
	id INTEGER PRIMARY KEY CHECK (id = 1),
	status TEXT NOT NULL CHECK (status IN ('pending', 'done', 'failed')),
	text TEXT,
	-- JSON: [{"id": 1, "reason": "..."}]
	picks TEXT,
	-- The text written to be read aloud (English words spelled the Italian way).
	speech TEXT,
	-- JSON: ids of all the articles it covers.
	articles TEXT,
	error TEXT,
	-- The last scheduled time it was considered for ("2026-12-27 12:00").
	slot TEXT,
	-- When the text was written.
	generated_at TEXT,
	updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
