// Menu options and prices. Shared by the server (which decides the price of an order)
// and the browser (which shows the same price before ordering), so the two never disagree.
import type { Menu, OptionPicks, OrderOption } from './types.ts';

/** Choice id meaning "nothing extra" (e.g. 샷 추가: 추가 안 함). Not shown on orders. */
export const NONE = 'none';

/** A wrong option in a request. The server turns it into a 400 response. */
export class OptionError extends Error {}

export interface ResolvedOptions {
  options: OrderOption[];
  /** Menu price plus options, for one. */
  unitPrice: number;
}

/**
 * Checks the chosen options against the menu and prices them. `picks` is untrusted input.
 * A single-choice group left out gets its first (default) choice.
 */
export function resolveOptions(menu: Menu, picks: unknown = {}): ResolvedOptions {
  if (typeof picks !== 'object' || picks === null || Array.isArray(picks)) {
    throw new OptionError('옵션 형식이 올바르지 않습니다.');
  }
  const given = picks as Record<string, unknown>;
  for (const groupId of Object.keys(given)) {
    if (!menu.options.some((g) => g.id === groupId)) {
      throw new OptionError(`${menu.name}에는 없는 옵션입니다: ${groupId}`);
    }
  }

  const options: OrderOption[] = [];
  for (const group of menu.options) {
    const raw = given[group.id] ?? [];
    if (!Array.isArray(raw) || !raw.every((c) => typeof c === 'string')) {
      throw new OptionError(`${group.name} 옵션 형식이 올바르지 않습니다.`);
    }
    let ids = raw as string[];
    if (group.type === 'single') {
      const first = group.choices[0];
      if (ids.length === 0 && first) ids = [first.id];
      if (ids.length !== 1) throw new OptionError(`${group.name}은(는) 하나만 고를 수 있습니다.`);
    } else {
      if (new Set(ids).size !== ids.length) throw new OptionError(`${group.name}에 같은 항목이 두 번 있습니다.`);
      if (group.max !== undefined && ids.length > group.max) {
        throw new OptionError(`${group.name}은(는) ${group.max}개까지 고를 수 있습니다.`);
      }
    }
    for (const id of ids) {
      const choice = group.choices.find((c) => c.id === id);
      if (!choice) throw new OptionError(`${menu.name}의 ${group.name}에 없는 항목입니다: ${id}`);
      if (choice.id !== NONE) options.push({ group: group.name, choice: choice.name, price: choice.price });
    }
  }
  return { options, unitPrice: menu.price + options.reduce((sum, o) => sum + o.price, 0) };
}

/** "ICE · 라지 · 1샷 추가" */
export const optionText = (options: readonly OrderOption[]): string => options.map((o) => o.choice).join(' · ');
