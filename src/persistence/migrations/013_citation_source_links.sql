-- Local core v0.9: which recorded source a cited page is (ADR-031).
--
-- A link is a reviewer's statement about identity: "this cited page is that recorded source". It says nothing
-- about whether the page supports the answer; `answer_claim_citations` records that separately.
CREATE TABLE citation_source_links (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  citation_id TEXT NOT NULL REFERENCES citations(id) ON DELETE CASCADE,
  source_id TEXT NOT NULL REFERENCES sources(id) ON DELETE CASCADE,
  basis TEXT NOT NULL CHECK (basis IN ('SAME_DOCUMENT', 'REVIEWER_JUDGEMENT')),
  note TEXT CHECK (note IS NULL OR length(note) BETWEEN 1 AND 2000),
  reviewer TEXT NOT NULL CHECK (length(reviewer) BETWEEN 1 AND 200),
  created_at TEXT NOT NULL,
  withdrawn_at TEXT,
  withdrawn_reason TEXT,
  -- A judgement has to say why; an address match explains itself.
  CHECK (basis <> 'REVIEWER_JUDGEMENT' OR note IS NOT NULL),
  CHECK ((withdrawn_at IS NULL) = (withdrawn_reason IS NULL)),
  CHECK (withdrawn_reason IS NULL OR length(withdrawn_reason) BETWEEN 3 AND 1000)
) STRICT;

-- One page is one source: a second opinion replaces the first, and the first stays readable.
CREATE UNIQUE INDEX citation_source_links_one_active
  ON citation_source_links(citation_id) WHERE withdrawn_at IS NULL;
CREATE INDEX citation_source_links_project_idx ON citation_source_links(project_id, created_at);
CREATE INDEX citation_source_links_source_idx ON citation_source_links(source_id);

CREATE TRIGGER citation_source_links_same_project
BEFORE INSERT ON citation_source_links
WHEN NOT EXISTS (SELECT 1 FROM sources WHERE id = NEW.source_id AND project_id = NEW.project_id)
  OR NOT EXISTS (
    SELECT 1 FROM citations c
    JOIN observations o ON o.id = c.observation_id
    JOIN runs r ON r.id = o.run_id
    WHERE c.id = NEW.citation_id AND r.project_id = NEW.project_id
  )
BEGIN
  SELECT RAISE(ABORT, 'the citation and the source must belong to the same project');
END;

CREATE TRIGGER citation_source_links_no_voided_citation
BEFORE INSERT ON citation_source_links
WHEN EXISTS (SELECT 1 FROM citations WHERE id = NEW.citation_id AND voided_at IS NOT NULL)
BEGIN
  SELECT RAISE(ABORT, 'a voided citation cannot be linked');
END;

CREATE TRIGGER citation_source_links_immutable
BEFORE UPDATE ON citation_source_links
WHEN NEW.id IS NOT OLD.id
  OR NEW.project_id IS NOT OLD.project_id
  OR NEW.citation_id IS NOT OLD.citation_id
  OR NEW.source_id IS NOT OLD.source_id
  OR NEW.basis IS NOT OLD.basis
  OR NEW.note IS NOT OLD.note
  OR NEW.reviewer IS NOT OLD.reviewer
  OR NEW.created_at IS NOT OLD.created_at
  OR OLD.withdrawn_at IS NOT NULL
BEGIN
  SELECT RAISE(ABORT, 'citation links are immutable except one withdrawal');
END;
