import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { fixtureCase, labelFor } from '../helpers/benchmark-fixtures.ts';
import { scratchDirectory } from '../helpers/temp.ts';

const ROOT = resolve(import.meta.dirname, '../..');

function command(
  args: readonly string[],
): Promise<{ code: number; stdout: string; stderr: string }> {
  return new Promise((done) => {
    execFile(
      process.execPath,
      [join(ROOT, 'scripts/benchmark-case.ts'), ...args],
      { cwd: ROOT },
      (error, stdout, stderr) => {
        done({ code: error === null ? 0 : Number(error.code ?? 1), stdout, stderr });
      },
    );
  });
}

test('plan and agreement print their figures and publish the same as JSON', async () => {
  const temp = scratchDirectory('aporia-planning-');
  try {
    const corpus = join(temp.path, 'corpus');
    mkdirSync(corpus);
    const labels = ['dana', 'lee'].map((reviewer) =>
      labelFor(reviewer, 'ANSWER_FIDELITY', 'st1', 'NOT_ASSESSABLE'),
    );
    writeFileSync(
      join(corpus, 'one.json'),
      JSON.stringify(fixtureCase({ reviewedBy: ['dana', 'lee'], reviewerLabels: labels })),
    );
    const out = join(temp.path, 'plan.json');
    const [plan, agreement, missing, noTarget] = await Promise.all([
      command(['plan', '--corpus', corpus, '--per-stratum', '10', '--out', out]),
      command(['agreement', '--corpus', corpus]),
      command(['plan', '--corpus', corpus]),
      command(['plan', '--corpus', corpus, '--per-stratum', '0']),
    ]);
    assert.equal(plan.code, 0, plan.stderr);
    assert.match(plan.stdout, /still to collect 179/);
    assert.match(plan.stdout, /need 6 more label\(s\)/);
    assert.match(plan.stdout, /as low as 72%/);
    const written = JSON.parse(readFileSync(out, 'utf8')) as { totals: { toCollect: number } };
    assert.equal(written.totals.toCollect, 179);

    assert.equal(agreement.code, 0, agreement.stderr);
    assert.match(agreement.stdout, /same label 100%, alpha not available: only one label was used/);
    assert.match(agreement.stdout, /Agreement is not accuracy/);
    assert.notEqual(missing.code, 0);
    assert.notEqual(noTarget.code, 0);

    writeFileSync(join(corpus, 'two.json'), JSON.stringify({ id: 'broken' }));
    const partial = await command(['agreement', '--corpus', corpus]);
    assert.notEqual(partial.code, 0);
    assert.match(partial.stderr, /invalid cases are left out/);
  } finally {
    temp.remove();
  }
});
