import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv } from 'vite';

const client = (file: string): string => fileURLToPath(new URL(`./src/client/${file}`, import.meta.url));
/** .env sits in the project root, not in src/client. */
const envDir = fileURLToPath(new URL('.', import.meta.url));

/** Shop name when .env does not set VITE_BRAND_NAME. */
const DEFAULT_BRAND_NAME = 'COFFEE NODE';

/**
 * Browser code: src/client (five pages: order, shop choice, my orders, staff, HQ).
 * - `npm run dev`: served by the Express server through Vite's middleware, with hot reload.
 * - `npm run build`: bundled and minified into dist/client, which Express serves in production.
 * VITE_BRAND_NAME (from .env) fills in %VITE_BRAND_NAME% in the pages.
 */
export default defineConfig(({ mode }) => {
  if (!loadEnv(mode, envDir, 'VITE_').VITE_BRAND_NAME) process.env.VITE_BRAND_NAME = DEFAULT_BRAND_NAME;
  return {
    root: client(''),
    appType: 'mpa',
    envDir,
    build: {
      outDir: fileURLToPath(new URL('./dist/client', import.meta.url)),
      emptyOutDir: true,
      rolldownOptions: {
        input: {
          index: client('index.html'),
          shops: client('shops.html'),
          orders: client('orders.html'),
          staff: client('staff.html'),
          admin: client('admin.html'),
          checkout: client('checkout.html'),
        },
      },
    },
  };
});
