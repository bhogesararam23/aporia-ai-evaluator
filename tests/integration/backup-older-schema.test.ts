import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { createBackup, restoreBackup, verifyBackup } from '../../src/persistence/backup.ts';
import { closeDatabase, openDatabase } from '../../src/persistence/db.ts';
import { loadMigrations, runMigrations } from '../../src/persistence/migrate.ts';
import { insertProject } from '../helpers/db.ts';
import { scratchDirectory } from '../helpers/temp.ts';

/**
 * A backup is most needed right after an upgrade goes wrong, and that is exactly when its schema is older than the
 * build reading it. Requiring the two to match made every backup unusable the moment a migration was added.
 */
const ALL = loadMigrations(join(import.meta.dirname, '../../src/persistence/migrations'));
const V08_MIGRATIONS = 11;
const FIRST_RELEASE_MIGRATIONS = 6;

function databaseAt(directory: string, migrations: number, extraSql = ''): string {
  const path = join(directory, 'source.db');
  const db = openDatabase(path);
  try {
    runMigrations(db, ALL.slice(0, migrations));
    insertProject(db);
    if (extraSql !== '') {
      db.exec(extraSql);
    }
  } finally {
    closeDatabase(db);
  }
  return path;
}

for (const count of [FIRST_RELEASE_MIGRATIONS, V08_MIGRATIONS - 1]) {
  test(`a database at migration ${String(count)} can be backed up, verified, restored and upgraded`, async () => {
    const temp = scratchDirectory();
    try {
      const backup = join(temp.path, 'backup');
      const created = await createBackup(databaseAt(temp.path, count), backup);
      assert.equal(created.manifest.schemaVersion, count, 'the manifest records what it holds');
      assert.equal(created.manifest.migrations.length, count);

      const verified = await verifyBackup(backup);
      assert.equal(verified.pendingMigrations, ALL.length - count);

      const dataDir = join(temp.path, 'data');
      const restored = await restoreBackup({
        backupDirectory: backup,
        dataDir,
        replace: false,
        confirmation: '',
      });
      assert.equal(restored.counts.projects, 1);
      assert.equal(restored.pendingMigrations, ALL.length - count);

      // What the application does at start-up.
      const db = openDatabase(join(dataDir, 'aporia.db'));
      try {
        assert.equal(runMigrations(db, ALL).length, ALL.length - count);
        assert.equal(db.prepare('SELECT COUNT(*) AS n FROM projects').get()?.['n'], 1);
      } finally {
        closeDatabase(db);
      }
    } finally {
      temp.remove();
    }
  });
}

test('an older database missing a table it should already have is still refused', async () => {
  const temp = scratchDirectory();
  try {
    const path = databaseAt(temp.path, V08_MIGRATIONS - 1, 'DROP TABLE citations;');
    await assert.rejects(createBackup(path, join(temp.path, 'backup')), /missing the citations/);
  } finally {
    temp.remove();
  }
});

test('a database written by a newer version is refused by name', async () => {
  const temp = scratchDirectory();
  try {
    const path = databaseAt(
      temp.path,
      ALL.length,
      `INSERT INTO schema_migrations VALUES (999, 'future', '${'a'.repeat(64)}', '2030-01-01');`,
    );
    await assert.rejects(createBackup(path, join(temp.path, 'backup')), /newer version of Aporia/);
  } finally {
    temp.remove();
  }
});

test('an older database whose recorded migration was altered is refused', async () => {
  const temp = scratchDirectory();
  try {
    const path = databaseAt(
      temp.path,
      V08_MIGRATIONS - 1,
      `UPDATE schema_migrations SET checksum = '${'b'.repeat(64)}' WHERE version = 3;`,
    );
    await assert.rejects(createBackup(path, join(temp.path, 'backup')), /does not match/);
  } finally {
    temp.remove();
  }
});
