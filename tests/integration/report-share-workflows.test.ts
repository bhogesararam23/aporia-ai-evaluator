import assert from 'node:assert/strict';
import { test } from 'node:test';
import { generateReport } from '../../src/app/reportingService.ts';
import { listAuditEvents } from '../../src/persistence/audit.ts';
import { getReport } from '../../src/persistence/repositories/reports.ts';
import { REDACTION_CATEGORIES } from '../../src/reporting/redaction.ts';
import { insertClaimWithProposition } from '../helpers/db.ts';
import { seedQuerySet, seedRun } from '../helpers/evaluation-fixture.ts';
import { CONTEXT, withProjectServer, type ProjectServer } from '../helpers/project-server.ts';

const EVERYTHING = Object.fromEntries(
  REDACTION_CATEGORIES.map((category) => [`withhold_${category}`, 'on']),
);

function seed({ server, projectId }: ProjectServer): string {
  insertClaimWithProposition(server.db, { projectId });
  seedRun(
    server.db,
    projectId,
    seedQuerySet(server.db, projectId, ['Who is Dana Example?']),
    [{ text: 'Private answer wording.', citations: ['https://private.example/a'] }],
    { finalize: true },
  );
  return generateReport(server.db, projectId, 'Quarterly review', CONTEXT).report.id;
}

test('a shared copy withholds everything by default, is previewed first, and the original is unchanged', async () => {
  await withProjectServer(async (app) => {
    const { server, projectId, base, open, submit } = app;
    const id = seed(app);
    const before = JSON.stringify(getReport(server.db, projectId, id));
    assert.match(await open(`${base}/reports/${id}`), /Share a copy/);
    const path = `${base}/reports/${id}/share`;
    const form = await open(path);
    assert.equal(form.match(/type="checkbox"[^>]*\schecked/g)?.length, REDACTION_CATEGORIES.length);
    assert.doesNotMatch(form, /Download web page/, 'a preview comes first');

    const fields = { ...EVERYTHING, terms: 'Dana Example' };
    const preview = await submit(path, path, { ...fields, format: 'preview' });
    assert.equal(preview.status, 200);
    assert.match(preview.text, /Download web page/);
    assert.match(preview.text, /shared copy with text withheld/);

    for (const format of ['html', 'json']) {
      const file = await submit(path, path, { ...fields, format });
      assert.equal(file.status, 200);
      for (const secret of ['Private answer wording', 'private.example', 'Dana Example']) {
        assert.ok(!file.text.includes(secret), `${format} leaks ${secret}`);
      }
    }
    const event = listAuditEvents(server.db, projectId)[0];
    assert.equal(event?.action, 'report.exported');
    assert.doesNotMatch(JSON.stringify(event), /Dana/, 'the blanked words are not recorded');
    assert.equal(JSON.stringify(getReport(server.db, projectId, id)), before);
  });
});

test('the web page file loads nothing and runs nothing', async () => {
  await withProjectServer(async (app) => {
    const { base, submit } = app;
    const path = `${base}/reports/${seed(app)}/share`;
    const file = await submit(path, path, { format: 'html', terms: '' });
    assert.match(file.text, /default-src 'none'/);
    assert.match(file.text, /<style>/);
    assert.doesNotMatch(file.text, /<script|<link|<img|<form|src="|url\(/);
    assert.match(file.text, /Private answer wording/, 'nothing chosen, nothing withheld');
    assert.match(file.text, /Nothing was chosen to be withheld/);
  });
});

test('words that would blank out the report, or too many of them, are refused', async () => {
  await withProjectServer(async (app) => {
    const { base, open, submit } = app;
    const path = `${base}/reports/${seed(app)}/share`;
    const short = await submit(path, path, { ...EVERYTHING, terms: 'a', format: 'html' });
    assert.equal(short.status, 422);
    assert.match(short.text, /at least two characters/);
    const many = Array.from({ length: 51 }, (_unused, n) => `word${String(n)}`).join('\n');
    assert.match((await submit(path, path, { terms: many })).text, /50 lines or fewer/);
    await open(`${base}/reports/rep_missing/share`, 404);
  });
});
