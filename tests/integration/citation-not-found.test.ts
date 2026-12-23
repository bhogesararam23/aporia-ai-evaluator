import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import type { DatabaseSync } from 'node:sqlite';
import { closeDatabase, openDatabase } from '../../src/persistence/db.ts';
import { loadMigrations, runMigrations } from '../../src/persistence/migrate.ts';
import {
  linkAnswerClaimCitation,
  supersedeAnswerClaimCitation,
} from '../../src/persistence/repositories/answerClaims.ts';
import {
  linkCitationsToSource,
  withdrawCitationSourceLink,
} from '../../src/persistence/repositories/citationSources.ts';
import { seedSource } from '../helpers/evaluation-fixture.ts';
import {
  approveQuerySet,
  createTestDatabase,
  insertAnswerClaim,
  insertCitation,
  insertObservation,
  insertProject,
  insertQuery,
  insertQuerySet,
  insertRun,
  TEST_ACTOR,
  TEST_TIME,
} from '../helpers/db.ts';

const MIGRATIONS = join(import.meta.dirname, '../../src/persistence/migrations');
const CONTEXT = { actor: TEST_ACTOR, at: TEST_TIME };
const LOOKED = 'Searched the journal’s own archive and two library catalogues.';

function seed(db: DatabaseSync): void {
  insertProject(db);
  insertQuerySet(db);
  insertQuery(db);
  approveQuerySet(db);
  insertRun(db);
  insertObservation(db);
  insertCitation(db);
  insertAnswerClaim(db);
}

function mappings(db: DatabaseSync): Record<string, unknown>[] {
  return db.prepare('SELECT * FROM answer_claim_citations ORDER BY id').all();
}

/** Name, table and SQL of every index and trigger on the rebuilt table. */
function guards(db: DatabaseSync): { name: string; sql: string }[] {
  return db
    .prepare(
      `SELECT name, sql FROM sqlite_master
       WHERE tbl_name = 'answer_claim_citations' AND type <> 'table' AND sql IS NOT NULL ORDER BY name`,
    )
    .all() as { name: string; sql: string }[];
}

test('widening the labels keeps every stored mapping, its history and every guard', () => {
  const migrations = loadMigrations(MIGRATIONS);
  const db = openDatabase(':memory:');
  try {
    runMigrations(
      db,
      migrations.filter((entry) => entry.version < 16),
    );
    seed(db);
    const insert = db.prepare(
      `INSERT INTO answer_claim_citations
        (id, project_id, claim_revision_id, citation_id, support, rationale, reviewer, created_at)
       VALUES (?, 'prj_1', 'acr_1', 'cit_1', ?, 'Read it.', 'reviewer', ?)`,
    );
    insert.run('acc_1', 'SUPPORTS', TEST_TIME);
    db.exec('BEGIN');
    db.prepare(
      "UPDATE answer_claim_citations SET superseded_by = 'acc_2', superseded_at = ? WHERE id = 'acc_1'",
    ).run(TEST_TIME);
    insert.run('acc_2', 'DOES_NOT_SUPPORT', TEST_TIME);
    db.exec('COMMIT');
    const before = { rows: mappings(db), guards: guards(db) };

    assert.deepEqual(runMigrations(db, migrations), [16]);

    assert.deepEqual(mappings(db), before.rows);
    assert.equal(mappings(db)[0]?.['superseded_by'], 'acc_2');
    // Comments aside, only the guard that lists the labels may differ, and only by the new label.
    const plain = (rows: { name: string; sql: string }[]): string[][] =>
      rows.map((row) => [
        row.name,
        row.sql.replaceAll("'SOURCE_NOT_FOUND', ", '').replace(/\s+/g, ' '),
      ]);
    assert.deepEqual(plain(guards(db)), plain(before.guards));
    assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
    assert.throws(
      () => db.prepare("UPDATE answer_claim_citations SET support = 'SUPPORTS'").run(),
      /append-only/,
    );
    db.prepare("DELETE FROM citations WHERE id = 'cit_1'").run();
    assert.equal(mappings(db).length, 0);
  } finally {
    closeDatabase(db);
  }
});

test('a source that was not found needs where the reviewer looked', () => {
  const db = createTestDatabase();
  try {
    seed(db);
    const input = { citationId: 'cit_1', support: 'SOURCE_NOT_FOUND', reviewer: 'r' } as const;
    assert.throws(
      () =>
        linkAnswerClaimCitation(db, 'prj_1', 'acs_1', { ...input, rationale: 'None.' }, CONTEXT),
      /where you looked/,
    );
    const claim = linkAnswerClaimCitation(
      db,
      'prj_1',
      'acs_1',
      { ...input, rationale: LOOKED },
      CONTEXT,
    );
    assert.equal(claim.citationLinks[0]?.support, 'SOURCE_NOT_FOUND');
  } finally {
    closeDatabase(db);
  }
});

test('a cited page that is one of the recorded sources cannot be called not found', () => {
  const db = createTestDatabase();
  try {
    seed(db);
    const [link] = linkCitationsToSource(
      db,
      'prj_1',
      {
        citationIds: ['cit_1'],
        sourceId: seedSource(db, 'prj_1', 'Article'),
        basis: 'REVIEWER_JUDGEMENT',
        note: 'Same article.',
        reviewer: 'r',
      },
      CONTEXT,
    );
    const input = { citationId: 'cit_1', rationale: LOOKED, reviewer: 'r' };
    const first = linkAnswerClaimCitation(
      db,
      'prj_1',
      'acs_1',
      { ...input, support: 'UNCLEAR' },
      CONTEXT,
    ).citationLinks[0]?.id;
    assert.ok(link !== undefined && first !== undefined);
    const correct = () =>
      supersedeAnswerClaimCitation(
        db,
        'prj_1',
        first,
        { ...input, support: 'SOURCE_NOT_FOUND' },
        CONTEXT,
      );
    assert.throws(correct, /the source was found/);
    withdrawCitationSourceLink(db, 'prj_1', link.id, 'It was another article.', CONTEXT);
    assert.equal(
      correct().citationLinks.find((row) => row.supersededBy === null)?.support,
      'SOURCE_NOT_FOUND',
    );
  } finally {
    closeDatabase(db);
  }
});
