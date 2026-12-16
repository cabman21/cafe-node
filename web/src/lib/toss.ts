// Toss Payments SDK v2 (payment widget), loaded on demand: only what the checkout page uses.
export interface TossWidgets {
  setAmount(amount: { currency: "KRW"; value: number }): Promise<void>;
  renderPaymentMethods(options: { selector: string; variantKey?: string }): Promise<unknown>;
  renderAgreement(options: { selector: string; variantKey?: string }): Promise<unknown>;
  requestPayment(request: { orderId: string; orderName: string; successUrl: string; failUrl: string }): Promise<void>;
}
type TossPaymentsFn = ((clientKey: string) => { widgets(options: { customerKey: string }): TossWidgets }) & { ANONYMOUS?: string };

declare global {
  interface Window {
    TossPayments?: TossPaymentsFn;
  }
}

/** The payment window was closed or canceled by the customer: not an error worth alarming them. */
export const CANCELED_CODES = new Set(["PAY_PROCESS_CANCELED", "USER_CANCEL"]);

let loading: Promise<TossPaymentsFn> | undefined;

export function loadToss(): Promise<TossPaymentsFn> {
  loading ??= new Promise((resolve, reject) => {
    if (window.TossPayments) return resolve(window.TossPayments);
    const s = document.createElement("script");
    s.src = "https://js.tosspayments.com/v2/standard";
    s.onload = () => (window.TossPayments ? resolve(window.TossPayments) : reject(new Error("결제 모듈을 불러오지 못했어요.")));
    s.onerror = () => {
      loading = undefined;
      reject(new Error("결제 모듈을 불러오지 못했어요. 인터넷 연결을 확인해 주세요."));
    };
    document.head.appendChild(s);
  });
  return loading;
}

export async function tossWidgets(clientKey: string): Promise<TossWidgets> {
  const TossPayments = await loadToss();
  return TossPayments(clientKey).widgets({ customerKey: TossPayments.ANONYMOUS ?? "ANONYMOUS" });
}
