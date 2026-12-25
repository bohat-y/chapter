-- What people send with Settings → Ideas and problems, from the live site and from staging.
-- Never a name, a group or a note: only what they wrote for us.

CREATE TABLE sites (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL UNIQUE
) STRICT;
INSERT INTO sites (id, name) VALUES (1, 'live'), (2, 'staging');

-- Which Chapter they were using.
CREATE TABLE builds (
  id INTEGER PRIMARY KEY,
  version TEXT NOT NULL CHECK (length(version) BETWEEN 1 AND 20),
  revision TEXT NOT NULL CHECK (length(revision) <= 12), -- the commit; empty in a local copy
  UNIQUE (version, revision)
) STRICT;

CREATE TABLE ideas (
  id INTEGER PRIMARY KEY,
  site_id INTEGER NOT NULL REFERENCES sites (id),
  build_id INTEGER NOT NULL REFERENCES builds (id),
  kind TEXT NOT NULL CHECK (kind IN ('idea', 'problem')),
  device TEXT NOT NULL CHECK (device IN ('phone', 'computer')),
  body TEXT NOT NULL CHECK (length(body) BETWEEN 1 AND 2000),
  sent_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
) STRICT;
CREATE INDEX ideas_by_day ON ideas (site_id, sent_at);

-- Only some leave one. Apart, so that it can be deleted once answered and the idea stays.
CREATE TABLE addresses (
  idea_id INTEGER PRIMARY KEY REFERENCES ideas (id) ON DELETE CASCADE,
  email TEXT NOT NULL CHECK (length(email) BETWEEN 3 AND 120)
) STRICT;

-- The hard limit: 100 a day from one site and 2,000 in all, so never more than about 16 MB.
-- The day comes first: it is the cheaper one to count when somebody keeps trying.
CREATE TRIGGER ideas_limit BEFORE INSERT ON ideas
BEGIN
  SELECT CASE
    WHEN (SELECT COUNT(*) FROM ideas WHERE site_id = NEW.site_id AND sent_at >= strftime('%Y-%m-%d', 'now')) >= 100 THEN RAISE(ABORT, 'enough ideas for today')
    WHEN (SELECT COUNT(*) FROM ideas) >= 2000 THEN RAISE(ABORT, 'no room for more ideas')
  END;
END;
