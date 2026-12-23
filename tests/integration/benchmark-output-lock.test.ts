import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { ArtifactWriteError, publishDirectory, publishFile } from '../../scripts/artifact-io.ts';
import { lockPathFor, OutputLockedError, withOutputLock } from '../../scripts/output-lock.ts';
import { contentHash } from '../../src/benchmark/hashing.ts';
import { fixtureCase } from '../helpers/benchmark-fixtures.ts';
import { scratchDirectory } from '../helpers/temp.ts';

const ROOT = resolve(import.meta.dirname, '../..');
const staged = (name: string, contents: string) => ({
  name,
  contents,
  contentsHash: contentHash(contents),
});

function node(args: readonly string[]): Promise<{ code: number; stdout: string; stderr: string }> {
  return new Promise((done) => {
    execFile(process.execPath, args, { cwd: ROOT }, (error, stdout, stderr) => {
      done({ code: error === null ? 0 : Number(error.code ?? 1), stdout, stderr });
    });
  });
}

test('a second writer is stopped before it writes, and the lock goes away afterwards', () => {
  const temp = scratchDirectory('aporia-lock-');
  try {
    const target = join(temp.path, 'report.json');
    withOutputLock(target, () => {
      assert.throws(
        () => publishFile(target, 'second'),
        (error: unknown) =>
          error instanceof ArtifactWriteError &&
          error.kind === 'busy' &&
          error.message.includes(`process ${String(process.pid)} is running`),
      );
      assert.throws(() => publishDirectory(target, [staged('a.json', '{}')]), /another command/);
    });
    assert.deepEqual(readdirSync(temp.path), []);
    publishFile(target, 'first');
    assert.deepEqual(readdirSync(temp.path), ['report.json']);
    // A failing action releases it too.
    assert.throws(
      () =>
        withOutputLock(target, () => {
          throw new Error('boom');
        }),
      /boom/,
    );
    assert.equal(existsSync(lockPathFor(target)), false);
  } finally {
    temp.remove();
  }
});

test('a lock left by a stopped command is reported and left for the person', async () => {
  const temp = scratchDirectory('aporia-lock-stale-');
  try {
    const target = join(temp.path, 'report.json');
    const finished = await node(['-p', 'process.pid']);
    writeFileSync(lockPathFor(target), finished.stdout);
    assert.throws(
      () => withOutputLock(target, () => 1),
      (error: unknown) =>
        error instanceof OutputLockedError && /is no longer running/.test(error.message),
    );
    assert.equal(readFileSync(lockPathFor(target), 'utf8'), finished.stdout);
    writeFileSync(lockPathFor(target), '');
    assert.throws(() => withOutputLock(target, () => 1), /does not name a process/);
  } finally {
    temp.remove();
  }
});

test('a command that refuses with process.exit still releases its lock', async () => {
  const temp = scratchDirectory('aporia-lock-exit-');
  try {
    const target = join(temp.path, 'out');
    const program = join(temp.path, 'program.mjs');
    const module = JSON.stringify(new URL('../../scripts/output-lock.ts', import.meta.url).href);
    writeFileSync(
      program,
      `import { withOutputLock } from ${module};
       withOutputLock(${JSON.stringify(target)}, () => process.exit(3));`,
    );
    assert.equal((await node([program])).code, 3);
    assert.equal(existsSync(lockPathFor(target)), false);
  } finally {
    temp.remove();
  }
});

test('many commands publishing to one place: one result, whole, and nothing left behind', async () => {
  const temp = scratchDirectory('aporia-lock-race-');
  try {
    const target = join(temp.path, 'out');
    const module = JSON.stringify(new URL('../../scripts/artifact-io.ts', import.meta.url).href);
    const hashing = JSON.stringify(new URL('../../src/benchmark/hashing.ts', import.meta.url).href);
    const program = join(temp.path, 'program.mjs');
    writeFileSync(
      program,
      `import { publishDirectory } from ${module};
       import { contentHash } from ${hashing};
       const text = process.argv[2].repeat(5000);
       const files = Array.from({ length: 30 }, (_, index) => ({
         name: 'case-' + index + '.json', contents: text, contentsHash: contentHash(text),
       }));
       try {
         publishDirectory(${JSON.stringify(target)}, files);
       } catch (error) {
         console.error(error.kind);
         process.exit(1);
       }`,
    );
    const runs = await Promise.all(['a', 'b', 'c', 'd'].map((letter) => node([program, letter])));
    assert.equal(runs.filter((run) => run.code === 0).length, 1, 'exactly one succeeds');
    for (const run of runs.filter((entry) => entry.code !== 0)) {
      assert.match(run.stderr, /^(busy|exists)$/m);
    }
    const contents = new Set(
      readdirSync(target).map((name) => readFileSync(join(target, name), 'utf8')),
    );
    assert.equal(readdirSync(target).length, 30);
    assert.equal(contents.size, 1, 'the files all come from the same command');
    assert.deepEqual(readdirSync(temp.path).sort(), ['out', 'program.mjs']);
  } finally {
    temp.remove();
  }
});

test('the record of an interrupted batch is never overwritten by the next command', async () => {
  const temp = scratchDirectory('aporia-lock-journal-');
  try {
    const corpus = join(temp.path, 'corpus');
    const submissions = join(temp.path, 'submissions');
    const target = join(temp.path, 'out');
    const staging = `${target}.staging`;
    for (const directory of [corpus, submissions, staging]) mkdirSync(directory);
    writeFileSync(join(corpus, 'one.json'), JSON.stringify(fixtureCase()));
    writeFileSync(join(staging, 'journal.json'), '{"interrupted":true}');

    const merge = await node([
      join(ROOT, 'scripts/benchmark-case.ts'),
      'merge',
      '--corpus',
      corpus,
      '--submissions',
      submissions,
      '--out',
      target,
    ]);
    assert.notEqual(merge.code, 0);
    assert.match(merge.stderr, /was interrupted.*--recover/s);
    assert.throws(() => publishDirectory(target, [staged('a.json', '{}')]), /interrupted batch/);
    assert.equal(readFileSync(join(staging, 'journal.json'), 'utf8'), '{"interrupted":true}');
    assert.equal(existsSync(target), false);
    assert.equal(existsSync(lockPathFor(target)), false);
  } finally {
    temp.remove();
  }
});
