// Daily backups: a copy of the database and of the uploaded menu photos.
//
// Kept on the same server, so they protect against mistakes and a damaged database file,
// not against losing the server: copy the backup folder elsewhere too (see DEPLOY.md).
import { cpSync, existsSync, mkdirSync, readdirSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { businessDate } from './time.ts';

export interface BackupOptions {
  /** Copies the database to a file (the store's backupTo). */
  copyDatabase: (path: string) => Promise<void>;
  /** Folder of uploaded photos to copy along. */
  uploadsDir: string;
  /** Where backups go. */
  dir: string;
  /** Daily database copies older than this many days are deleted. */
  keepDays: number;
  now?: () => Date;
  log?: (message: string) => void;
}

/** cafe-2026-12-16.db */
const NAME = /^cafe-(\d{4}-\d{2}-\d{2})\.db$/;

export function createBackups({ copyDatabase, uploadsDir, dir, keepDays, now = () => new Date(), log = console.log }: BackupOptions) {
  let running: Promise<string | undefined> | undefined;

  /** Today's backup (Korea time), unless it exists. Returns the file made, if any. */
  async function daily(): Promise<string | undefined> {
    mkdirSync(dir, { recursive: true });
    const day = businessDate(now());
    const file = join(dir, `cafe-${day}.db`);
    if (existsSync(file)) return undefined;

    // Written under a temporary name first, so a half-written copy never looks finished.
    const partial = `${file}.partial`;
    rmSync(partial, { force: true });
    await copyDatabase(partial);
    renameSync(partial, file);

    // Photo files never change once uploaded (a new photo gets a new name), so adding the
    // new ones is enough. Deleted photos stay in the backup.
    if (existsSync(uploadsDir)) cpSync(uploadsDir, join(dir, 'uploads'), { recursive: true, force: false, errorOnExist: false });

    const oldest = businessDate(new Date(now().getTime() - keepDays * 86_400_000));
    for (const name of readdirSync(dir)) {
      const m = NAME.exec(name);
      if (m?.[1] && m[1] < oldest) rmSync(join(dir, name));
    }
    log(`백업 완료: ${file}`);
    return file;
  }

  return {
    /** Makes today's backup now if it is missing. One at a time. */
    run(): Promise<string | undefined> {
      running ??= daily().finally(() => (running = undefined));
      return running;
    },

    /** Backs up now (if today's is missing) and then checks every hour. Returns a stop function. */
    schedule(): () => void {
      const tick = (): void => {
        this.run().catch((e: unknown) => console.error('백업 실패:', e));
      };
      tick();
      const timer = setInterval(tick, 3_600_000);
      timer.unref(); // does not keep the process alive
      return () => clearInterval(timer);
    },
  };
}
