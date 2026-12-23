import assert from 'node:assert/strict';
import { test } from 'node:test';
import { seedQuerySet, seedRun, type SeedAnswer } from '../helpers/evaluation-fixture.ts';
import { withProjectServer } from '../helpers/project-server.ts';

const words = (text: string): string => text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

test('comparable runs are shown side by side, and others say why they are not', async () => {
  await withProjectServer(async ({ server, projectId, base, open }) => {
    assert.match(await open(`${base}/trends`), /Nothing to compare yet/);
    const set = seedQuerySet(server.db, projectId, ['What is it?', 'Who made it?']);
    const add = (name: string, day: string, answers: readonly SeedAnswer[], provider?: string) =>
      seedRun(server.db, projectId, set, answers, {
        name,
        capturedAt: `2026-12-${day}T10:00:00.000Z`,
        finalize: true,
        ...(provider === undefined ? {} : { provider }),
      });
    // Added out of order: the page follows the capture dates.
    add('Second', '05', [{ presence: 'MENTIONED' }, { presence: 'MENTIONED' }]);
    add('First', '01', [{ presence: 'NOT_MENTIONED' }, { presence: 'MENTIONED' }]);
    add('Third', '09', [{ presence: 'MENTIONED' }, { status: 'ERROR' }]);
    add('Elsewhere', '10', [{}, {}], 'Another assistant');
    seedRun(server.db, projectId, set, [{}], { name: 'Still open' });

    const page = await open(`${base}/trends`);
    const text = words(page);
    assert.match(text, /First [^.]*Second [^.]*Third/);
    assert.match(text, /Mention rate 50\.0% 1 of 2 100\.0% 2 of 2 100\.0% 1 of 1/);
    assert.match(text, /What is it\? Not mentioned Mentioned Mentioned Changed once/);
    assert.match(text, /Who made it\? Mentioned Mentioned Not assessed Same every time/);
    assert.match(text, /does not show that something you changed caused it/);
    assert.match(text, /Elsewhere The provider label differs/);
    assert.doesNotMatch(text, /Still open/);
  });
});

test('a long series shows the latest runs and says that others are left out', async () => {
  await withProjectServer(async ({ server, projectId, base, open }) => {
    const set = seedQuerySet(server.db, projectId);
    for (let day = 10; day < 20; day += 1) {
      seedRun(server.db, projectId, set, [{ presence: 'MENTIONED' }], {
        name: `Run ${String(day)}`,
        capturedAt: `2026-11-${String(day)}T10:00:00.000Z`,
        finalize: true,
      });
    }
    const text = words(await open(`${base}/trends`));
    assert.match(text, /Showing the latest 8 of 10 runs/);
    assert.doesNotMatch(text, /Run 11 /);
    assert.match(text, /Run 19 /);
  });
});
