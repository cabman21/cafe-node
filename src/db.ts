import { DatabaseSync } from 'node:sqlite';
import { SEED_MENUS, SEED_OPTION_GROUPS } from './menus.ts';

/** Placeholder shop that receives the orders of a single-shop database when it is upgraded. */
export const DEFAULT_SHOP_ID = 'main';

/**
 * Schema changes, in order. user_version records how many have run, so each runs once.
 * Never edit one that has shipped: add a new one.
 */
const MIGRATIONS: ReadonlyArray<(db: DatabaseSync) => void> = [
  // 1: several shops. Single-shop databases (orders without shop_id) move to shop "main".
  (db) => {
    const hadOrders = db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'orders'").get();
    db.exec(`
      CREATE TABLE shops (
        id         TEXT    PRIMARY KEY,
        name       TEXT    NOT NULL,
        address    TEXT    NOT NULL DEFAULT '',
        phone      TEXT    NOT NULL DEFAULT '',
        open_time  TEXT    NOT NULL DEFAULT '08:00',
        close_time TEXT    NOT NULL DEFAULT '22:00',
        paused     INTEGER NOT NULL DEFAULT 0,
        active     INTEGER NOT NULL DEFAULT 1,
        pin_salt   TEXT    NOT NULL DEFAULT '',
        pin_hash   TEXT    NOT NULL DEFAULT '',
        created_at TEXT    NOT NULL
      );
      CREATE TABLE orders_v1 (
        id             INTEGER PRIMARY KEY AUTOINCREMENT,
        shop_id        TEXT    NOT NULL REFERENCES shops (id),
        business_date  TEXT    NOT NULL,
        number         INTEGER NOT NULL,
        status         TEXT    NOT NULL,
        type           TEXT    NOT NULL,
        memo           TEXT    NOT NULL DEFAULT '',
        total_price    INTEGER NOT NULL,
        created_at     TEXT    NOT NULL,
        customer_token TEXT,
        items          TEXT    NOT NULL,
        UNIQUE (shop_id, business_date, number)
      );
      CREATE TABLE sold_out_v1 (
        shop_id TEXT    NOT NULL REFERENCES shops (id),
        menu_id INTEGER NOT NULL,
        PRIMARY KEY (shop_id, menu_id)
      );
    `);
    if (hadOrders) {
      // No PIN yet: the server sets one at startup (STAFF_PIN), so nobody can sign in with an empty one.
      db.prepare("INSERT INTO shops (id, name, created_at) VALUES (?, '본점', ?)").run(
        DEFAULT_SHOP_ID,
        new Date().toISOString(),
      );
      db.exec(`
        INSERT INTO orders_v1 (id, shop_id, business_date, number, status, type, memo, total_price, created_at, customer_token, items)
          SELECT id, '${DEFAULT_SHOP_ID}', business_date, number, status, type, memo, total_price, created_at, customer_token, items FROM orders;
        INSERT INTO sold_out_v1 (shop_id, menu_id) SELECT '${DEFAULT_SHOP_ID}', menu_id FROM sold_out;
        DROP TABLE orders;
        DROP TABLE sold_out;
      `);
    }
    db.exec(`
      ALTER TABLE orders_v1 RENAME TO orders;
      ALTER TABLE sold_out_v1 RENAME TO sold_out;
      CREATE INDEX orders_by_shop_status ON orders (shop_id, status);
      CREATE INDEX orders_by_customer ON orders (customer_token, id);
    `);
  },

  // 2: the menu moves from code into the database, so HQ can change it. Starts with the
  // menu that was in code, same ids, so past orders and sold-out rows still match.
  (db) => {
    db.exec(`
      CREATE TABLE option_groups (
        id      TEXT    PRIMARY KEY,
        name    TEXT    NOT NULL,
        type    TEXT    NOT NULL,
        max     INTEGER,
        choices TEXT    NOT NULL,
        sort    INTEGER NOT NULL
      );
      CREATE TABLE menus (
        id          INTEGER PRIMARY KEY AUTOINCREMENT,
        name        TEXT    NOT NULL,
        category    TEXT    NOT NULL,
        price       INTEGER NOT NULL,
        image       TEXT    NOT NULL DEFAULT '',
        description TEXT    NOT NULL DEFAULT '',
        badge       TEXT,
        group_ids   TEXT    NOT NULL DEFAULT '[]',
        active      INTEGER NOT NULL DEFAULT 1,
        sort        INTEGER NOT NULL
      );
    `);
    const group = db.prepare('INSERT INTO option_groups (id, name, type, max, choices, sort) VALUES (?, ?, ?, ?, ?, ?)');
    SEED_OPTION_GROUPS.forEach((g, i) => group.run(g.id, g.name, g.type, g.max ?? null, JSON.stringify(g.choices), i));
    const menu = db.prepare(`
      INSERT INTO menus (id, name, category, price, image, description, badge, group_ids, sort)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    SEED_MENUS.forEach((m, i) =>
      menu.run(m.id, m.name, m.category, m.price, m.image, m.description, m.badge ?? null, JSON.stringify(m.groupIds), i),
    );
  },

  // 3: sales reports read orders by business day.
  (db) => {
    db.exec('CREATE INDEX orders_by_date ON orders (business_date, shop_id)');
  },

  // 4: online payment. A checkout is a priced cart being paid; it becomes an order once paid.
  (db) => {
    db.exec(`
      ALTER TABLE orders ADD COLUMN payment_key TEXT;
      ALTER TABLE orders ADD COLUMN payment_method TEXT;
      ALTER TABLE orders ADD COLUMN paid_at TEXT;
      ALTER TABLE orders ADD COLUMN refunded_at TEXT;
      CREATE TABLE checkouts (
        id             TEXT    PRIMARY KEY,
        shop_id        TEXT    NOT NULL REFERENCES shops (id),
        customer_token TEXT    NOT NULL,
        type           TEXT    NOT NULL,
        memo           TEXT    NOT NULL,
        items          TEXT    NOT NULL,
        amount         INTEGER NOT NULL,
        order_name     TEXT    NOT NULL,
        status         TEXT    NOT NULL,
        order_id       INTEGER REFERENCES orders (id),
        created_at     TEXT    NOT NULL
      );
      CREATE INDEX checkouts_by_created ON checkouts (created_at);
    `);
  },
];

/** Opens (or creates) the database and brings its schema up to date. */
export function openDatabase(path: string): DatabaseSync {
  const db = new DatabaseSync(path);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000; PRAGMA foreign_keys = ON;');
  const { user_version: version } = db.prepare('PRAGMA user_version').get() as { user_version: number };
  for (let v = version; v < MIGRATIONS.length; v++) {
    db.exec('BEGIN');
    try {
      MIGRATIONS[v]?.(db);
      db.exec(`PRAGMA user_version = ${v + 1}`);
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  }
  return db;
}
