-- Local core v0.9: looking at a recorded source again (ADR-034).
--
-- Sources and evidence are immutable: they say what was read, and when. A later look is a separate record, so the
-- original reading is never rewritten by a page that changed afterwards.
CREATE TABLE source_checks (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  source_id TEXT NOT NULL,
  outcome TEXT NOT NULL CHECK (outcome IN (
    'UNCHANGED', 'CHANGED', 'MOVED', 'UNAVAILABLE', 'INCONCLUSIVE'
  )),
  note TEXT CHECK (note IS NULL OR length(note) BETWEEN 3 AND 4000),
  new_uri TEXT CHECK (new_uri IS NULL OR length(new_uri) BETWEEN 8 AND 2048),
  checked_at TEXT NOT NULL,
  reviewer TEXT NOT NULL CHECK (length(reviewer) BETWEEN 1 AND 200),
  created_at TEXT NOT NULL,
  -- Anything but "the same" has to say what was found.
  CHECK (outcome = 'UNCHANGED' OR note IS NOT NULL),
  CHECK ((outcome = 'MOVED') = (new_uri IS NOT NULL)),
  FOREIGN KEY (source_id, project_id) REFERENCES sources(id, project_id) ON DELETE CASCADE
) STRICT;

CREATE INDEX source_checks_source_idx ON source_checks(source_id, checked_at);
CREATE INDEX source_checks_project_idx ON source_checks(project_id);

CREATE TRIGGER source_checks_immutable BEFORE UPDATE ON source_checks
BEGIN
  SELECT RAISE(ABORT, 'source checks cannot be edited; record another check');
END;
