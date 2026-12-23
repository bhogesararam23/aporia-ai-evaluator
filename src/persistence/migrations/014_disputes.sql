-- Local core v0.9: challenges to recorded results (ADR-032).
--
-- `disputes` holds what was challenged and never changes. `dispute_events` holds what happened next, in order;
-- the current status is the latest event's, so it cannot drift from the history that explains it.
CREATE TABLE disputes (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  reference_number INTEGER NOT NULL CHECK (reference_number > 0),
  subject_type TEXT NOT NULL CHECK (subject_type IN (
    'CLAIM', 'ACHIEVEMENT', 'SOURCE', 'RUN', 'FINDING', 'REPORT'
  )),
  subject_id TEXT NOT NULL,
  -- How the record read when it was challenged. The record can change afterwards.
  subject_label TEXT NOT NULL CHECK (length(subject_label) BETWEEN 1 AND 5000),
  subject_revision_id TEXT,
  challenged_statement TEXT NOT NULL CHECK (length(challenged_statement) BETWEEN 3 AND 4000),
  grounds TEXT NOT NULL CHECK (length(grounds) BETWEEN 3 AND 8000),
  supporting_material TEXT CHECK (
    supporting_material IS NULL OR length(supporting_material) BETWEEN 1 AND 8000
  ),
  origin TEXT NOT NULL CHECK (origin IN (
    'OPERATOR', 'SUBJECT_OF_RECORD', 'CONTRIBUTOR', 'SOURCE_OWNER', 'OTHER_PERSON'
  )),
  received_at TEXT NOT NULL,
  recorded_by TEXT NOT NULL CHECK (length(recorded_by) BETWEEN 1 AND 200),
  created_at TEXT NOT NULL,
  UNIQUE(project_id, reference_number),
  UNIQUE(id, project_id)
) STRICT;

CREATE INDEX disputes_subject_idx ON disputes(project_id, subject_type, subject_id);

CREATE TABLE dispute_events (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  dispute_id TEXT NOT NULL,
  sequence INTEGER NOT NULL CHECK (sequence > 0),
  status TEXT NOT NULL CHECK (status IN (
    'OPEN', 'UNDER_REVIEW', 'UPHELD', 'PARTLY_UPHELD', 'NOT_UPHELD', 'WITHDRAWN'
  )),
  rationale TEXT CHECK (rationale IS NULL OR length(rationale) BETWEEN 3 AND 8000),
  evidence_considered TEXT CHECK (
    evidence_considered IS NULL OR length(evidence_considered) BETWEEN 1 AND 8000
  ),
  conflict_statement TEXT CHECK (
    conflict_statement IS NULL OR length(conflict_statement) BETWEEN 3 AND 2000
  ),
  reviewer TEXT NOT NULL CHECK (length(reviewer) BETWEEN 1 AND 200),
  created_at TEXT NOT NULL,
  UNIQUE(dispute_id, sequence),
  FOREIGN KEY (dispute_id, project_id) REFERENCES disputes(id, project_id) ON DELETE CASCADE,
  CHECK (sequence = 1 OR rationale IS NOT NULL),
  CHECK ((sequence = 1) = (status = 'OPEN')),
  -- A decision says who might have had an interest in it, even when the answer is "none".
  CHECK (
    status NOT IN ('UPHELD', 'PARTLY_UPHELD', 'NOT_UPHELD')
    OR (conflict_statement IS NOT NULL AND evidence_considered IS NOT NULL)
  )
) STRICT;

CREATE TRIGGER disputes_immutable BEFORE UPDATE ON disputes
BEGIN
  SELECT RAISE(ABORT, 'a dispute cannot be edited; record an event instead');
END;

CREATE TRIGGER dispute_events_immutable BEFORE UPDATE ON dispute_events
BEGIN
  SELECT RAISE(ABORT, 'dispute events cannot be edited');
END;

CREATE TRIGGER dispute_events_transition BEFORE INSERT ON dispute_events
WHEN NEW.sequence > 1 AND NOT EXISTS (
  SELECT 1 FROM dispute_events p
  WHERE p.dispute_id = NEW.dispute_id AND p.sequence = NEW.sequence - 1 AND (
    (p.status = 'OPEN' AND NEW.status IN ('UNDER_REVIEW', 'WITHDRAWN'))
    OR (p.status = 'UNDER_REVIEW'
      AND NEW.status IN ('UPHELD', 'PARTLY_UPHELD', 'NOT_UPHELD', 'WITHDRAWN'))
    OR (p.status IN ('UPHELD', 'PARTLY_UPHELD', 'NOT_UPHELD', 'WITHDRAWN')
      AND NEW.status = 'UNDER_REVIEW')
  )
)
BEGIN
  SELECT RAISE(ABORT, 'invalid dispute transition');
END;
