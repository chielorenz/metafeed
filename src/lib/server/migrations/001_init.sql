-- Feeds the articles come from.
CREATE TABLE sources (
	id INTEGER PRIMARY KEY,
	type TEXT NOT NULL DEFAULT 'rss',
	url TEXT NOT NULL UNIQUE,
	title TEXT,
	enabled INTEGER NOT NULL DEFAULT 1,
	-- HTTP caching: the next fetch sends them back and may get a 304.
	etag TEXT,
	last_modified TEXT,
	last_fetched_at TEXT,
	-- Last fetch error, NULL when the last fetch worked.
	error TEXT,
	created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE articles (
	id INTEGER PRIMARY KEY,
	source_id INTEGER NOT NULL REFERENCES sources (id) ON DELETE CASCADE,
	guid TEXT NOT NULL,
	-- Original page and image: http(s) only.
	url TEXT,
	title TEXT NOT NULL,
	author TEXT,
	published_at TEXT,
	-- HTML of the feed item (content or description).
	content TEXT,
	image_url TEXT,
	status TEXT NOT NULL DEFAULT 'unread' CHECK (status IN ('unread', 'read')),
	created_at TEXT NOT NULL DEFAULT (datetime('now')),
	-- Set when the LLM has tagged the article (even if it gave no tag).
	tagged_at TEXT,
	-- JSON written by summarize.ts.
	summary TEXT,
	summary_status TEXT CHECK (summary_status IN ('pending', 'done', 'failed')),
	summary_error TEXT,
	UNIQUE (source_id, guid)
);

CREATE INDEX articles_status_published ON articles (status, published_at DESC);
CREATE INDEX articles_untagged ON articles (id) WHERE tagged_at IS NULL;

-- Tags are lowercase and created by the LLM.
CREATE TABLE tags (
	id INTEGER PRIMARY KEY,
	name TEXT NOT NULL UNIQUE
);

CREATE TABLE article_tags (
	article_id INTEGER NOT NULL REFERENCES articles (id) ON DELETE CASCADE,
	tag_id INTEGER NOT NULL REFERENCES tags (id) ON DELETE CASCADE,
	origin TEXT NOT NULL DEFAULT 'llm' CHECK (origin IN ('llm', 'user')),
	PRIMARY KEY (article_id, tag_id)
);

CREATE INDEX article_tags_tag ON article_tags (tag_id);

-- Questions about an article and the answers.
CREATE TABLE chat_messages (
	id INTEGER PRIMARY KEY,
	article_id INTEGER NOT NULL REFERENCES articles (id) ON DELETE CASCADE,
	role TEXT NOT NULL CHECK (role IN ('user', 'assistant', 'error')),
	content TEXT NOT NULL,
	created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX chat_messages_article ON chat_messages (article_id, id);

-- Daily recap, one per local day.
CREATE TABLE recaps (
	date TEXT PRIMARY KEY, -- YYYY-MM-DD, local time
	status TEXT NOT NULL CHECK (status IN ('pending', 'done', 'failed')),
	text TEXT,
	-- JSON: [{"id": 1, "reason": "..."}]
	picks TEXT,
	error TEXT,
	updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
	-- The text written to be read aloud (English words spelled the Italian way).
	speech TEXT
);

-- Background jobs (see queue.ts).
CREATE TABLE jobs (
	id INTEGER PRIMARY KEY,
	type TEXT NOT NULL,
	payload TEXT NOT NULL DEFAULT '{}',
	status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'running', 'done', 'failed')),
	attempts INTEGER NOT NULL DEFAULT 0,
	run_after TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
	locked_until TEXT,
	error TEXT,
	created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
	finished_at TEXT
);

CREATE INDEX jobs_pending ON jobs (status, run_after);

-- OAuth for the MCP endpoint (one user: no user column). Clients register
-- themselves (dynamic registration); authorized_at is set when the user
-- consents. Codes and tokens are stored as SHA-256 hashes.
CREATE TABLE oauth_clients (
	id TEXT PRIMARY KEY,
	name TEXT NOT NULL,
	redirect_uris TEXT NOT NULL,
	created_at TEXT NOT NULL,
	authorized_at TEXT,
	last_used_at TEXT
);

CREATE TABLE oauth_codes (
	hash TEXT PRIMARY KEY,
	client_id TEXT NOT NULL REFERENCES oauth_clients (id) ON DELETE CASCADE,
	redirect_uri TEXT NOT NULL,
	challenge TEXT NOT NULL,
	expires_at INTEGER NOT NULL
);

CREATE TABLE oauth_tokens (
	hash TEXT PRIMARY KEY,
	kind TEXT NOT NULL CHECK (kind IN ('access', 'refresh')),
	client_id TEXT NOT NULL REFERENCES oauth_clients (id) ON DELETE CASCADE,
	expires_at INTEGER NOT NULL
);

CREATE INDEX oauth_tokens_client ON oauth_tokens (client_id);
