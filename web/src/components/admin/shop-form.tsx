"use client";
// The template's create/edit form, for a shop: sections with tabs above, buttons in a sticky bar.
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Input, Password, Switch, Text } from "rizzui";
import type { ShopDto } from "@shared/types.ts";
import { FormFooter, FormGroup, FormNav, FormSections } from "@/components/ui/form";
import { useConfirm } from "@/layouts/views";
import { messageOf, send } from "@/lib/api";
import { success } from "@/lib/notify";

const SECTIONS = [
  { id: "basic", label: "기본 정보" },
  { id: "hours", label: "영업시간" },
  { id: "pin", label: "직원 PIN" },
];

export default function ShopForm({ shop }: { shop?: ShopDto }) {
  const router = useRouter();
  const confirm = useConfirm();
  const editing = !!shop;
  const [f, setF] = useState({
    id: shop?.id ?? "",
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
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF((s) => ({ ...s, [k]: e.target.value }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (editing && shop.active && !f.active) {
      const ok = await confirm({
        title: `${shop.name}을(를) 운영 중지할까요?`,
        message: "손님 화면과 직원 로그인에서 사라지고, 로그인해 있던 직원은 로그아웃됩니다. 지난 주문과 매출은 그대로 남아요.",
        confirmText: "운영 중지",
        danger: true,
      });
      if (!ok) return;
    }
    setBusy(true);
    try {
      const { id, pin, ...rest } = f;
      if (editing) {
        await send<ShopDto>(`/api/admin/shops/${encodeURIComponent(shop.id)}`, "PATCH", { ...rest, ...(pin ? { pin } : {}) });
        success(pin ? `${f.name} 정보와 PIN을 바꿨습니다. 직원은 새 PIN으로 다시 로그인해야 해요.` : `${f.name} 정보를 저장했습니다.`);
      } else {
        await send<ShopDto>("/api/admin/shops", "POST", { id, pin, ...rest, active: undefined });
        success(`${f.name}을(를) 추가했습니다.`);
      }
      router.push("/admin/shops");
    } catch (err) {
      const m = messageOf(err, "저장하지 못했습니다.");
      if (m) setError(m);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="@container">
      <FormNav items={SECTIONS} />
      <FormSections>
        <FormGroup id="basic" title="기본 정보" description="손님 화면, 영수증, QR 코드 안내문에 나오는 매장 정보입니다.">
          <Input
            label="매장 코드"
            placeholder="예) gangnam"
            value={f.id}
            onChange={set("id")}
            disabled={editing}
            pattern="[a-z0-9-]{2,30}"
            title="영문 소문자·숫자·- 로 2~30자"
            helperText={editing ? "매장 코드는 주문 링크와 QR 코드에 들어 있어 바꿀 수 없어요." : "영문 소문자·숫자·- 로 2~30자. 주문 링크(/?shop=코드)에 쓰이고 나중에 바꿀 수 없어요."}
            required
          />
          <Input label="매장 이름" placeholder="예) 강남점" value={f.name} onChange={set("name")} maxLength={30} required />
          <Input label="전화번호" placeholder="예) 02-123-4567" value={f.phone} onChange={set("phone")} maxLength={20} inputMode="tel" />
          <Input label="주소" placeholder="예) 서울 강남구 테헤란로 1" value={f.address} onChange={set("address")} maxLength={100} className="@2xl:col-span-2" />
        </FormGroup>
        <FormGroup id="hours" title="영업시간" description="한국 시간 기준입니다. 여는 시간과 닫는 시간이 같으면 24시간, 닫는 시간이 더 이르면 자정을 넘겨 영업하는 것으로 봐요. 영업시간이 아니면 주문을 받지 않습니다.">
          <Input type="time" label="여는 시간" value={f.openTime} onChange={set("openTime")} required />
          <Input type="time" label="닫는 시간" value={f.closeTime} onChange={set("closeTime")} required />
          {editing && (
            <div className="rounded-lg border border-muted p-4 @2xl:col-span-2">
              <Switch
                label="운영 중"
                checked={f.active}
                onChange={(e) => setF((s) => ({ ...s, active: e.target.checked }))}
              />
              <Text className="mt-2 text-sm text-gray-500">
                끄면 손님 화면과 직원 로그인에서 이 매장이 사라집니다 (폐점, 오픈 준비). 직원이 잠시 멈추는 &lsquo;주문 일시 중지&rsquo;와는 달라요.
              </Text>
            </div>
          )}
        </FormGroup>
        <FormGroup id="pin" title="직원 PIN" description="이 매장 직원이 직원 화면에 로그인할 때 쓰는 숫자 4~12자리입니다. 바꾸면 로그인해 있던 직원은 모두 로그아웃돼요.">
          <Password
            label={editing ? "새 PIN" : "PIN"}
            placeholder={editing ? "바꿀 때만 입력" : "숫자 4~12자리"}
            value={f.pin}
            onChange={set("pin")}
            inputMode="numeric"
            autoComplete="new-password"
            pattern="\d{4,12}"
            title="숫자 4~12자리"
            maxLength={12}
            required={!editing}
          />
        </FormGroup>
      </FormSections>
      {error && (
        <Text role="alert" className="mb-4 rounded-lg bg-red-lighter px-4 py-3 text-sm text-red-dark">
          {error}
        </Text>
      )}
      <FormFooter submitText={editing ? "저장" : "매장 추가"} onAlt={() => router.push("/admin/shops")} busy={busy} />
    </form>
  );
}
