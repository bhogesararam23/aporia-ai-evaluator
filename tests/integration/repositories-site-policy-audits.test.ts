import assert from 'node:assert/strict';
import { test } from 'node:test';
import { exportProject } from '../../src/app/reportingService.ts';
import { listAuditEvents } from '../../src/persistence/audit.ts';
import { closeDatabase } from '../../src/persistence/db.ts';
import {
  createSitePolicyAudit,
  getSitePolicyAudit,
  listSitePolicyAudits,
  type SitePolicyAuditInput,
} from '../../src/persistence/repositories/sitePolicyAudits.ts';
import { createTestDatabase, insertProject, TEST_ACTOR, TEST_TIME } from '../helpers/db.ts';

const context = { actor: TEST_ACTOR, at: TEST_TIME };
const INPUT: SitePolicyAuditInput = {
  label: 'Policy',
  siteUrl: 'https://example.com/',
  robotsText: 'User-agent: *\nDisallow:',
  sitemapText: null,
  auditedAt: TEST_TIME,
  methodologyVersion: 'site-policy-audit-v1',
  analysis: { findings: [{ code: 'A' }, { code: 'B' }] },
};

test('a check round-trips, is listed with its counts, and leaves an audit event', () => {
  const db = createTestDatabase();
  try {
    insertProject(db);
    const created = createSitePolicyAudit(db, 'prj_1', INPUT, context);
    assert.deepEqual(getSitePolicyAudit(db, 'prj_1', created.id), created);
    assert.equal(created.robotsText, INPUT.robotsText);
    assert.deepEqual(listSitePolicyAudits(db, 'prj_1'), [
      {
        id: created.id,
        label: 'Policy',
        siteUrl: 'https://example.com/',
        hasRobots: true,
        hasSitemap: false,
        findingCount: 2,
        auditedAt: TEST_TIME,
      },
    ]);
    assert.equal(listAuditEvents(db, 'prj_1')[0]?.action, 'site_policy_audit.created');
  } finally {
    closeDatabase(db);
  }
});

test('a check cannot be edited, cannot be empty, and is not visible from another project', () => {
  const db = createTestDatabase();
  try {
    insertProject(db);
    insertProject(db, { id: 'prj_2', name: 'Other' });
    const created = createSitePolicyAudit(db, 'prj_1', INPUT, context);
    assert.throws(() => db.exec("UPDATE site_policy_audits SET label = 'x'"), /immutable/);
    assert.throws(
      () => createSitePolicyAudit(db, 'prj_1', { ...INPUT, robotsText: null }, context),
      /CHECK/,
    );
    assert.equal(listAuditEvents(db, 'prj_1').length, 1, 'the refused write left no audit event');
    assert.equal(getSitePolicyAudit(db, 'prj_2', created.id), null);
    assert.throws(() => createSitePolicyAudit(db, 'prj_missing', INPUT, context), /not found/);
  } finally {
    closeDatabase(db);
  }
});

test('the project export carries the supplied text, and deleting the project removes it', () => {
  const db = createTestDatabase();
  try {
    insertProject(db);
    createSitePolicyAudit(db, 'prj_1', INPUT, context);
    const exported = exportProject(db, 'prj_1', TEST_TIME);
    const checks = exported['sitePolicyAudits'] as { robotsText: string }[];
    assert.equal(checks[0]?.robotsText, INPUT.robotsText);
    db.exec("DELETE FROM projects WHERE id = 'prj_1'");
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM site_policy_audits').get()?.['n'], 0);
  } finally {
    closeDatabase(db);
  }
});
