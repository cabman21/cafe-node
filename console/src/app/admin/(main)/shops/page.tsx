"use client";
// HQ shops: add a shop, edit details, hours and staff PIN, open or close it, customer link and QR.
import { useCallback, useEffect, useState } from "react";
import { PiCopyBold, PiPencilSimpleBold, PiPlusBold, PiQrCodeBold } from "react-icons/pi";
import { Badge, Button, Input, Password, Switch, Text } from "rizzui";
import type { ShopDto } from "@shared/types.ts";
import ShopQr, { customerLink } from "@/components/shop-qr";
import { Empty, PageHeader } from "@/components/ui";
import { DrawerPanel, useConfirm, useDrawer, useModal } from "@/layouts/views";
import { get, send } from "@/lib/api";
import { fail, notify, success } from "@/lib/notify";

function stateOf(s: ShopDto): { label: string; color: "success" | "warning" | "secondary" } {
  if (!s.active) return { label: "운영 안 함", color: "secondary" };
  if (s.ordering) return { label: "주문 받는 중", color: "success" };
  return { label: s.paused ? "매장에서 일시중지" : "영업시간 아님", color: "warning" };
}

type Fields = { id: string; name: string; phone: string; address: string; openTime: string; closeTime: string; pin: string; active: boolean };

/** Add (no shop) or edit form, in the drawer. */
function ShopForm({ shop, onDone, onClose }: { shop?: ShopDto; onDone: () => void; onClose: () => void }) {
  const confirm = useConfirm();
  const [f, setF] = useState<Fields>({
    id: "",
    name: shop?.name ?? "",
    phone: shop?.phone ?? "",
    address: shop?.address ?? "",
    openTime: shop?.openTime ?? "08:00",
    closeTime: shop?.closeTime ?? "22:00",
    pin: "",
    active: shop?.active ?? true,
  });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k: keyof Fields) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (shop?.active && !f.active) {
      const ok = await confirm({
        title: "운영 안 함으로 바꿀까요?",
        message: "손님 주문과 직원 로그인이 바로 막힙니다.",
        confirmText: "운영 중지",
        danger: true,
      });
      if (!ok) return;
    }
    setBusy(true);
    try {
      const body: Record<string, unknown> = { name: f.name, phone: f.phone, address: f.address, openTime: f.openTime, closeTime: f.closeTime };
      if (f.pin) body.pin = f.pin;
      const saved = shop
        ? await send<ShopDto>(`/api/admin/shops/${encodeURIComponent(shop.id)}`, "PATCH", { ...body, active: f.active }, "저장하지 못했습니다.")
        : await send<ShopDto>("/api/admin/shops", "POST", { ...body, id: f.id }, "추가하지 못했습니다.");
      success(shop ? `${saved.name} 저장했어요.${f.pin ? " 새 PIN으로 직원이 다시 로그인해야 해요." : ""}` : `${saved.name}을(를) 추가했어요.`);
      onDone();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "저장하지 못했습니다.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="h-full" autoComplete="off">
      <DrawerPanel
        title={shop ? `매장 수정 · ${shop.name}` : "매장 추가"}
        onClose={onClose}
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="outline" onClick={onClose}>
              취소
            </Button>
            <Button type="submit" isLoading={busy}>
              {shop ? "저장" : "매장 추가"}
            </Button>
          </div>
        }
      >
        <div className="grid gap-4">
          {!shop && (
            <Input
              label="매장 코드"
              helperText="링크·QR에 쓰여요. 영문 소문자·숫자·하이픈, 나중에 바꿀 수 없어요."
              placeholder="예) gangnam"
              pattern="[a-z0-9][a-z0-9\-]{1,29}"
              value={f.id}
              onChange={set("id")}
              required
            />
          )}
          <Input label="매장 이름" placeholder="예) 강남역점" maxLength={30} value={f.name} onChange={set("name")} required />
          <Input label="전화번호" type="tel" placeholder="02-000-0000" maxLength={20} value={f.phone} onChange={set("phone")} />
          <Input label="주소" maxLength={100} value={f.address} onChange={set("address")} />
          <div className="grid grid-cols-2 gap-4">
            <Input label="여는 시간" type="time" value={f.openTime} onChange={set("openTime")} required />
            <Input label="닫는 시간" type="time" value={f.closeTime} onChange={set("closeTime")} required />
          </div>
          <Password
            label={shop ? "새 직원 PIN (바꿀 때만)" : "직원 PIN"}
            helperText="숫자 4~12자리"
            inputMode="numeric"
            pattern="\d{4,12}"
            autoComplete="new-password"
            value={f.pin}
            onChange={set("pin")}
            required={!shop}
          />
          {shop && (
            <Switch
              label="운영 중"
              helperText="끄면 손님 목록과 직원 로그인에서 빠집니다."
              checked={f.active}
              onChange={(e) => setF({ ...f, active: e.target.checked })}
            />
          )}
          {error && (
            <Text role="alert" className="text-sm text-red">
              {error}
            </Text>
          )}
        </div>
      </DrawerPanel>
    </form>
  );
}

export default function AdminShops() {
  const [shops, setShops] = useState<ShopDto[]>();
  const { openDrawer, closeDrawer } = useDrawer();
  const { openModal, closeModal } = useModal();

  const load = useCallback(() => {
    get<ShopDto[]>("/api/admin/shops").then(setShops, (e) => fail(e, "매장 목록을 불러오지 못했습니다."));
  }, []);
  useEffect(load, [load]);

  const edit = (shop?: ShopDto) =>
    openDrawer({
      view: <ShopForm shop={shop} onDone={load} onClose={closeDrawer} />,
      placement: "right",
      containerClassName: "w-full max-w-[460px]",
    });

  const copy = (text: string) =>
    navigator.clipboard.writeText(text).then(
      () => success("링크를 복사했어요."),
      () => notify("복사하지 못했어요. 링크를 직접 선택해 복사해 주세요."),
    );

  return (
    <>
      <PageHeader title="매장" sub={shops ? `${shops.length}곳 · 모든 매장에 같은 메뉴와 가격이 적용됩니다.` : undefined}>
        <Button onClick={() => edit()}>
          <PiPlusBold className="me-1.5 h-4 w-4" />
          매장 추가
        </Button>
      </PageHeader>

      {shops?.length === 0 && <Empty>매장이 없습니다. 매장을 추가해 주세요.</Empty>}
      <div className="grid gap-4 xl:grid-cols-2">
        {shops?.map((s) => {
          const state = stateOf(s);
          const link = customerLink(s);
          return (
            <div key={s.id} className={`rounded-lg border border-muted bg-gray-0 p-5 ${s.active ? "" : "opacity-70"}`}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-lexend text-lg font-semibold text-gray-900">
                    {s.name} <code className="ms-1 rounded bg-gray-100 px-1.5 py-0.5 text-xs font-normal text-gray-600">{s.id}</code>
                  </p>
                  <Text className="mt-1 text-gray-500">
                    {s.openTime} ~ {s.closeTime}
                    {s.phone && ` · ${s.phone}`}
                  </Text>
                  {s.address && <Text className="text-gray-500">{s.address}</Text>}
                </div>
                <Badge variant="flat" color={state.color} rounded="pill" className="shrink-0">
                  {state.label}
                </Badge>
              </div>
              <div className="mt-4 flex items-center gap-2 rounded-md bg-gray-50 px-3 py-2">
                <a href={link} target="_blank" rel="noopener" className="min-w-0 flex-1 truncate text-xs text-gray-600 hover:text-primary">
                  {link}
                </a>
                <Button size="sm" variant="text" className="h-7 px-2" onClick={() => void copy(link)} aria-label={`${s.name} 링크 복사`}>
                  <PiCopyBold className="h-4 w-4" />
                </Button>
              </div>
              <div className="mt-4 flex justify-end gap-2">
                <Button size="sm" variant="outline" onClick={() => openModal({ view: <ShopQr shop={s} onClose={closeModal} />, size: "sm" })}>
                  <PiQrCodeBold className="me-1.5 h-4 w-4" />
                  QR 코드
                </Button>
                <Button size="sm" variant="outline" onClick={() => edit(s)}>
                  <PiPencilSimpleBold className="me-1.5 h-4 w-4" />
                  정보 수정
                </Button>
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}
