"use client";
// The template's product create/edit form, for a menu: sections with tabs above, a photo
// uploader, option groups to tick, and the buttons in a sticky bar.
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { PiImageDuotone, PiTrashBold, PiUploadSimpleBold } from "react-icons/pi";
import { Button, Checkbox, Input, RadioGroup, AdvancedRadio, Switch, Text, Textarea } from "rizzui";
import type { AdminMenu, Badge, Catalog } from "@shared/types.ts";
import { FormFooter, FormGroup, FormNav, FormSections } from "@/components/ui/form";
import { useConfirm } from "@/layouts/views";
import { call, errorMessage, messageOf, send } from "@/lib/api";
import { photo, won } from "@/lib/format";
import { success } from "@/lib/notify";

const SECTIONS = [
  { id: "basic", label: "기본 정보" },
  { id: "photo", label: "사진" },
  { id: "price", label: "가격·배지" },
  { id: "options", label: "옵션" },
  { id: "status", label: "판매 상태" },
];
const MAX_BYTES = 5 * 1024 * 1024;
const TYPES = ["image/jpeg", "image/png", "image/webp"];
const BADGES: { value: "" | Badge; label: string; text: string }[] = [
  { value: "", label: "없음", text: "배지 없이" },
  { value: "NEW", label: "NEW", text: "새로 나온 메뉴" },
  { value: "BEST", label: "BEST", text: "많이 팔리는 메뉴" },
];

export default function MenuForm({ catalog, menu }: { catalog: Catalog; menu?: AdminMenu }) {
  const router = useRouter();
  const confirm = useConfirm();
  const editing = !!menu;
  const [f, setF] = useState({
    name: menu?.name ?? "",
    category: menu?.category ?? "",
    description: menu?.description ?? "",
    price: menu ? String(menu.price) : "",
    badge: (menu?.badge ?? "") as "" | Badge,
    groupIds: menu?.groupIds ?? [],
    active: menu?.active ?? true,
  });
  const [file, setFile] = useState<File>();
  const [preview, setPreview] = useState<string>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const categories = [...new Set(catalog.menus.map((m) => m.category))];

  function choose(e: React.ChangeEvent<HTMLInputElement>) {
    const chosen = e.target.files?.[0];
    e.target.value = "";
    if (!chosen) return;
    if (!TYPES.includes(chosen.type)) return setError("JPG, PNG, WEBP 사진만 올릴 수 있어요.");
    if (chosen.size > MAX_BYTES) return setError("사진은 5MB까지 올릴 수 있어요.");
    setError("");
    if (preview) URL.revokeObjectURL(preview);
    setFile(chosen);
    setPreview(URL.createObjectURL(chosen));
  }

  function toggleGroup(id: string, on: boolean) {
    // Kept in the catalog's order, the order customers see them in.
    setF((s) => {
      const set = new Set(s.groupIds);
      if (on) set.add(id);
      else set.delete(id);
      return { ...s, groupIds: catalog.groups.map((g) => g.id).filter((g) => set.has(g)) };
    });
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const price = Number(f.price);
    if (!Number.isInteger(price) || price < 0) return setError("가격은 0 이상의 정수로 입력해 주세요.");
    if (editing && menu.price !== price) {
      const ok = await confirm({
        title: "가격을 바꿀까요?",
        message: `${menu.name}: ${won(menu.price)} → ${won(price)}\n모든 매장에 바로 적용됩니다. 이미 받은 주문과 장바구니에 담긴 주문은 결제 전에 새 가격으로 다시 계산돼요.`,
        confirmText: "가격 변경",
      });
      if (!ok) return;
    }
    if (editing && menu.active && !f.active) {
      const ok = await confirm({
        title: `${menu.name} 판매를 종료할까요?`,
        message: "모든 매장의 손님 화면에서 사라지고 주문할 수 없게 됩니다. 지난 주문과 매출은 그대로 남아요. 나중에 다시 판매할 수 있습니다.",
        confirmText: "판매 종료",
        danger: true,
      });
      if (!ok) return;
    }
    setBusy(true);
    try {
      const body = { ...f, price, badge: f.badge || null };
      const saved = editing
        ? await send<AdminMenu>(`/api/admin/menus/${menu.id}`, "PATCH", body)
        : await send<AdminMenu>("/api/admin/menus", "POST", body);
      if (file) {
        const res = await call(`/api/admin/menus/${saved.id}/image`, { method: "PUT", headers: { "Content-Type": file.type }, body: file });
        if (!res.ok) {
          // The menu itself is saved; go to its edit page so the photo can be tried again.
          setError(await errorMessage(res, "사진을 올리지 못했습니다."));
          if (!editing) router.replace(`/admin/menus/edit?id=${saved.id}`);
          return;
        }
      }
      success(editing ? `${saved.name}을(를) 저장했습니다.` : `${saved.name}을(를) 추가했습니다.`);
      router.push("/admin/menus");
    } catch (err) {
      const m = messageOf(err, "저장하지 못했습니다.");
      if (m) setError(m);
    } finally {
      setBusy(false);
    }
  }

  const shown = preview ?? (menu?.image ? photo(menu.image) : undefined);
  return (
    <form onSubmit={submit} className="@container">
      <FormNav items={SECTIONS} />
      <FormSections>
        <FormGroup id="basic" title="기본 정보" description="손님 화면의 메뉴 카드와 상세 창에 나오는 이름, 분류, 설명입니다.">
          <Input label="메뉴 이름" placeholder="예) 아메리카노" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} maxLength={30} required />
          <div>
            <Input
              label="분류"
              placeholder="예) 커피"
              value={f.category}
              onChange={(e) => setF({ ...f, category: e.target.value })}
              maxLength={20}
              list="menu-categories"
              helperText="같은 분류끼리 손님 화면에 묶여 나옵니다. 새 이름을 쓰면 새 분류가 생겨요."
              required
            />
            <datalist id="menu-categories">
              {categories.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </div>
          <Textarea
            label="설명"
            placeholder="예) 깊고 진한 에스프레소에 물을 더한 기본 커피"
            value={f.description}
            onChange={(e) => setF({ ...f, description: e.target.value })}
            maxLength={100}
            className="@2xl:col-span-2"
            textareaClassName="h-24"
          />
        </FormGroup>

        <FormGroup id="photo" title="사진" description="정사각형에 가까운 사진이 잘 보여요. JPG, PNG, WEBP, 5MB까지. 저장할 때 함께 올라갑니다.">
          <div className="@2xl:col-span-2">
            <input ref={picker} type="file" accept={TYPES.join(",")} onChange={choose} className="hidden" />
            <div className="flex flex-col gap-5 rounded-lg border-[1.8px] border-dashed border-muted p-5 @lg:flex-row @lg:items-center">
              {shown ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={shown} alt="" className="h-32 w-32 shrink-0 rounded-lg bg-gray-100 object-cover" />
              ) : (
                <div className="flex h-32 w-32 shrink-0 items-center justify-center rounded-lg bg-gray-100 text-gray-400">
                  <PiImageDuotone className="h-10 w-10" />
                </div>
              )}
              <div className="min-w-0">
                <Text className="font-medium text-gray-900">{file ? file.name : shown ? "지금 사진" : "사진이 없어요"}</Text>
                <Text className="mt-1 text-sm text-gray-500">{file ? "저장을 누르면 이 사진으로 바뀝니다." : "사진이 없으면 기본 그림이 나와요."}</Text>
                <div className="mt-3 flex gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={() => picker.current?.click()}>
                    <PiUploadSimpleBold className="me-1.5 h-4 w-4" />
                    {shown ? "다른 사진 고르기" : "사진 고르기"}
                  </Button>
                  {file && (
                    <Button
                      type="button"
                      variant="text"
                      size="sm"
                      onClick={() => {
                        if (preview) URL.revokeObjectURL(preview);
                        setFile(undefined);
                        setPreview(undefined);
                      }}
                    >
                      <PiTrashBold className="me-1 h-4 w-4" />
                      취소
                    </Button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </FormGroup>

        <FormGroup id="price" title="가격·배지" description="모든 매장이 같은 가격으로 팝니다. 옵션 추가 금액은 옵션 화면에서 정해요.">
          <Input
            type="number"
            label="가격"
            placeholder="4500"
            value={f.price}
            onChange={(e) => setF({ ...f, price: e.target.value })}
            min={0}
            step={100}
            suffix="원"
            inputMode="numeric"
            required
          />
          <div className="@2xl:col-span-2">
            <Text className="mb-1.5 font-medium">배지</Text>
            <RadioGroup value={f.badge} setValue={(v) => setF({ ...f, badge: v as "" | Badge })} className="grid grid-cols-3 gap-3">
              {BADGES.map((b) => (
                <AdvancedRadio key={b.value} name="badge" value={b.value} checked={f.badge === b.value} onChange={() => setF({ ...f, badge: b.value })} className="[&_.rizzui-advanced-radio]:px-4 [&_.rizzui-advanced-radio]:py-3">
                  <span className="block font-semibold text-gray-900">{b.label}</span>
                  <span className="mt-0.5 block text-xs text-gray-500">{b.text}</span>
                </AdvancedRadio>
              ))}
            </RadioGroup>
          </div>
        </FormGroup>

        <FormGroup id="options" title="옵션" description="이 메뉴에서 고를 수 있는 옵션 그룹입니다. 손님 화면에는 옵션 화면의 순서대로 나와요.">
          <div className="grid grid-cols-1 gap-3 @2xl:col-span-2 @2xl:grid-cols-2">
            {catalog.groups.length === 0 && <Text className="text-sm text-gray-500">아직 옵션 그룹이 없어요. 옵션 화면에서 먼저 만드세요.</Text>}
            {catalog.groups.map((g) => (
              <label key={g.id} className="flex min-w-0 cursor-pointer items-start gap-3 rounded-lg border border-muted p-4 hover:border-gray-400 has-[:checked]:border-primary">
                <Checkbox checked={f.groupIds.includes(g.id)} onChange={(e) => toggleGroup(g.id, e.target.checked)} aria-label={g.name} />
                <span className="min-w-0">
                  <span className="block font-medium text-gray-900">
                    {g.name}
                    <span className="ms-2 text-xs font-normal text-gray-500">{g.type === "single" ? "하나 고르기" : g.max ? `${g.max}개까지` : "여러 개"}</span>
                  </span>
                  <span className="mt-0.5 block truncate text-sm text-gray-500">{g.choices.map((c) => (c.price ? `${c.name} +${won(c.price)}` : c.name)).join(" · ")}</span>
                </span>
              </label>
            ))}
          </div>
        </FormGroup>

        <FormGroup id="status" title="판매 상태" description="판매를 종료하면 모든 매장에서 사라집니다. 오늘만 떨어진 재료는 매장 직원이 품절로 표시해요.">
          <div className="rounded-lg border border-muted p-4 @2xl:col-span-2">
            <Switch label="판매 중" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} />
          </div>
        </FormGroup>
      </FormSections>
      {error && (
        <Text role="alert" className="mb-4 rounded-lg bg-red-lighter px-4 py-3 text-sm text-red-dark">
          {error}
        </Text>
      )}
      <FormFooter submitText={editing ? "저장" : "메뉴 추가"} onAlt={() => router.push("/admin/menus")} busy={busy} />
    </form>
  );
}
