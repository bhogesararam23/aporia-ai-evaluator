import assert from 'node:assert/strict';
import { test } from 'node:test';
import { generateReport } from '../../src/app/reportingService.ts';
import { createDispute, recordDisputeEvent } from '../../src/persistence/repositories/disputes.ts';
import { insertClaimWithProposition } from '../helpers/db.ts';
import { seedQuerySet, seedRun, seedSource } from '../helpers/evaluation-fixture.ts';
import { CONTEXT, withProjectServer, type ProjectServer } from '../helpers/project-server.ts';

const CHALLENGE = {
  challengedStatement: 'Built by one person.',
  grounds: 'The history shows two authors.',
  supportingMaterial: 'https://example.com/log',
  origin: 'CONTRIBUTOR',
  receivedAt: '2026-12-01',
};

function claim({ server, projectId }: ProjectServer): string {
  return insertClaimWithProposition(server.db, { projectId }).claimId;
}

test('a claim is challenged, reviewed, decided and appealed through the pages', async () => {
  await withProjectServer(async (app) => {
    const { base, open, submit } = app;
    const claimId = claim(app);
    assert.match(await open(`${base}/disputes`), /No disputes recorded/);
    const claimPage = await open(`${base}/claims/${claimId}`);
    const form = /href="([^"]+disputes\/new[^"]+)"/.exec(claimPage)?.[1]?.replaceAll('&amp;', '&');
    assert.ok(form);
    const created = await submit(form, `${base}/disputes`, {
      subjectType: 'CLAIM',
      subjectId: claimId,
      ...CHALLENGE,
    });
    assert.equal(created.status, 303, created.text.slice(0, 500));
    const path = created.location.split('?')[0] ?? '';
    const contested = await open(`${base}/claims/${claimId}`);
    assert.match(contested, /1 unresolved dispute/);
    assert.match(contested, /not evidence that the record is wrong/);

    const step = (fields: Record<string, string>) => submit(path, `${path}/events`, fields);
    assert.equal((await step({ status: 'UPHELD', rationale: 'Agreed.' })).status, 422);
    const early = await step({
      status: 'UPHELD',
      rationale: 'Agreed.',
      evidenceConsidered: 'Log.',
      conflictStatement: 'None',
    });
    assert.equal(early.status, 409, 'a decision without a review');
    assert.equal((await step({ status: 'UNDER_REVIEW', rationale: 'Reading.' })).status, 303);
    const incomplete = await step({ status: 'UPHELD', rationale: 'Agreed.' });
    assert.match(incomplete.text, /Say what evidence you examined/);
    assert.match(incomplete.text, /State any conflict of interest/);
    const decided = await step({
      status: 'UPHELD',
      rationale: 'Two people committed.',
      evidenceConsidered: 'The commit log.',
      conflictStatement: 'I wrote the original claim.',
    });
    assert.equal(decided.status, 303);
    const outcome = await open(path);
    assert.match(outcome, /This decision did not change the record/);
    assert.match(outcome, /I wrote the original claim/);
    assert.match(outcome, /Appeal this outcome/);
    assert.doesNotMatch(await open(`${base}/claims/${claimId}`), /unresolved dispute/);
    assert.equal((await step({ status: 'UNDER_REVIEW', rationale: 'New log.' })).status, 303);
    assert.match(await open(`${base}/disputes`), /1 dispute unresolved of 1/);
  });
});

test('every kind of record offers the dispute form', async () => {
  await withProjectServer(async (app) => {
    const { server, projectId, base, open } = app;
    const run = seedRun(server.db, projectId, seedQuerySet(server.db, projectId), [{}]);
    const sourceId = seedSource(server.db, projectId, 'Release notes');
    const reportId = generateReport(server.db, projectId, 'Report', CONTEXT).report.id;
    for (const [page, type, id] of [
      [`${base}/claims/${claim(app)}`, 'CLAIM', 'clm_1'],
      [`${base}/runs/${run.runId}`, 'RUN', run.runId],
      [`${base}/sources`, 'SOURCE', sourceId],
      [`${base}/reports/${reportId}`, 'REPORT', reportId],
    ] as const) {
      const text = await open(page);
      assert.ok(text.includes(`subjectType=${type}&amp;subjectId=${id}`), page);
      await open(`${base}/disputes/new?subjectType=${type}&subjectId=${id}`);
    }
  });
});

test('invalid challenges are refused and unknown records are not found', async () => {
  await withProjectServer(async (app) => {
    const { base, open, submit } = app;
    const claimId = claim(app);
    const form = `${base}/disputes/new?subjectType=CLAIM&subjectId=${claimId}`;
    const send = (fields: Record<string, string>) =>
      submit(form, `${base}/disputes`, {
        subjectType: 'CLAIM',
        subjectId: claimId,
        ...CHALLENGE,
        ...fields,
      });
    const future = await send({ receivedAt: '2999-01-01' });
    assert.equal(future.status, 422);
    assert.match(future.text, /in the future/);
    assert.match(future.text, /The history shows two authors/);
    assert.equal((await send({ grounds: '' })).status, 422);
    assert.equal((await send({ subjectId: 'clm_missing' })).status, 404);
    await open(`${base}/disputes/new`, 404);
    await open(`${base}/disputes/new?subjectType=PERSON&subjectId=x`, 404);
    await open(`${base}/disputes/dsp_missing`, 404);
  });
});

test('an achievement with an undecided challenge, or a challenged claim, cannot be approved or exported', async () => {
  await withProjectServer(async (app) => {
    const { server, projectId, base, open, submit } = app;
    const claimId = claim(app);
    const created = await submit(`${base}/achievements/new`, `${base}/achievements`, {
      title: 'A record',
      summary: 'What was done.',
      projectName: 'Aporia',
      projectDescription: '',
      projectUrl: '',
      startDate: '',
      endDate: '',
      [`claim_${claimId}`]: 'on',
      contributorLines: 'Ram | AUTHOR | Built it. | SELF_DECLARED |',
    });
    assert.equal(created.status, 303, created.text.slice(0, 800));
    const path = created.location.split('?')[0] ?? '';
    const achievementId = path.split('/').at(-1) ?? '';
    const approve = () =>
      submit(path, `${path}/approve`, { note: 'Reviewed it.', confirmation: 'A record' });
    const challenge = (subjectType: 'CLAIM' | 'ACHIEVEMENT', subjectId: string) =>
      createDispute(
        server.db,
        projectId,
        { ...CHALLENGE, origin: 'CONTRIBUTOR', subjectType, subjectId },
        CONTEXT,
      ).id;
    const settle = (id: string) =>
      recordDisputeEvent(
        server.db,
        projectId,
        id,
        {
          status: 'WITHDRAWN',
          rationale: 'Withdrawn by the person.',
          evidenceConsidered: null,
          conflictStatement: null,
          reviewer: 'Ram',
        },
        CONTEXT,
      );

    const onClaim = challenge('CLAIM', claimId);
    const refused = await approve();
    assert.equal(refused.status, 422);
    assert.match(refused.text, /Dispute 1 is unresolved/);
    assert.match(await open(path), /cannot be approved or exported/);
    settle(onClaim);
    assert.equal((await approve()).status, 303);
    await open(`${path}/export.html`);

    const onRecord = challenge('ACHIEVEMENT', achievementId);
    for (const format of ['html', 'jsonld']) {
      assert.match(await open(`${path}/export.${format}`, 409), /Dispute 2 is unresolved/);
    }
    settle(onRecord);
    await open(`${path}/export.jsonld`);
  });
});
