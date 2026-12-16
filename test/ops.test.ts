// Running in production: health check, behind an HTTPS proxy, daily backups.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createApp } from '../src/app.ts';
import { createBackups } from '../src/backup.ts';
import { createStore } from '../src/store.ts';

const ADMIN_PIN = '99887766';

async function serve(trustProxy: number) {
  const store = createStore();
  const app = createApp({ adminPin: ADMIN_PIN, store, log: () => {}, trustProxy });
  const server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  const base = `http://localhost:${(server.address() as AddressInfo).port}`;
  return {
    base,
    close: () => {
      server.closeAllConnections();
      server.close();
      store.close();
    },
  };
}

const login = (base: string, pin: string, headers: Record<string, string> = {}): Promise<Response> =>
  fetch(`${base}/api/admin/login`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify({ pin }) });

test('health check answers when the database does', async () => {
  const s = await serve(0);
  try {
    const res = await fetch(`${s.base}/api/health`);
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { status: 'ok' });
    assert.equal(res.headers.get('cache-control'), 'no-store');
  } finally {
    s.close();
  }
});

test('behind an HTTPS proxy: cookies are Secure and lockout is per customer address', async () => {
  const s = await serve(1);
  try {
    const https = { 'X-Forwarded-Proto': 'https', 'X-Forwarded-For': '203.0.113.7' };
    const ok = await login(s.base, ADMIN_PIN, https);
    assert.equal(ok.status, 204);
    assert.match(ok.headers.get('set-cookie') ?? '', /;\s*Secure/i, 'https seen through the proxy');

    // One address guessing PINs is locked out; another customer behind the same proxy is not.
    for (let i = 0; i < 5; i++) await login(s.base, '0000', { 'X-Forwarded-For': '198.51.100.1' });
    assert.equal((await login(s.base, ADMIN_PIN, { 'X-Forwarded-For': '198.51.100.1' })).status, 429);
    assert.equal((await login(s.base, ADMIN_PIN, { 'X-Forwarded-For': '198.51.100.2' })).status, 204);
  } finally {
    s.close();
  }
});

test('run directly (no proxy): forwarded headers are ignored, so they cannot be faked', async () => {
  const s = await serve(0);
  try {
    const res = await login(s.base, ADMIN_PIN, { 'X-Forwarded-Proto': 'https' });
    assert.doesNotMatch(res.headers.get('set-cookie') ?? '', /;\s*Secure/i);
    // Changing X-Forwarded-For does not escape the lockout.
    for (let i = 0; i < 5; i++) await login(s.base, '0000', { 'X-Forwarded-For': `10.0.0.${i}` });
    assert.equal((await login(s.base, ADMIN_PIN, { 'X-Forwarded-For': '10.0.0.99' })).status, 429);
  } finally {
    s.close();
  }
});

test('daily backup: a working copy of the database and the photos; old ones are removed', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'cafe-backup-'));
  try {
    const store = createStore({ dbPath: join(dir, 'cafe.db') });
    store.shops.create({ id: 'gn', name: '강남점', pin: '1234', openTime: '00:00', closeTime: '00:00' });
    const uploads = join(dir, 'uploads', 'menus');
    mkdirSync(uploads, { recursive: true });
    writeFileSync(join(uploads, 'menu-1-abc.jpg'), 'photo');
    const backups = join(dir, 'backups');
    mkdirSync(backups);
    writeFileSync(join(backups, 'cafe-2026-11-01.db'), 'old'); // older than 14 days
    writeFileSync(join(backups, 'cafe-2026-12-10.db'), 'recent');

    let clock = new Date('2026-12-16T03:00:00Z');
    const b = createBackups({
      copyDatabase: (p) => store.backupTo(p),
      uploadsDir: join(dir, 'uploads'),
      dir: backups,
      keepDays: 14,
      now: () => clock,
      log: () => {},
    });
    const [first, second] = await Promise.all([b.run(), b.run()]); // at the same time: one backup
    assert.equal(first, join(backups, 'cafe-2026-12-16.db'));
    assert.equal(second, first);
    assert.equal(await b.run(), undefined, 'once a day');

    const copy = new DatabaseSync(first ?? '', { readOnly: true });
    assert.equal((copy.prepare("SELECT name FROM shops WHERE id = 'gn'").get() as { name: string }).name, '강남점');
    copy.close();
    assert.ok(existsSync(join(backups, 'uploads', 'menus', 'menu-1-abc.jpg')));
    assert.deepEqual(readdirSync(backups).filter((f) => f.endsWith('.db')).sort(), ['cafe-2026-12-10.db', 'cafe-2026-12-16.db']);

    clock = new Date('2026-12-16T15:00:00Z'); // next day in Korea
    assert.equal(await b.run(), join(backups, 'cafe-2026-12-17.db'));
    store.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
