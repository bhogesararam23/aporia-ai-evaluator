-- Local core v0.9: a citation whose source nobody could find (ADR-037).
--
-- SQLite cannot widen a CHECK in place, so the table is rebuilt with one more label. Every row is copied unchanged, and
-- the triggers and indexes of 008 and 010 are restored below; only the list of labels differs.
--
-- The triggers go first: dropping the old table clears its own references, which they would refuse.
DROP TRIGGER answer_claim_citations_same_observation;
DROP TRIGGER answer_claim_citations_require_open_run;
DROP TRIGGER answer_claim_citations_supersede_target_pair;
DROP TRIGGER answer_claim_citations_supersede_source_pair;
DROP TRIGGER answer_claim_citations_immutable_fields;
DROP TRIGGER answer_claim_citations_support_matches_relevance;
DROP TRIGGER answer_claim_citations_require_active_citation;

CREATE TABLE answer_claim_citations_next (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  claim_revision_id TEXT NOT NULL,
  citation_id TEXT NOT NULL REFERENCES citations(id) ON DELETE CASCADE,
  support TEXT NOT NULL CHECK (support IN (
    'SUPPORTS', 'PARTIALLY_SUPPORTS', 'SUPPORTS_WITH_CONDITIONS', 'DOES_NOT_SUPPORT',
    'SOURCE_NOT_FOUND', 'UNCLEAR', 'METADATA_MISSING', 'NOT_ASSESSABLE'
  )),
  rationale TEXT NOT NULL CHECK (length(rationale) BETWEEN 1 AND 4000),
  reviewer TEXT NOT NULL CHECK (length(reviewer) BETWEEN 1 AND 80),
  created_at TEXT NOT NULL,
  superseded_by TEXT REFERENCES answer_claim_citations_next(id)
    ON DELETE SET NULL DEFERRABLE INITIALLY DEFERRED,
  superseded_at TEXT,
  -- "Not found" is only worth recording with where the reviewer looked.
  CHECK (support <> 'SOURCE_NOT_FOUND' OR length(rationale) >= 20),
  FOREIGN KEY (claim_revision_id, project_id)
    REFERENCES answer_claim_revisions(id, project_id) ON DELETE CASCADE
) STRICT;

INSERT INTO answer_claim_citations_next
  (id, project_id, claim_revision_id, citation_id, support, rationale, reviewer, created_at, superseded_by, superseded_at)
SELECT
  id, project_id, claim_revision_id, citation_id, support, rationale, reviewer, created_at, superseded_by, superseded_at
FROM answer_claim_citations;

DROP TABLE answer_claim_citations;
ALTER TABLE answer_claim_citations_next RENAME TO answer_claim_citations;

CREATE INDEX answer_claim_citations_citation_idx ON answer_claim_citations(citation_id);
CREATE INDEX answer_claim_citations_project_idx ON answer_claim_citations(project_id);
CREATE UNIQUE INDEX answer_claim_citations_active_pair
  ON answer_claim_citations(claim_revision_id, citation_id)
  WHERE superseded_by IS NULL;

CREATE TRIGGER answer_claim_citations_same_observation
BEFORE INSERT ON answer_claim_citations
WHEN (
  SELECT c.observation_id
  FROM answer_claim_revisions r
  JOIN answer_claims c ON c.id = r.claim_id
  WHERE r.id = NEW.claim_revision_id
) IS NOT (SELECT observation_id FROM citations WHERE id = NEW.citation_id)
BEGIN
  SELECT RAISE(ABORT, 'a citation can only support a statement from the same observation');
END;

CREATE TRIGGER answer_claim_citations_require_open_run
BEFORE INSERT ON answer_claim_citations
WHEN (
  SELECT r.status
  FROM answer_claim_revisions ac
  JOIN answer_claims c ON c.id = ac.claim_id
  JOIN observations o ON o.id = c.observation_id
  JOIN runs r ON r.id = o.run_id
  WHERE ac.id = NEW.claim_revision_id
) <> 'OPEN'
BEGIN
  SELECT RAISE(ABORT, 'citation links require an open run');
END;

CREATE TRIGGER answer_claim_citations_supersede_target_pair
AFTER UPDATE OF superseded_by ON answer_claim_citations
WHEN NEW.superseded_by IS NOT NULL
  AND EXISTS (
    SELECT 1 FROM answer_claim_citations replacement
    WHERE replacement.id = NEW.superseded_by
      AND (
        replacement.claim_revision_id IS NOT NEW.claim_revision_id
        OR replacement.citation_id IS NOT NEW.citation_id
      )
  )
BEGIN
  SELECT RAISE(ABORT, 'a replacement mapping must connect the same statement and citation');
END;

CREATE TRIGGER answer_claim_citations_supersede_source_pair
AFTER INSERT ON answer_claim_citations
WHEN EXISTS (
  SELECT 1 FROM answer_claim_citations prior
  WHERE prior.superseded_by = NEW.id
    AND (
      prior.claim_revision_id IS NOT NEW.claim_revision_id
      OR prior.citation_id IS NOT NEW.citation_id
    )
)
BEGIN
  SELECT RAISE(ABORT, 'a replacement mapping must connect the same statement and citation');
END;

CREATE TRIGGER answer_claim_citations_immutable_fields
BEFORE UPDATE ON answer_claim_citations
WHEN NEW.project_id IS NOT OLD.project_id
  OR NEW.claim_revision_id IS NOT OLD.claim_revision_id
  OR NEW.citation_id IS NOT OLD.citation_id
  OR NEW.support IS NOT OLD.support
  OR NEW.rationale IS NOT OLD.rationale
  OR NEW.reviewer IS NOT OLD.reviewer
  OR NEW.created_at IS NOT OLD.created_at
  OR OLD.superseded_by IS NOT NULL
BEGIN
  SELECT RAISE(ABORT, 'claim citation links are append-only except one supersession');
END;

CREATE TRIGGER answer_claim_citations_support_matches_relevance
BEFORE INSERT ON answer_claim_citations
WHEN NEW.support IN ('SUPPORTS', 'PARTIALLY_SUPPORTS', 'SUPPORTS_WITH_CONDITIONS', 'DOES_NOT_SUPPORT', 'SOURCE_NOT_FOUND', 'UNCLEAR', 'METADATA_MISSING', 'NOT_ASSESSABLE')
  AND NOT (
  CASE (SELECT relevance FROM answer_claim_revisions WHERE id = NEW.claim_revision_id)
    WHEN 'ADDRESSES' THEN NEW.support IN (
      'SUPPORTS', 'PARTIALLY_SUPPORTS', 'SUPPORTS_WITH_CONDITIONS', 'DOES_NOT_SUPPORT',
      'SOURCE_NOT_FOUND', 'UNCLEAR', 'METADATA_MISSING', 'NOT_ASSESSABLE')
    WHEN 'PARTIALLY_ADDRESSES' THEN NEW.support IN (
      'SUPPORTS', 'PARTIALLY_SUPPORTS', 'SUPPORTS_WITH_CONDITIONS', 'DOES_NOT_SUPPORT',
      'SOURCE_NOT_FOUND', 'UNCLEAR', 'METADATA_MISSING', 'NOT_ASSESSABLE')
    WHEN 'QUALIFIES' THEN NEW.support IN (
      'SUPPORTS', 'PARTIALLY_SUPPORTS', 'SUPPORTS_WITH_CONDITIONS', 'DOES_NOT_SUPPORT',
      'SOURCE_NOT_FOUND', 'UNCLEAR', 'METADATA_MISSING', 'NOT_ASSESSABLE')
    WHEN 'CONTRADICTS' THEN NEW.support IN (
      'SUPPORTS', 'PARTIALLY_SUPPORTS', 'SUPPORTS_WITH_CONDITIONS', 'DOES_NOT_SUPPORT',
      'SOURCE_NOT_FOUND', 'UNCLEAR', 'METADATA_MISSING', 'NOT_ASSESSABLE')
    ELSE NEW.support IN ('UNCLEAR', 'METADATA_MISSING', 'NOT_ASSESSABLE')
  END
)
BEGIN
  SELECT RAISE(ABORT, 'claim citation support contradicts the recorded relevance');
END;

CREATE TRIGGER answer_claim_citations_require_active_citation
BEFORE INSERT ON answer_claim_citations
WHEN (SELECT voided_at FROM citations WHERE id = NEW.citation_id) IS NOT NULL
BEGIN
  SELECT RAISE(ABORT, 'a voided citation cannot be mapped to a statement');
END;
