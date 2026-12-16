// The franchise's shops: details, opening hours, pause switch and each shop's staff PIN.
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { DEFAULT_SHOP_ID } from './db.ts';
import { HttpError } from './errors.ts';
import { TIME_ZONE } from './time.ts';
import type { Shop, ShopDto } from './types.ts';

const clockFormat = new Intl.DateTimeFormat('en-GB', { timeZone: TIME_ZONE, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

const SHOP_ID = /^[a-z0-9][a-z0-9-]{1,29}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
export const PIN = /^\d{4,12}$/;

interface ShopRow {
  id: string;
  name: string;
  address: string;
  phone: string;
  open_time: string;
  close_time: string;
  paused: number;
  active: number;
  pin_salt: string;
  pin_hash: string;
}

const toShop = (r: ShopRow): Shop => ({
  id: r.id,
  name: r.name,
  address: r.address,
  phone: r.phone,
  openTime: r.open_time,
  closeTime: r.close_time,
  paused: r.paused === 1,
  active: r.active === 1,
});

function hashPin(pin: string, salt: string): string {
  return scryptSync(pin, salt, 32).toString('base64');
}

/** True if "HH:MM" `now` is within the opening hours. Handles hours past midnight. */
export function withinHours(now: string, open: string, close: string): boolean {
  if (open === close) return true; // open all day
  return open < close ? now >= open && now < close : now >= open || now < close;
}

/** Checks a text field from a request. */
function text(value: unknown, label: string, max: number, required: boolean): string {
  if (value === undefined && !required) return '';
  if (typeof value !== 'string') throw new HttpError(400, `${label} 형식이 올바르지 않습니다.`);
  const v = value.trim();
  if (required && !v) throw new HttpError(400, `${label}을(를) 입력해 주세요.`);
  if ([...v].length > max) throw new HttpError(400, `${label}은(는) ${max}자까지 쓸 수 있습니다.`);
  return v;
}

function time(value: unknown, label: string): string {
  if (typeof value !== 'string' || !TIME.test(value)) throw new HttpError(400, `${label}은(는) 00:00 형식으로 입력해 주세요.`);
  return value;
}

function pin(value: unknown): string {
  if (typeof value !== 'string' || !PIN.test(value)) throw new HttpError(400, 'PIN은 숫자 4~12자리여야 합니다.');
  return value;
}

function flag(value: unknown, label: string): boolean {
  if (typeof value !== 'boolean') throw new HttpError(400, `${label} 값은 true 또는 false여야 합니다.`);
  return value;
}

export type Shops = ReturnType<typeof createShops>;

export function createShops(db: DatabaseSync, now: () => Date) {
  const sql = {
    all: db.prepare('SELECT * FROM shops ORDER BY created_at, id'),
    insert: db.prepare(`
      INSERT INTO shops (id, name, address, phone, open_time, close_time, pin_salt, pin_hash, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`),
    update: db.prepare(`
      UPDATE shops SET name = ?, address = ?, phone = ?, open_time = ?, close_time = ?, paused = ?, active = ?
      WHERE id = ?`),
    setPin: db.prepare('UPDATE shops SET pin_salt = ?, pin_hash = ? WHERE id = ?'),
    pin: db.prepare('SELECT pin_salt, pin_hash FROM shops WHERE id = ?'),
  };

  /** All shops, kept in memory (a franchise has tens or hundreds, not millions). */
  const shops = new Map<string, Shop>();
  for (const row of sql.all.all() as unknown as ShopRow[]) shops.set(row.id, toShop(row));

  function save(s: Shop): void {
    sql.update.run(s.name, s.address, s.phone, s.openTime, s.closeTime, s.paused ? 1 : 0, s.active ? 1 : 0, s.id);
    shops.set(s.id, s);
  }

  function setPin(id: string, value: string): void {
    const salt = randomBytes(16).toString('base64');
    sql.setPin.run(salt, hashPin(value, salt), id);
  }

  function find(id: unknown): Shop {
    const shop = typeof id === 'string' ? shops.get(id) : undefined;
    if (!shop) throw new HttpError(404, `없는 매장입니다: ${String(id)}`);
    return shop;
  }

  function toDto(s: Shop): ShopDto {
    let notice = '';
    if (!s.active) notice = '운영하지 않는 매장입니다.';
    else if (s.paused) notice = '지금은 주문이 많아 잠시 주문을 받지 않아요.';
    else if (!withinHours(clockFormat.format(now()), s.openTime, s.closeTime)) {
      notice = `영업시간(${s.openTime}~${s.closeTime})이 아니에요.`;
    }
    return { ...s, ordering: notice === '', notice };
  }

  return {
    /** Customers and staff login: active shops only. HQ: all of them. */
    list(includeInactive = false): ShopDto[] {
      return [...shops.values()].filter((s) => includeInactive || s.active).map(toDto);
    },

    get(id: unknown): ShopDto {
      return toDto(find(id));
    },

    name(id: string): string {
      return shops.get(id)?.name ?? id;
    },

    /** The shop if it takes orders now, otherwise 409 with the reason. */
    requireOrdering(id: unknown): Shop {
      if (id === undefined) throw new HttpError(400, '주문할 매장을 골라 주세요.');
      const dto = toDto(find(id));
      if (!dto.ordering) throw new HttpError(409, `${dto.name}: ${dto.notice}`);
      return find(id);
    },

    /** HQ adds a shop. `body` is the raw request body. */
    create(body: unknown): ShopDto {
      const b = (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>;
      if (typeof b.id !== 'string' || !SHOP_ID.test(b.id)) {
        throw new HttpError(400, '매장 코드는 영문 소문자·숫자·- 로 2~30자여야 합니다. 예) gangnam');
      }
      if (shops.has(b.id)) throw new HttpError(409, `이미 있는 매장 코드입니다: ${b.id}`);
      const shop: Shop = {
        id: b.id,
        name: text(b.name, '매장 이름', 30, true),
        address: text(b.address, '주소', 100, false),
        phone: text(b.phone, '전화번호', 20, false),
        openTime: b.openTime === undefined ? '08:00' : time(b.openTime, '여는 시간'),
        closeTime: b.closeTime === undefined ? '22:00' : time(b.closeTime, '닫는 시간'),
        paused: false,
        active: true,
      };
      const p = pin(b.pin);
      const salt = randomBytes(16).toString('base64');
      sql.insert.run(shop.id, shop.name, shop.address, shop.phone, shop.openTime, shop.closeTime, salt, hashPin(p, salt), now().toISOString());
      shops.set(shop.id, shop);
      return toDto(shop);
    },

    /** HQ changes a shop's details, hours, active flag or PIN. Fields left out stay as they are. */
    update(id: string, body: unknown): ShopDto {
      const old = find(id);
      const b = (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>;
      const shop: Shop = {
        ...old,
        name: b.name === undefined ? old.name : text(b.name, '매장 이름', 30, true),
        address: b.address === undefined ? old.address : text(b.address, '주소', 100, false),
        phone: b.phone === undefined ? old.phone : text(b.phone, '전화번호', 20, false),
        openTime: b.openTime === undefined ? old.openTime : time(b.openTime, '여는 시간'),
        closeTime: b.closeTime === undefined ? old.closeTime : time(b.closeTime, '닫는 시간'),
        active: b.active === undefined ? old.active : flag(b.active, 'active'),
      };
      const newPin = b.pin === undefined ? undefined : pin(b.pin);
      save(shop);
      if (newPin !== undefined) setPin(id, newPin);
      return toDto(shop);
    },

    /** Staff pause or resume taking orders at their shop. */
    setPaused(id: string, paused: unknown): ShopDto {
      const shop = { ...find(id), paused: flag(paused, 'paused') };
      save(shop);
      return toDto(shop);
    },

    /** Checks a shop's staff PIN in constant time. A shop without a PIN accepts none. */
    verifyPin(id: unknown, given: unknown): boolean {
      if (typeof id !== 'string' || typeof given !== 'string') return false;
      const row = sql.pin.get(id) as { pin_salt: string; pin_hash: string } | undefined;
      if (!row || !row.pin_hash) {
        hashPin(given, 'no-shop'); // same work either way, so timing does not reveal shop codes
        return false;
      }
      return timingSafeEqual(Buffer.from(hashPin(given, row.pin_salt), 'base64'), Buffer.from(row.pin_hash, 'base64'));
    },

    /**
     * First start: creates shop "main" (본점) with this PIN, so a new install works at once.
     * Also gives "main" a PIN if an upgraded single-shop database left it without one.
     * `defaultPin` is called only then. Returns true if it set a PIN.
     */
    ensureDefault(defaultPin: () => string): boolean {
      if (shops.size === 0) {
        this.create({ id: DEFAULT_SHOP_ID, name: '본점', pin: defaultPin() });
        return true;
      }
      const row = sql.pin.get(DEFAULT_SHOP_ID) as { pin_hash: string } | undefined;
      if (row && !row.pin_hash) {
        setPin(DEFAULT_SHOP_ID, pin(defaultPin()));
        return true;
      }
      return false;
    },
  };
}
