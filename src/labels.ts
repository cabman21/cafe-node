// Korean labels shown on screens, in the CSV export and in error messages. Shared with the pages.
import type { OrderStatus, OrderType } from './types.ts';

/**
 * `satisfies Record<…, string>` makes the compiler check every value has a label:
 * add a status to OrderStatus and forget it here, and `npm run typecheck` fails.
 */
export const STATUS_LABEL = {
  RECEIVED: '접수',
  PREPARING: '제조중',
  READY: '픽업대기',
  COMPLETED: '완료',
  CANCELED: '취소',
} as const satisfies Record<OrderStatus, string>;

export const ORDER_TYPE_LABEL = { DINE_IN: '매장', TAKEOUT: '포장' } as const satisfies Record<OrderType, string>;
