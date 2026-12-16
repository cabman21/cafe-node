"use client";
// Staff screens of one shop: the signed-in session, the live order stream (new orders beep and
// flash), and the header's connection state, notifications, sound and pause switches.
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { PiBellSimpleRingingDuotone, PiChartLineUpDuotone, PiClipboardTextDuotone, PiListMagnifyingGlassDuotone, PiProhibitDuotone, PiSpeakerHighDuotone, PiSpeakerSlashDuotone } from "react-icons/pi";
import { ActionIcon, Alert, Badge, Button, Popover, Text, Title } from "rizzui";
import type { OrderDto, ShopDto } from "@shared/types.ts";
import { StaffContext, type StaffEvent } from "@/components/staff/context";
import HydrogenLayout, { type MenuItem } from "@/layouts/hydrogen";
import { useConfirm } from "@/layouts/views";
import { get, send, whenSignedOut } from "@/lib/api";
import cn from "@/lib/cn";
import { pickupNo, time, won } from "@/lib/format";
import { fail, notify, success } from "@/lib/notify";
import { ACTIVE } from "@/lib/orders";

const SOUND_KEY = "staffSound";

/** Two short beeps (no sound file needed). */
function beep(ctx: AudioContext) {
  [0, 0.25].forEach((at) => {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.value = 880;
    g.gain.setValueAtTime(0.25, ctx.currentTime + at);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + at + 0.2);
    o.connect(g).connect(ctx.destination);
    o.start(ctx.currentTime + at);
    o.stop(ctx.currentTime + at + 0.2);
  });
}

function Notifications({ events, seen, onOpen }: { events: StaffEvent[]; seen: number; onOpen: () => void }) {
  const unread = events.filter((e) => e.at.getTime() > seen).length;
  return (
    <Popover placement="bottom-end">
      <Popover.Trigger>
        <ActionIcon variant="text" aria-label={`알림${unread ? ` ${unread}개` : ""}`} className="relative h-[34px] w-[34px] shadow backdrop-blur-md md:h-9 md:w-9" onClick={onOpen}>
          <PiBellSimpleRingingDuotone className="h-[18px] w-auto" />
          {unread > 0 && <Badge renderAsDot color="warning" enableOutlineRing className="absolute right-2.5 top-2.5 -translate-y-1/3 translate-x-1/2" />}
        </ActionIcon>
      </Popover.Trigger>
      <Popover.Content className="z-[9999] px-0 pb-4 pe-6 pt-5 [&>svg]:hidden sm:[&>svg]:inline-flex">
        <div className="w-[300px] text-left sm:w-[360px]">
          <div className="mb-3 flex items-center justify-between ps-6">
            <Title as="h5" className="font-semibold">
              알림
            </Title>
            <Text className="text-xs text-gray-500">오늘 들어온 순서</Text>
          </div>
          <div className="custom-scrollbar max-h-[406px] overflow-y-auto">
            {events.length === 0 ? (
              <Text className="px-6 py-8 text-center text-gray-500">새 알림이 없어요.</Text>
            ) : (
              <div className="grid grid-cols-1 ps-4">
                {events.map((e) => (
                  <div key={e.id} className="group grid cursor-default grid-cols-[auto_minmax(0,1fr)] gap-3 rounded-md px-2 py-2 pe-3 transition-colors hover:bg-gray-100">
                    <span className={cn("flex h-9 w-9 items-center justify-center rounded bg-gray-100/70 p-1 [&>svg]:h-auto [&>svg]:w-5", e.kind === "new" ? "text-primary" : "text-red")}>
                      {e.kind === "new" ? <PiClipboardTextDuotone /> : <PiProhibitDuotone />}
                    </span>
                    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center">
                      <div className="w-full">
                        <Text className="mb-0.5 w-11/12 truncate text-sm font-semibold text-gray-900">
                          {e.kind === "new" ? "새 주문" : "주문 취소"} {pickupNo(e.order.number)} · {won(e.order.totalPrice)}
                        </Text>
                        <Text className="truncate text-xs text-gray-500">
                          {time(e.at.toISOString())} · {e.order.items.map((i) => `${i.menuName} ${i.quantity}`).join(", ")}
                        </Text>
                      </div>
                      {e.at.getTime() > seen && <Badge renderAsDot size="lg" color="primary" className="scale-90" />}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </Popover.Content>
    </Popover>
  );
}

export default function StaffLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const confirm = useConfirm();
  const [shop, setShop] = useState<ShopDto>();
  const [orders, setOrders] = useState<Map<number, OrderDto>>(new Map());
  const [fresh, setFresh] = useState<Set<number>>(new Set());
  const [events, setEvents] = useState<StaffEvent[]>([]);
  const [seen, setSeen] = useState(Date.now());
  const [changes, setChanges] = useState(0);
  const [live, setLive] = useState(false);
  const [sound, setSound] = useState(false);
  const audio = useRef<AudioContext>();
  const ordersRef = useRef(orders);
  ordersRef.current = orders;
  const soundRef = useRef(sound);
  soundRef.current = sound;

  useEffect(() => {
    whenSignedOut(() => router.replace("/staff/login"));
    get<ShopDto>("/api/staff/session").then(setShop, () => router.replace("/staff/login"));
    setSound(localStorage.getItem(SOUND_KEY) === "on");
  }, [router]);

  const reload = useCallback(async () => {
    try {
      const list = await get<OrderDto[]>("/api/staff/orders", "주문을 불러오지 못했습니다.");
      setOrders(new Map(list.map((o) => [o.id, o])));
    } catch (e) {
      fail(e, "주문을 불러오지 못했습니다.");
    }
  }, []);

  // The live stream of this shop's orders.
  useEffect(() => {
    if (!shop) return;
    let closed = false;
    const es = new EventSource("/api/staff/orders/stream");
    es.addEventListener("connected", () => {
      setLive(true);
      void reload();
    });
    es.onerror = () => !closed && setLive(false);
    const note = (order: OrderDto, kind: StaffEvent["kind"]) =>
      setEvents((list) => [{ id: `${order.id}-${kind}`, at: new Date(), order, kind }, ...list.filter((x) => x.id !== `${order.id}-${kind}`)].slice(0, 30));
    es.addEventListener("order-created", (e) => {
      const o = JSON.parse((e as MessageEvent<string>).data) as OrderDto;
      setOrders((m) => new Map(m).set(o.id, o));
      setFresh((s) => new Set(s).add(o.id));
      setTimeout(() => setFresh((s) => (s.delete(o.id), new Set(s))), 4000);
      setChanges((n) => n + 1);
      note(o, "new");
      notify(`새 주문 ${pickupNo(o.number)} · ${won(o.totalPrice)}`);
      if (soundRef.current && audio.current) beep(audio.current);
    });
    es.addEventListener("order-updated", (e) => {
      const o = JSON.parse((e as MessageEvent<string>).data) as OrderDto;
      const before = ordersRef.current.get(o.id);
      setOrders((m) => {
        const next = new Map(m);
        if (ACTIVE.has(o.status)) next.set(o.id, o);
        else next.delete(o.id);
        return next;
      });
      setChanges((n) => n + 1);
      // Canceled by the customer: staff must know (maybe already making it).
      if (o.status === "CANCELED" && before && before.status !== "CANCELED") {
        note(o, "canceled");
        notify(`주문 ${pickupNo(o.number)}이(가) 취소되었어요.`);
      }
    });
    return () => {
      closed = true;
      es.close();
    };
  }, [shop?.id, reload]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!shop) return null;

  function toggleSound() {
    const on = !sound;
    if (on) {
      audio.current ??= new AudioContext();
      void audio.current.resume();
      beep(audio.current);
    }
    setSound(on);
    localStorage.setItem(SOUND_KEY, on ? "on" : "off");
  }

  async function togglePause() {
    const paused = !shop!.paused;
    if (paused && !(await confirm({ title: "주문을 잠시 멈출까요?", message: "다시 켤 때까지 손님이 이 매장에 주문할 수 없어요.", confirmText: "주문 멈추기", danger: true }))) return;
    try {
      const s = await send<ShopDto>("/api/staff/shop", "PATCH", { paused }, "바꾸지 못했습니다.");
      setShop(s);
      success(s.paused ? "주문을 멈췄어요." : "주문을 다시 받아요.");
    } catch (e) {
      fail(e, "바꾸지 못했습니다.");
    }
  }

  async function logout() {
    await fetch("/api/staff/logout", { method: "POST" }).catch(() => undefined);
    router.replace("/staff/login");
  }

  const waiting = [...orders.values()].filter((o) => o.status === "RECEIVED").length;
  const menu: MenuItem[] = [
    { name: "주문" },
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
    { name: "주문 내역", href: "/staff/orders", icon: <PiListMagnifyingGlassDuotone />, match: ["/staff/orders"] },
    { name: "매장" },
    { name: "품절 관리", href: "/staff/menus", icon: <PiProhibitDuotone /> },
    { name: "매출", href: "/staff/sales", icon: <PiChartLineUpDuotone /> },
  ];

  return (
    <StaffContext.Provider value={{ shop, setShop, orders, fresh, events, reload, changes }}>
      <HydrogenLayout
        area={shop.name}
        home="/staff"
        menu={menu}
        user={{ name: shop.name, sub: "매장 직원" }}
        onLogout={() => void logout()}
        headerItems={
          <>
            <Badge variant="flat" color={live ? "success" : "danger"} rounded="pill" className="hidden gap-1.5 sm:inline-flex">
              <span className={cn("h-1.5 w-1.5 rounded-full", live ? "bg-green" : "bg-red")} />
              {live ? "실시간 연결됨" : "연결 끊김"}
            </Badge>
            <ActionIcon variant="text" aria-label={sound ? "알림음 끄기" : "알림음 켜기"} aria-pressed={sound} className="h-[34px] w-[34px] shadow backdrop-blur-md md:h-9 md:w-9" onClick={toggleSound}>
              {sound ? <PiSpeakerHighDuotone className="h-[18px] w-auto text-primary" /> : <PiSpeakerSlashDuotone className="h-[18px] w-auto" />}
            </ActionIcon>
            <Notifications events={events} seen={seen} onOpen={() => setSeen(Date.now())} />
            <Button size="sm" variant={shop.paused ? "solid" : "flat"} color={shop.paused ? "danger" : "primary"} onClick={() => void togglePause()} className="whitespace-nowrap">
              {shop.paused ? "주문 멈춤" : "주문 받는 중"}
            </Button>
          </>
        }
      >
        {shop.paused && (
          <Alert color="danger" variant="flat" className="mb-5">
            <Text className="font-medium">주문을 멈춘 상태예요. 손님이 주문할 수 없어요. 오른쪽 위 버튼으로 다시 켜세요.</Text>
          </Alert>
        )}
        {!sound && (
          <Alert color="warning" variant="flat" className="mb-5">
            <Text>새 주문 알림음을 들으려면 위의 스피커 버튼을 한 번 눌러 주세요. (브라우저는 화면을 누른 뒤에만 소리를 낼 수 있어요)</Text>
          </Alert>
        )}
        {children}
      </HydrogenLayout>
    </StaffContext.Provider>
  );
}
