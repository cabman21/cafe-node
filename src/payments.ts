// Online payment through Toss Payments (토스페이먼츠) payment widget.
//
// The customer pays in the Toss widget on /checkout.html. Toss then sends the browser back
// with a paymentKey; the server checks the amount and asks Toss to confirm (승인). Money is
// only taken at that confirm step, so nothing is charged for an order the server refuses.
// Docs: https://docs.tosspayments.com/guides/v2/payment-widget/integration
import { HttpError } from './errors.ts';

/** A confirmed payment, as the store keeps it. */
export interface Payment {
  paymentKey: string;
  /** "카드", "간편결제", "계좌이체" … as Toss names it. */
  method: string;
  amount: number;
  /** "DONE" when paid. Anything else (e.g. a virtual account waiting for deposit) is not paid yet. */
  status: string;
  approvedAt: string;
}

/** What the app needs from a payment company. Tests use a fake one. */
export interface PaymentGateway {
  /** For the browser SDK. Never the secret key. */
  clientKey: string;
  /** Confirms (승인) a payment the customer authorized. Safe to call again for the same orderId. */
  confirm(request: { paymentKey: string; orderId: string; amount: number }): Promise<Payment>;
  /** Refunds the whole payment. Safe to call again with the same `requestId`. */
  cancel(paymentKey: string, reason: string, requestId: string): Promise<void>;
}

/** The payment company refused or failed; `message` is shown to the customer. */
export class PaymentError extends HttpError {
  readonly code: string;
  constructor(status: number, code: string, message: string) {
    super(status, message);
    this.code = code;
  }
}

const API = 'https://api.tosspayments.com/v1/payments';
/** Widget keys: test_gck / live_gck and test_gsk / live_gsk. */
const CLIENT_KEY = /^(test|live)_gck_[A-Za-z0-9_]+$/;
const SECRET_KEY = /^(test|live)_gsk_[A-Za-z0-9_]+$/;

/** Checks the key pair from the environment; throws with a reason to show at startup. */
export function checkTossKeys(clientKey: string, secretKey: string): void {
  if (!CLIENT_KEY.test(clientKey)) throw new Error('TOSS_CLIENT_KEY는 결제위젯 클라이언트 키(test_gck_… 또는 live_gck_…)여야 합니다.');
  if (!SECRET_KEY.test(secretKey)) throw new Error('TOSS_SECRET_KEY는 결제위젯 시크릿 키(test_gsk_… 또는 live_gsk_…)여야 합니다.');
  if (clientKey.slice(0, 4) !== secretKey.slice(0, 4)) {
    throw new Error('TOSS_CLIENT_KEY와 TOSS_SECRET_KEY는 둘 다 테스트 키이거나 둘 다 운영 키여야 합니다.');
  }
}

export const isTestKey = (clientKey: string): boolean => clientKey.startsWith('test_');

export function createTossGateway({
  clientKey,
  secretKey,
  fetch: send = globalThis.fetch,
  timeoutMs = 20_000,
}: {
  clientKey: string;
  secretKey: string;
  fetch?: typeof globalThis.fetch;
  timeoutMs?: number;
}): PaymentGateway {
  checkTossKeys(clientKey, secretKey);
  const auth = `Basic ${Buffer.from(`${secretKey}:`).toString('base64')}`;

  /**
   * POST to Toss. The Idempotency-Key makes a retry (after a timeout, a crash, a double
   * click) return the first result instead of paying or refunding twice.
   */
  async function post(path: string, body: unknown, idempotencyKey: string): Promise<Record<string, unknown>> {
    let res: Response;
    try {
      res = await send(`${API}${path}`, {
        method: 'POST',
        headers: { Authorization: auth, 'Content-Type': 'application/json', 'Idempotency-Key': idempotencyKey },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch {
      throw new PaymentError(502, 'NETWORK', '결제 회사와 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.');
    }
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      const code = typeof data.code === 'string' ? data.code : 'UNKNOWN';
      const message = typeof data.message === 'string' ? data.message : '결제를 처리하지 못했습니다.';
      // Toss's own message is written for customers (e.g. "카드 한도 초과"). 4xx: the request
      // or the card was refused; 5xx: Toss had a problem.
      throw new PaymentError(res.status >= 500 ? 502 : 400, code, message);
    }
    return data;
  }

  return {
    clientKey,

    async confirm({ paymentKey, orderId, amount }) {
      const p = await post('/confirm', { paymentKey, orderId, amount }, `confirm-${orderId}`);
      return {
        paymentKey: String(p.paymentKey ?? paymentKey),
        method: typeof p.method === 'string' ? p.method : '',
        amount: Number(p.totalAmount),
        status: String(p.status),
        approvedAt: typeof p.approvedAt === 'string' ? p.approvedAt : new Date().toISOString(),
      };
    },

    async cancel(paymentKey, reason, requestId) {
      try {
        await post(`/${encodeURIComponent(paymentKey)}/cancel`, { cancelReason: reason }, requestId);
      } catch (e) {
        // Refunded before (e.g. the server stopped before saving it): the goal is reached.
        if (e instanceof PaymentError && e.code === 'ALREADY_CANCELED_PAYMENT') return;
        throw e;
      }
    },
  };
}
