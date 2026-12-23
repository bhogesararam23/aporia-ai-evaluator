import assert from 'node:assert/strict';
import { test } from 'node:test';
import { exportProject } from '../../src/app/reportingService.ts';
import { pageOf } from '../../src/app/views/pagination.ts';
import { appendAuditEvent } from '../../src/persistence/audit.ts';
import { CONTEXT, withProjectServer } from '../helpers/project-server.ts';

test('a page number from the address always becomes a real page', () => {
  const page = (raw: string | null, total = 95) => pageOf(raw, total, 10).page;
  assert.deepEqual(
    [null, '', '0', '-1', '2.5', 'x', '1e3', '3', '10', '11', '99999999999'].map((raw) =>
      page(raw),
    ),
    [1, 1, 1, 1, 1, 1, 1, 3, 10, 10, 1],
  );
  assert.deepEqual(pageOf('4', 0, 10), { page: 1, pages: 1, offset: 0, size: 10, total: 0 });
});

test('every event can be reached, filtered, and is in the export', async () => {
  await withProjectServer(async ({ server, projectId, base, open }) => {
    for (let index = 0; index < 620; index += 1) {
      appendAuditEvent(server.db, {
        projectId,
        actor: 'Ram',
        action: 'claim.updated',
        entityType: index === 0 ? 'source' : 'claim',
        entityId: `rec_${String(index)}_`,
        details: {},
        at: CONTEXT.at,
      });
    }
    const first = await open(`${base}/activity`);
    assert.match(first, /1–100 of 621/);
    assert.match(first, /Page 1 of 7/);
    assert.doesNotMatch(first, />Newer</);
    const last = await open(`${base}/activity?page=7`);
    assert.match(last, /601–621 of 621/);
    assert.match(last, /rec_0_/);
    assert.doesNotMatch(last, />Older</);

    const filtered = await open(`${base}/activity?type=source`);
    assert.match(filtered, /rec_0_/);
    assert.match(filtered, /Showing 1–1 of 1/);
    assert.match(await open(`${base}/activity?type=claim&page=2`), /type=claim&amp;page=3/);
    assert.match(
      await open(`${base}/activity?type=nonsense`),
      /of 621/,
      'an unknown kind shows all',
    );

    const exported = exportProject(server.db, projectId, CONTEXT.at);
    assert.equal((exported['auditEvents'] as unknown[]).length, 621);
    assert.equal(exported['auditEventCount'], 621);
  });
});
