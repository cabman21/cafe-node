"use client";
// Staff console: signed-in check, the shop's live order stream, and the template layout with
// the staff menu. Header: pause switch, alert sound, connection state.
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { PiBellRingingDuotone, PiBellSlashDuotone, PiChartLineUpDuotone, PiClipboardTextDuotone, PiProhibitDuotone } from "react-icons/pi";
import { ActionIcon, Alert, Badge, Button, Loader, Text } from "rizzui";
import type { OrderDto, OrderEvent, OrderStatus, ShopDto } from "@shared/types.ts";
import { StaffContext } from "@/components/staff-context";
import HydrogenLayout from "@/layouts/hydrogen";
import { useConfirm } from "@/layouts/views";
import { call, get, send, whenSignedOut } from "@/lib/api";
import { BRAND, pickupNo } from "@/lib/format";
import { fail, notify, success } from "@/lib/notify";

const ON_BOARD: OrderStatus[] = ["RECEIVED", "PREPARING", "READY"];

/** Two short beeps. Browsers allow sound only after the user clicked something on the page. */
function beep(ctx: AudioContext | null): void {
  if (!ctx) return;
  for (const delay of [0, 0.25]) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.value = 880;
    o.connect(g);
    g.connect(ctx.destination);
    g.gain.setValueAtTime(0.2, ctx.currentTime + delay);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + delay + 0.2);
    o.start(ctx.currentTime + delay);
    o.stop(ctx.currentTime + delay + 0.2);
  }
}

export default function StaffLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const confirm = useConfirm();
  const [shop, setShop] = useState<ShopDto>();
  const [orders, setOrders] = useState(new Map<number, OrderDto>());
  const [fresh, setFresh] = useState(new Set<number>());
  const [changes, setChanges] = useState(0);
  const [live, setLive] = useState(false);
  const [sound, setSound] = useState(false);
  const audio = useRef<AudioContext | null>(null);
  const ordersRef = useRef(orders);
  ordersRef.current = orders;

  const reload = useCallback(async () => {
    const list = await get<OrderDto[]>("/api/staff/orders", "주문을 불러오지 못했습니다.");
    setOrders(new Map(list.filter((o) => ON_BOARD.includes(o.status)).map((o) => [o.id, o])));
  }, []);

  // Session, then the live stream.
  useEffect(() => {
    whenSignedOut(() => router.replace("/staff/login"));
    let es: EventSource | undefined;
    let closed = false;
    get<ShopDto>("/api/staff/session")
      .then((s) => {
        if (closed) return;
        setShop(s);
        es = new EventSource("/api/staff/orders/stream");
        // Fired on every (re)connect: reload the board so nothing missed while offline is lost.
        es.addEventListener("connected", () => {
          setLive(true);
          reload().catch(() => {});
        });
        es.onerror = () => {
          setLive(false);
          // The session may have ended (a 401 closes the stream for good): check, and sign in again.
          if (es?.readyState === EventSource.CLOSED) void call("/api/staff/session").catch(() => {});
        };
        const on = (type: OrderEvent["type"], handle: (o: OrderDto) => void) =>
          es?.addEventListener(type, (e) => handle(JSON.parse((e as MessageEvent<string>).data) as OrderDto));
        const upsert = (o: OrderDto) =>
          setOrders((prev) => {
            const next = new Map(prev);
            if (ON_BOARD.includes(o.status)) next.set(o.id, o);
            else next.delete(o.id);
            return next;
          });
        on("order-created", (o) => {
          setChanges((n) => n + 1);
          setFresh((f) => new Set(f).add(o.id));
          setTimeout(() => setFresh((f) => { const n = new Set(f); n.delete(o.id); return n; }), 3000);
          upsert(o);
          beep(audio.current);
          notify(`🔔 새 주문 ${pickupNo(o.number)}`);
          document.title = `(새 주문) ${BRAND}`;
          setTimeout(() => (document.title = `${BRAND} 직원`), 4000);
        });
        on("order-updated", (o) => {
          setChanges((n) => n + 1);
          if (o.status === "CANCELED" && ordersRef.current.has(o.id)) notify(`주문 ${pickupNo(o.number)} 취소됨`);
          upsert(o);
        });
      })
      .catch(() => {});
    return () => {
      closed = true;
      es?.close();
    };
  }, [router, reload]);

  if (!shop) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader variant="spinner" size="xl" />
      </div>
    );
  }

  async function togglePause() {
    if (!shop) return;
    const paused = !shop.paused;
    if (paused && !(await confirm({ title: "주문 받기를 잠시 멈출까요?", message: "이미 들어온 주문은 그대로 처리할 수 있어요.", confirmText: "주문 중지", danger: true }))) return;
    try {
      const s = await send<ShopDto>("/api/staff/shop", "PATCH", { paused }, "바꾸지 못했습니다.");
      setShop(s);
      success(s.paused ? "주문 받기를 멈췄어요." : "다시 주문을 받아요.");
    } catch (e) {
      fail(e, "바꾸지 못했습니다.");
    }
  }

  const waiting = [...orders.values()].filter((o) => o.status === "RECEIVED").length;
  const headerItems = (
    <>
      <Badge variant="flat" color={live ? "success" : "warning"} rounded="pill" className="hidden sm:inline-flex" aria-live="polite">
        {live ? "● 실시간 연결됨" : "재연결 중…"}
      </Badge>
      <ActionIcon
        variant="text"
        aria-label={sound ? "알림음 켜짐" : "알림음 켜기"}
        title={sound ? "알림음 켜짐" : "알림음 켜기"}
        className="relative h-9 w-9 shadow backdrop-blur-md"
        onClick={() => {
          audio.current ??= new AudioContext();
          setSound(true);
          beep(audio.current);
        }}
      >
        {sound ? <PiBellRingingDuotone className="h-5 w-5 text-primary" /> : <PiBellSlashDuotone className="h-5 w-5" />}
      </ActionIcon>
      <Button size="sm" color={shop.paused ? "danger" : "primary"} variant={shop.paused ? "solid" : "flat"} onClick={() => void togglePause()}>
        {shop.paused ? "⏸ 주문 중지됨" : "● 주문 받는 중"}
      </Button>
    </>
  );

  return (
    <StaffContext.Provider value={{ shop, setShop, orders, fresh, reload, changes }}>
      <HydrogenLayout
        area={shop.name}
        home="/staff"
        menu={[
          { name: shop.name },
          {
            name: "주문 현황",
            href: "/staff",
            icon: <PiClipboardTextDuotone />,
            badge: waiting ? (
              <Badge size="sm" color="danger" rounded="pill">
                {waiting}
              </Badge>
            ) : undefined,
          },
          { name: "품절 관리", href: "/staff/menus", icon: <PiProhibitDuotone /> },
          { name: "매출", href: "/staff/sales", icon: <PiChartLineUpDuotone /> },
        ]}
        headerItems={headerItems}
        user={{ name: shop.name, sub: "매장 직원" }}
        onLogout={() => void fetch("/api/staff/logout", { method: "POST" }).then(() => router.replace("/staff/login"))}
      >
        {shop.paused && (
          <Alert color="danger" variant="flat" className="mb-5">
            <Text className="font-semibold">⏸ 주문 받기를 멈춘 상태입니다. 손님은 메뉴만 볼 수 있고 주문할 수 없어요.</Text>
          </Alert>
        )}
        {!sound && (
          <Alert color="warning" variant="flat" className="mb-5">
            <Text>
              새 주문 알림음을 들으려면 위의 🔔 버튼을 한 번 눌러 주세요. (브라우저는 화면을 누른 뒤에만 소리를 낼 수 있어요)
            </Text>
          </Alert>
        )}
        {children}
      </HydrogenLayout>
    </StaffContext.Provider>
  );
}
