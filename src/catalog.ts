// The franchise menu and its option groups, as HQ edits them. Every shop sells this menu;
// shops only mark items sold out (see store.ts).
import { randomBytes } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { HttpError } from './errors.ts';
import type { AdminMenu, Badge, Catalog, Menu, OptionChoice, OptionGroup } from './types.ts';

export const MAX_PRICE = 1_000_000;
const MAX_CHOICES = 20;
const CHOICE_ID = /^[A-Za-z0-9_-]{1,20}$/;
const BADGES: ReadonlySet<string> = new Set<Badge>(['NEW', 'BEST']);

interface MenuRow {
  id: number;
  name: string;
  category: string;
  price: number;
  image: string;
  description: string;
  badge: Badge | null;
  group_ids: string;
  active: number;
}

interface GroupRow {
  id: string;
  name: string;
  type: 'single' | 'multi';
  max: number | null;
  choices: string;
}

const record = (body: unknown): Record<string, unknown> =>
  typeof body === 'object' && body !== null && !Array.isArray(body) ? (body as Record<string, unknown>) : {};

function text(value: unknown, label: string, max: number, required: boolean): string {
  if (value === undefined && !required) return '';
  if (typeof value !== 'string') throw new HttpError(400, `${label} 형식이 올바르지 않습니다.`);
  const v = value.replace(/[\u0000-\u001f\u007f]/g, ' ').trim();
  if (required && !v) throw new HttpError(400, `${label}을(를) 입력해 주세요.`);
  if ([...v].length > max) throw new HttpError(400, `${label}은(는) ${max}자까지 쓸 수 있습니다.`);
  return v;
}

function price(value: unknown, label: string): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0 || value > MAX_PRICE) {
    throw new HttpError(400, `${label}은(는) 0~${MAX_PRICE.toLocaleString('ko-KR')}원 사이의 정수로 입력해 주세요.`);
  }
  return value;
}

export type CatalogStore = ReturnType<typeof createCatalog>;

export function createCatalog(db: DatabaseSync) {
  const sql = {
    menus: db.prepare('SELECT * FROM menus ORDER BY sort, id'),
    groups: db.prepare('SELECT * FROM option_groups ORDER BY sort, id'),
    insertMenu: db.prepare(`
      INSERT INTO menus (name, category, price, image, description, badge, group_ids, active, sort)
      VALUES (?, ?, ?, '', ?, ?, ?, ?, (SELECT COALESCE(MAX(sort), -1) + 1 FROM menus))
      RETURNING id`),
    updateMenu: db.prepare(`
      UPDATE menus SET name = ?, category = ?, price = ?, description = ?, badge = ?, group_ids = ?, active = ?
      WHERE id = ?`),
    setImage: db.prepare('UPDATE menus SET image = ? WHERE id = ?'),
    setMenuSort: db.prepare('UPDATE menus SET sort = ? WHERE id = ?'),
    insertGroup: db.prepare(`
      INSERT INTO option_groups (id, name, type, max, choices, sort)
      VALUES (?, ?, ?, ?, ?, (SELECT COALESCE(MAX(sort), -1) + 1 FROM option_groups))`),
    updateGroup: db.prepare('UPDATE option_groups SET name = ?, type = ?, max = ?, choices = ? WHERE id = ?'),
    deleteGroup: db.prepare('DELETE FROM option_groups WHERE id = ?'),
  };

  // Kept in memory: read on every order, changed only by HQ.
  let menus: AdminMenu[] = [];
  let groups: OptionGroup[] = [];

  function reload(): void {
    groups = (sql.groups.all() as unknown as GroupRow[]).map((r) => ({
      id: r.id,
      name: r.name,
      type: r.type,
      ...(r.max === null ? {} : { max: r.max }),
      choices: JSON.parse(r.choices) as OptionChoice[],
    }));
    menus = (sql.menus.all() as unknown as MenuRow[]).map((r) => ({
      id: r.id,
      name: r.name,
      category: r.category,
      price: r.price,
      image: r.image,
      description: r.description,
      ...(r.badge ? { badge: r.badge } : {}),
      groupIds: JSON.parse(r.group_ids) as string[],
      active: r.active === 1,
    }));
  }
  reload();

  function findMenu(id: number): AdminMenu {
    const m = menus.find((x) => x.id === id);
    if (!m) throw new HttpError(404, `없는 메뉴입니다: ${id}`);
    return m;
  }

  function findGroup(id: string): OptionGroup {
    const g = groups.find((x) => x.id === id);
    if (!g) throw new HttpError(404, `없는 옵션 그룹입니다: ${id}`);
    return g;
  }

  /** A menu as customers and orders see it: option groups filled in. */
  function expand({ groupIds, active: _, ...m }: AdminMenu): Omit<Menu, 'available'> {
    return { ...m, options: groupIds.flatMap((id) => groups.filter((g) => g.id === id)) };
  }

  /** Checks the editable fields of a menu. `old` gives the values for fields left out. */
  function menuFields(body: unknown, old?: AdminMenu) {
    const b = record(body);
    const pick = <T>(key: string, check: (v: unknown) => T, fallback: T): T =>
      b[key] === undefined && old ? fallback : check(b[key]);

    const groupIds = pick(
      'groupIds',
      (v) => {
        if (v === undefined) return [];
        if (!Array.isArray(v) || !v.every((x) => typeof x === 'string')) {
          throw new HttpError(400, '옵션 그룹 목록 형식이 올바르지 않습니다.');
        }
        const ids = v as string[];
        if (new Set(ids).size !== ids.length) throw new HttpError(400, '같은 옵션 그룹이 두 번 들어 있습니다.');
        ids.forEach(findGroup);
        return ids;
      },
      old?.groupIds ?? [],
    );
    const badge = pick(
      'badge',
      (v) => {
        if (v === null || v === '' || v === undefined) return undefined;
        if (typeof v !== 'string' || !BADGES.has(v)) throw new HttpError(400, '배지는 NEW, BEST 또는 없음이어야 합니다.');
        return v as Badge;
      },
      old?.badge,
    );
    return {
      name: pick('name', (v) => text(v, '메뉴 이름', 30, true), old?.name ?? ''),
      category: pick('category', (v) => text(v, '분류', 20, true), old?.category ?? ''),
      price: pick('price', (v) => price(v, '가격'), old?.price ?? 0),
      description: pick('description', (v) => text(v, '설명', 100, false), old?.description ?? ''),
      badge,
      groupIds,
      active: pick(
        'active',
        (v) => {
          if (v === undefined) return true;
          if (typeof v !== 'boolean') throw new HttpError(400, 'active 값은 true 또는 false여야 합니다.');
          return v;
        },
        old?.active ?? true,
      ),
    };
  }

  /** Checks an option group from a request. Choices keep their ids, so carts still match. */
  function groupFields(body: unknown): Omit<OptionGroup, 'id'> {
    const b = record(body);
    const name = text(b.name, '옵션 그룹 이름', 20, true);
    if (b.type !== 'single' && b.type !== 'multi') throw new HttpError(400, '선택 방식은 single 또는 multi여야 합니다.');
    if (!Array.isArray(b.choices) || b.choices.length === 0 || b.choices.length > MAX_CHOICES) {
      throw new HttpError(400, `선택지는 1~${MAX_CHOICES}개여야 합니다.`);
    }
    const raws: unknown[] = b.choices;
    const used = new Set<string>();
    const choices = raws.map((raw, i): OptionChoice => {
      const c = record(raw);
      let id: string;
      if (c.id === undefined || c.id === '') {
        let n = i + 1;
        while (used.has(`c${n}`) || raws.some((x) => record(x).id === `c${n}`)) n++;
        id = `c${n}`;
      } else if (typeof c.id === 'string' && CHOICE_ID.test(c.id)) {
        id = c.id;
      } else {
        throw new HttpError(400, `선택지 코드가 올바르지 않습니다: ${String(c.id)}`);
      }
      if (used.has(id)) throw new HttpError(400, `같은 선택지 코드가 두 번 있습니다: ${id}`);
      used.add(id);
      return { id, name: text(c.name, '선택지 이름', 20, true), price: price(c.price, `${String(c.name)} 추가 금액`) };
    });
    let max: number | undefined;
    if (b.type === 'multi' && b.max !== undefined && b.max !== null && b.max !== '') {
      if (typeof b.max !== 'number' || !Number.isInteger(b.max) || b.max < 1 || b.max > choices.length) {
        throw new HttpError(400, `최대 선택 개수는 1~${choices.length}개여야 합니다.`);
      }
      max = b.max;
    }
    return { name, type: b.type, ...(max === undefined ? {} : { max }), choices };
  }

  return {
    /** Menus on sale, with option groups filled in, in menu order. */
    onSale(): Omit<Menu, 'available'>[] {
      return menus.filter((m) => m.active).map(expand);
    },

    /** A menu that can be ordered, or undefined if it does not exist or is discontinued. */
    orderable(id: number): Omit<Menu, 'available'> | undefined {
      const m = menus.find((x) => x.id === id && x.active);
      return m && expand(m);
    },

    exists(id: number): boolean {
      return menus.some((m) => m.id === id);
    },

    /** Everything, for the HQ screen. */
    admin(): Catalog {
      return { menus: menus.map((m) => ({ ...m, groupIds: [...m.groupIds] })), groups: structuredClone(groups) };
    },

    createMenu(body: unknown): AdminMenu {
      const f = menuFields(body);
      const row = sql.insertMenu.get(
        f.name, f.category, f.price, f.description, f.badge ?? null, JSON.stringify(f.groupIds), f.active ? 1 : 0,
      ) as { id: number };
      reload();
      return findMenu(row.id);
    },

    /** Changes a menu; fields left out stay. Past orders keep the name and price they had. */
    updateMenu(id: number, body: unknown): AdminMenu {
      const old = findMenu(id);
      const f = menuFields(body, old);
      sql.updateMenu.run(
        f.name, f.category, f.price, f.description, f.badge ?? null, JSON.stringify(f.groupIds), f.active ? 1 : 0, id,
      );
      reload();
      return findMenu(id);
    },

    /** Moves a menu one place up (-1) or down (+1) in the menu order. */
    moveMenu(id: number, direction: unknown): AdminMenu[] {
      if (direction !== -1 && direction !== 1) throw new HttpError(400, 'direction은 -1 또는 1이어야 합니다.');
      const order = menus.map((m) => m.id);
      const at = order.indexOf(findMenu(id).id);
      const to = at + direction;
      if (to >= 0 && to < order.length) {
        [order[at], order[to]] = [order[to] as number, order[at] as number];
        db.exec('BEGIN');
        order.forEach((menuId, sort) => sql.setMenuSort.run(sort, menuId));
        db.exec('COMMIT');
        reload();
      }
      return this.admin().menus;
    },

    /** Sets a menu's photo URL; returns the old one, so the caller can delete an uploaded file. */
    setImage(id: number, url: string): { menu: AdminMenu; old: string } {
      const old = findMenu(id).image;
      sql.setImage.run(url, id);
      reload();
      return { menu: findMenu(id), old };
    },

    createGroup(body: unknown): OptionGroup {
      const g = groupFields(body);
      const id = `g-${randomBytes(4).toString('hex')}`;
      sql.insertGroup.run(id, g.name, g.type, g.max ?? null, JSON.stringify(g.choices));
      reload();
      return findGroup(id);
    },

    /** Changes an option group: every menu that uses it changes with it. */
    updateGroup(id: string, body: unknown): OptionGroup {
      findGroup(id);
      const g = groupFields(body);
      sql.updateGroup.run(g.name, g.type, g.max ?? null, JSON.stringify(g.choices), id);
      reload();
      return findGroup(id);
    },

    /** Deletes an option group no menu uses. */
    deleteGroup(id: string): void {
      findGroup(id);
      const users = menus.filter((m) => m.groupIds.includes(id));
      if (users.length) {
        throw new HttpError(409, `이 옵션을 쓰는 메뉴가 있어 지울 수 없습니다: ${users.map((m) => m.name).join(', ')}`);
      }
      sql.deleteGroup.run(id);
      reload();
    },
  };
}
