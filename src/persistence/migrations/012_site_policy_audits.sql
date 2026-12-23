-- Local core v0.9: crawler-policy checks over supplied robots.txt and sitemap text (ADR-030).
--
-- The supplied text is kept so a result can be reproduced, and the row is immutable for the same reason a website
-- audit is: a corrected file is a new check at a new time, not an edit of what the old one said.
CREATE TABLE site_policy_audits (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  label TEXT NOT NULL CHECK (length(label) BETWEEN 1 AND 200),
  site_url TEXT NOT NULL CHECK (length(site_url) BETWEEN 1 AND 2048),
  robots_text TEXT CHECK (robots_text IS NULL OR length(robots_text) <= 5000000),
  sitemap_text TEXT CHECK (sitemap_text IS NULL OR length(sitemap_text) <= 5000000),
  audited_at TEXT NOT NULL,
  methodology_version TEXT NOT NULL,
  analysis_json TEXT NOT NULL CHECK (json_valid(analysis_json)),
  created_at TEXT NOT NULL,
  -- A check of nothing would read as a clean result.
  CHECK (robots_text IS NOT NULL OR sitemap_text IS NOT NULL)
) STRICT;

CREATE INDEX site_policy_audits_project_idx
  ON site_policy_audits(project_id, audited_at DESC);

CREATE TRIGGER site_policy_audits_no_update
BEFORE UPDATE ON site_policy_audits
BEGIN
  SELECT RAISE(ABORT, 'site policy audits are immutable');
END;
