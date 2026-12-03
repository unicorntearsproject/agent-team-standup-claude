/**
 * A cross-platform lock file so overlapping hub syncs (many sessions starting at once) don't
 * collide. The lock is created exclusively; a lock older than 30 minutes is treated as left
 * behind by a crashed run and taken over.
 */
import { closeSync, openSync, rmSync, statSync, writeSync } from 'node:fs';

const STALE_MS = 30 * 60 * 1000;

/** Tries to take the lock. Returns a release function, or undefined if another run holds it. */
export function tryLock(file: string, now = Date.now()): (() => void) | undefined {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const fd = openSync(file, 'wx');
      writeSync(fd, `${process.pid}\n`);
      closeSync(fd);
      return () => rmSync(file, { force: true });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
      let age: number;
      try {
        age = now - statSync(file).mtimeMs;
      } catch {
        continue; // released between our open and stat: try again
      }
      if (age < STALE_MS) return undefined;
      rmSync(file, { force: true });
    }
  }
  return undefined;
}
