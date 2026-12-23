/**
 * One writer per output (v0.9).
 *
 * Publishing writes a temporary file or a staging directory at a name derived from the target. Two commands publishing
 * to one place at the same moment would share those names, and each could report success for a mixture of both. A lock
 * file beside the target makes the second one stop before it writes anything.
 *
 * A lock left by a killed command is reported, never removed: deciding that a writer is gone and taking its place
 * cannot be done safely by two waiting commands at once, and the person can simply look.
 */
import { closeSync, openSync, readFileSync, rmSync, writeSync } from 'node:fs';
import { resolve } from 'node:path';

export function lockPathFor(target: string): string {
  return `${resolve(target)}.lock`;
}

export class OutputLockedError extends Error {
  readonly lockPath: string;

  constructor(target: string, lockPath: string) {
    super(
      `${target} is being written by another command, or one was stopped while writing it (${describeHolder(lockPath)}). If no such command is running, delete ${lockPath} and run this again.`,
    );
    this.name = 'OutputLockedError';
    this.lockPath = lockPath;
  }
}

function describeHolder(lockPath: string): string {
  let pid: number;
  try {
    pid = Number(readFileSync(lockPath, 'utf8').trim());
  } catch {
    return 'it finished just now';
  }
  if (!Number.isSafeInteger(pid) || pid <= 0) {
    return 'the lock does not name a process';
  }
  try {
    // Signal 0 only asks whether the process exists.
    process.kill(pid, 0);
    return `process ${String(pid)} is running`;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'EPERM'
      ? `process ${String(pid)} is running`
      : `process ${String(pid)} is no longer running`;
  }
}

/**
 * Hold the lock for `target` while `action` runs. The folder holding the target must exist.
 *
 * Commands here end with `process.exit` when they refuse, which skips `finally`, so the lock is also released on exit.
 */
export function withOutputLock<T>(target: string, action: () => T): T {
  const lockPath = lockPathFor(target);
  let descriptor: number;
  try {
    // `wx` creates the file or fails; there is no moment between looking and creating.
    descriptor = openSync(lockPath, 'wx');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'EEXIST') {
      throw new OutputLockedError(target, lockPath);
    }
    throw error;
  }
  const release = (): void => {
    rmSync(lockPath, { force: true });
  };
  process.once('exit', release);
  try {
    writeSync(descriptor, `${String(process.pid)}\n`);
    closeSync(descriptor);
    return action();
  } finally {
    process.removeListener('exit', release);
    release();
  }
}
