import { randomInt } from 'node:crypto';
import { existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { BUILT_PAGES_DIR, createApp } from './app.ts';
import { createBackups } from './backup.ts';
import type { PagesMiddleware } from './app.ts';
import { createTossGateway, isTestKey } from './payments.ts';
import type { PaymentGateway } from './payments.ts';
import { createStore } from './store.ts';

const port = Number(process.env.PORT ?? 3000);
/** `npm run dev` passes --dev: pages come from Vite with hot reload instead of dist/. */
const dev = process.argv.includes('--dev');

/** SQLite file with the orders and sold-out menus. Back it up; it is the shop's order history. */
const dbPath = process.env.DB_PATH ?? fileURLToPath(new URL('../data/cafe.db', import.meta.url));
mkdirSync(dirname(dbPath), { recursive: true });
/** Menu photos HQ uploads. Next to the database by default; back them up together. */
const uploadsDir = process.env.UPLOADS_DIR ?? join(dirname(dbPath), 'uploads');

/** A PIN from the environment, or a random one printed for this run only. */
function pinFromEnv(name: string, what: string): string {
  const value = process.env[name];
  if (value) return value;
  const pin = String(randomInt(100000, 1000000));
  console.warn(`⚠️  ${name}이(가) 설정되지 않아 이번 실행에만 쓰는 임시 ${what} PIN을 만들었습니다: ${pin}`);
  console.warn(`   .env 파일에 ${name}=숫자4~12자리 를 넣어 고정하세요 (.env.example 참고).`);
  return pin;
}

const adminPin = pinFromEnv('ADMIN_PIN', '본사 관리');

const server = createServer();

let pages: PagesMiddleware | undefined;
if (dev) {
  // Loaded only in dev mode; production needs neither Vite nor the TypeScript sources.
  const { createServer: createViteServer } = await import('vite');
  const vite = await createViteServer({
    configFile: fileURLToPath(new URL('../vite.config.ts', import.meta.url)),
    // Import the config with Node itself. The default loader writes a temporary bundled
    // copy under node_modules/.vite-temp, which `node --watch` sees as a change and
    // restarts the server in a loop. Node 22.18+ runs vite.config.ts directly.
    configLoader: 'native',
    server: {
      middlewareMode: { server },
      // Hot-reload WebSocket on this same server and port (otherwise Vite opens port 24678).
      ws: { server },
    },
  });
  pages = vite.middlewares;
} else if (!existsSync(BUILT_PAGES_DIR)) {
  console.error('화면 파일이 없습니다. 먼저 `npm run build`를 실행하거나 `npm start`로 실행해 주세요.');
  process.exit(1);
}

/**
 * Online payment (Toss Payments) when both keys are set; otherwise customers pay at the
 * counter. Test keys (test_…) move no real money.
 */
let payments: PaymentGateway | undefined;
const tossClientKey = process.env.TOSS_CLIENT_KEY ?? '';
const tossSecretKey = process.env.TOSS_SECRET_KEY ?? '';
if (tossClientKey || tossSecretKey) {
  try {
    payments = createTossGateway({ clientKey: tossClientKey, secretKey: tossSecretKey });
  } catch (e) {
    console.error(`결제 설정 오류: ${(e as Error).message}`);
    process.exit(1);
  }
  console.log(
    isTestKey(tossClientKey)
      ? '💳 온라인 결제: 토스페이먼츠 테스트 모드 (실제 돈이 나가지 않습니다)'
      : '💳 온라인 결제: 토스페이먼츠 운영 모드 (실제 결제)',
  );
} else {
  console.log('💵 온라인 결제 꺼짐: 손님은 카운터에서 결제합니다 (TOSS_CLIENT_KEY, TOSS_SECRET_KEY로 켭니다).');
}

const store = createStore({ dbPath, payments });
// First start (or an upgraded single-shop database): shop "main" (본점) gets STAFF_PIN.
// Later shops are added on the HQ screen (/console/admin), each with its own PIN.
if (store.shops.ensureDefault(() => pinFromEnv('STAFF_PIN', '본점 직원'))) {
  console.log('본점(main) 매장을 준비했습니다. 다른 매장은 본사 화면(/console/admin)에서 추가하세요.');
}
/** Behind HTTPS proxies (e.g. Caddy in compose.yaml): how many to trust. 0 when run directly. */
const trustProxy = Number(process.env.TRUST_PROXY ?? 0);
server.on('request', createApp({ adminPin, store, pages, uploadsDir, trustProxy }));

// A copy of the database and photos once a day (Korea time), kept BACKUP_KEEP_DAYS days.
// BACKUP_DIR=off turns it off.
const backupDir = process.env.BACKUP_DIR ?? join(dirname(dbPath), 'backups');
const stopBackups =
  backupDir === 'off'
    ? () => {}
    : createBackups({
        copyDatabase: (path) => store.backupTo(path),
        uploadsDir,
        dir: backupDir,
        keepDays: Number(process.env.BACKUP_KEEP_DAYS ?? 14),
      }).schedule();
server.on('error', (err: NodeJS.ErrnoException) => {
  console.error(err.code === 'EADDRINUSE' ? `포트 ${port}번이 이미 사용 중입니다. PORT=다른번호 로 실행해 주세요.` : err);
  process.exit(1);
});
// Close the database cleanly on Ctrl+C or a service stop.
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    stopBackups();
    server.close();
    store.close();
    process.exit(0);
  });
}
server.listen(port, () => {
  const mode = dev ? '개발 모드 (Vite, 저장하면 화면에 바로 반영)' : '운영 모드 (dist/client)';
  console.log(`카페 앱 실행 중 [${mode}]: http://localhost:${port}  (직원: /console/staff, 본사: /console/admin)`);
});
