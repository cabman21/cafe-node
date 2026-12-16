"use client";
// HQ menus and prices: the franchise menu for every shop, its photos, order and option groups.
import { useCallback, useEffect, useRef, useState } from "react";
import { PiArrowDownBold, PiArrowUpBold, PiPencilSimpleBold, PiPlusBold } from "react-icons/pi";
import { ActionIcon, Badge, Button, Checkbox, Input, Select, Switch, Text, Textarea } from "rizzui";
import type { AdminMenu, Catalog, OptionGroup } from "@shared/types.ts";
import { Empty, PageHeader } from "@/components/ui";
import { DrawerPanel, useConfirm, useDrawer } from "@/layouts/views";
import { call, errorMessage, get, send } from "@/lib/api";
import cn from "@/lib/cn";
import { photo, won } from "@/lib/format";
import { fail, notify, success } from "@/lib/notify";

const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];
const BADGES = [
  { value: "", label: "없음" },
  { value: "NEW", label: "NEW" },
  { value: "BEST", label: "BEST" },
];

/** "ICE/HOT", "레귤러/라지 +1,000원" */
const choicesText = (g: OptionGroup): string => g.choices.map((c) => (c.price ? `${c.name} +${won(c.price)}` : c.name)).join(" / ");

function MenuEditor({ menu, catalog, onDone, onClose }: { menu?: AdminMenu; catalog: Catalog; onDone: () => void; onClose: () => void }) {
  const confirm = useConfirm();
  const categories = [...new Set(catalog.menus.map((m) => m.category))];
  const [f, setF] = useState({
    name: menu?.name ?? "",
    category: menu?.category ?? "",
    price: menu ? String(menu.price) : "",
    description: menu?.description ?? "",
    badge: menu?.badge ?? "",
    active: menu?.active ?? true,
  });
  const [groupIds, setGroupIds] = useState<string[]>(menu?.groupIds ?? []);
  const [file, setFile] = useState<File>();
  const [preview, setPreview] = useState(photo(menu?.image ?? ""));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const saved = useRef<AdminMenu | undefined>(menu);

  useEffect(() => () => void (preview.startsWith("blob:") && URL.revokeObjectURL(preview)), [preview]);

  function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const chosen = e.target.files?.[0];
    e.target.value = "";
    if (!chosen) return;
    if (!PHOTO_TYPES.includes(chosen.type) || chosen.size > MAX_PHOTO_BYTES) return notify("JPG, PNG, WEBP 사진만 5MB까지 올릴 수 있어요.");
    setFile(chosen);
    setPreview(URL.createObjectURL(chosen));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const price = Number(f.price);
    if (menu && menu.price !== price) {
      const ok = await confirm({
        title: "가격을 바꿀까요?",
        message: `${menu.name}: ${won(menu.price)} → ${won(price)}\n모든 매장에 다음 주문부터 적용됩니다.`,
        confirmText: "가격 변경",
      });
      if (!ok) return;
    }
    if (menu?.active && !f.active) {
      const ok = await confirm({ title: `${menu.name}을(를) 판매 종료할까요?`, message: "모든 매장 메뉴판에서 빠집니다.", confirmText: "판매 종료", danger: true });
      if (!ok) return;
    }
    setBusy(true);
    setError("");
    try {
      // In the order of the option list, which is the order customers see them.
      const body = { ...f, price, badge: f.badge || null, groupIds: catalog.groups.map((g) => g.id).filter((id) => groupIds.includes(id)) };
      const current = saved.current;
      const result = current
        ? await send<AdminMenu>(`/api/admin/menus/${current.id}`, "PATCH", body, "저장하지 못했습니다.")
        : await send<AdminMenu>("/api/admin/menus", "POST", body, "저장하지 못했습니다.");
      saved.current = result;
      if (file) {
        const up = await call(`/api/admin/menus/${result.id}/image`, { method: "PUT", headers: { "Content-Type": file.type }, body: file });
        // The menu is saved; only the photo failed. Keep the editor open on the saved menu.
        if (!up.ok) throw new Error(`메뉴는 저장했지만 사진을 올리지 못했습니다: ${await errorMessage(up, "")}`);
      }
      success(menu ? `${result.name} 저장했어요.` : `${result.name}을(를) 추가했어요.`);
      onDone();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "저장하지 못했습니다.");
      onDone();
    } finally {
      setBusy(false);
    }
  }

  const set = (k: "name" | "category" | "price" | "description") => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setF({ ...f, [k]: e.target.value });

  return (
    <form onSubmit={submit} className="h-full" autoComplete="off">
      <DrawerPanel
        title={menu ? `메뉴 수정 · ${menu.name}` : "메뉴 추가"}
        onClose={onClose}
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="outline" onClick={onClose}>
              취소
            </Button>
            <Button type="submit" isLoading={busy}>
              저장
            </Button>
          </div>
        }
      >
        <div className="grid gap-4">
          <div className="flex items-center gap-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={preview} alt="" className="h-24 w-24 rounded-lg bg-gray-100 object-cover" />
            <div>
              <label className="inline-flex cursor-pointer items-center rounded-md border border-gray-300 px-3 py-1.5 text-sm font-medium hover:border-gray-900 focus-within:ring-2 focus-within:ring-primary">
                사진 고르기
                <input type="file" accept={PHOTO_TYPES.join(",")} onChange={pick} className="sr-only" />
              </label>
              <Text className="mt-1.5 text-xs text-gray-500">JPG·PNG·WEBP, 5MB까지. 정사각형에 가까운 사진이 잘 보여요.</Text>
            </div>
          </div>
          <Input label="메뉴 이름" maxLength={30} value={f.name} onChange={set("name")} required />
          <div className="grid grid-cols-2 gap-4">
            <Input label="분류" maxLength={20} list="menu-categories" placeholder="예) 커피" value={f.category} onChange={set("category")} required />
            <Input label="기본 가격 (원)" type="number" min={0} max={1000000} step={100} value={f.price} onChange={set("price")} required />
          </div>
          <datalist id="menu-categories">
            {categories.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
          <Select
            label="배지"
            options={BADGES}
            value={f.badge}
            onChange={(v: string) => setF({ ...f, badge: v })}
            getOptionValue={(o) => o.value}
            displayValue={(v: string) => BADGES.find((b) => b.value === v)?.label ?? "없음"}
          />
          <Textarea label="설명" maxLength={100} placeholder="손님 화면의 메뉴 상세에 보입니다." value={f.description} onChange={set("description")} />
          <fieldset>
            <legend className="mb-2 text-sm font-medium text-gray-900">옵션 (체크한 옵션을 손님이 고를 수 있어요)</legend>
            {catalog.groups.length ? (
              <div className="grid gap-2">
                {catalog.groups.map((g) => (
                  <Checkbox
                    key={g.id}
                    label={
                      <span>
                        <b className="font-medium text-gray-900">{g.name}</b> <small className="text-gray-500">{choicesText(g)}</small>
                      </span>
                    }
                    checked={groupIds.includes(g.id)}
                    onChange={(e) => setGroupIds(e.target.checked ? [...groupIds, g.id] : groupIds.filter((x) => x !== g.id))}
                  />
                ))}
              </div>
            ) : (
              <Text className="text-gray-500">옵션 그룹이 없습니다. &quot;옵션&quot; 메뉴에서 만들 수 있어요.</Text>
            )}
          </fieldset>
          <Switch label="판매 중" helperText="끄면 모든 매장 메뉴판에서 빠져요." checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} />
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

export default function AdminMenus() {
  const [catalog, setCatalog] = useState<Catalog>();
  const { openDrawer, closeDrawer } = useDrawer();

  const load = useCallback(() => {
    get<Catalog>("/api/admin/catalog", "메뉴를 불러오지 못했습니다.").then(setCatalog, (e) => fail(e, "메뉴를 불러오지 못했습니다."));
  }, []);
  useEffect(load, [load]);

  if (!catalog) return <PageHeader title="메뉴·가격" />;

  const edit = (menu?: AdminMenu) =>
    openDrawer({
      view: <MenuEditor menu={menu} catalog={catalog} onDone={load} onClose={closeDrawer} />,
      placement: "right",
      containerClassName: "w-full max-w-[480px]",
    });

  async function move(id: number, direction: number) {
    try {
      const menus = await send<AdminMenu[]>(`/api/admin/menus/${id}/move`, "POST", { direction }, "순서를 바꾸지 못했습니다.");
      setCatalog((c) => c && { ...c, menus });
    } catch (e) {
      fail(e, "순서를 바꾸지 못했습니다.");
    }
  }

  const { menus, groups } = catalog;
  // Categories in the order their first menu appears, as customers see them.
  const categories = [...new Set(menus.map((m) => m.category))];
  const groupName = (id: string) => groups.find((g) => g.id === id)?.name ?? "?";

  return (
    <>
      <PageHeader title="메뉴·가격" sub={`판매 중 ${menus.filter((m) => m.active).length} · 전체 ${menus.length}`}>
        <Button onClick={() => edit()}>
          <PiPlusBold className="me-1.5 h-4 w-4" />
          메뉴 추가
        </Button>
      </PageHeader>
      <Text className="mb-6 text-gray-500">
        모든 매장에 같은 메뉴와 가격이 적용됩니다. 가격을 바꾸면 그다음 주문부터 적용되고, 이미 들어온 주문은 주문 당시 가격 그대로입니다. 메뉴는 지우지 않고{" "}
        <b>판매 종료</b>로 바꿉니다 (지난 주문 기록 보존).
      </Text>

      {menus.length === 0 && <Empty>메뉴가 없습니다.</Empty>}
      <div className="grid gap-6">
        {categories.map((cat) => (
          <section key={cat}>
            <h3 className="mb-3 text-base font-semibold text-gray-700">{cat}</h3>
            <div className="overflow-hidden rounded-lg border border-muted bg-gray-0">
              {menus
                .filter((m) => m.category === cat)
                .map((m) => {
                  const i = menus.indexOf(m);
                  return (
                    <div key={m.id} className={cn("flex items-center gap-3 border-b border-muted/70 px-3 py-3 last:border-0 sm:gap-4 sm:px-4", !m.active && "bg-gray-50")}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={photo(m.image)} alt="" className={cn("h-12 w-12 shrink-0 rounded-lg bg-gray-100 object-cover sm:h-14 sm:w-14", !m.active && "opacity-50 grayscale")} />
                      <div className="min-w-0 flex-1">
                        <p className="flex flex-wrap items-center gap-1.5 font-medium text-gray-900">
                          {m.name}
                          {m.badge && (
                            <Badge size="sm" color={m.badge === "NEW" ? "success" : "warning"}>
                              {m.badge}
                            </Badge>
                          )}
                          {!m.active && (
                            <Badge size="sm" variant="flat" color="secondary">
                              판매 종료
                            </Badge>
                          )}
                        </p>
                        <Text className="font-semibold tabular-nums text-gray-900 sm:hidden">{won(m.price)}</Text>
                        <Text className="truncate text-xs text-gray-500">{m.groupIds.length ? m.groupIds.map(groupName).join(" · ") : "옵션 없음"}</Text>
                      </div>
                      <span className="hidden shrink-0 font-semibold tabular-nums text-gray-900 sm:inline">{won(m.price)}</span>
                      <div className="flex shrink-0 gap-1">
                        <ActionIcon size="sm" variant="outline" aria-label={`${m.name} 위로`} disabled={i === 0} onClick={() => void move(m.id, -1)}>
                          <PiArrowUpBold className="h-4 w-4" />
                        </ActionIcon>
                        <ActionIcon size="sm" variant="outline" aria-label={`${m.name} 아래로`} disabled={i === menus.length - 1} onClick={() => void move(m.id, 1)}>
                          <PiArrowDownBold className="h-4 w-4" />
                        </ActionIcon>
                        <ActionIcon size="sm" variant="outline" aria-label={`${m.name} 수정`} onClick={() => edit(m)}>
                          <PiPencilSimpleBold className="h-4 w-4" />
                        </ActionIcon>
                      </div>
                    </div>
                  );
                })}
            </div>
          </section>
        ))}
      </div>
    </>
  );
}
