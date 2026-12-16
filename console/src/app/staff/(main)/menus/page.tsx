"use client";
// Sold-out switches for this shop: a sold-out menu shows as "품절" to customers and cannot be ordered.
import { useCallback, useEffect, useState } from "react";
import { Switch, Text } from "rizzui";
import type { Menu } from "@shared/types.ts";
import { useStaff } from "@/components/staff-context";
import { PageHeader } from "@/components/ui";
import { get, send } from "@/lib/api";
import cn from "@/lib/cn";
import { photo } from "@/lib/format";
import { fail, success } from "@/lib/notify";

export default function SoldOut() {
  const { shop } = useStaff();
  const [menus, setMenus] = useState<Menu[]>();
  const [busy, setBusy] = useState<number>();

  const load = useCallback(() => {
    get<Menu[]>(`/api/menus?shop=${encodeURIComponent(shop.id)}`, "메뉴를 불러오지 못했습니다.").then(setMenus, (e) => fail(e, "메뉴를 불러오지 못했습니다."));
  }, [shop.id]);
  useEffect(load, [load]);

  async function toggle(m: Menu) {
    setBusy(m.id);
    try {
      const saved = await send<Menu>(`/api/staff/menus/${m.id}`, "PATCH", { available: !m.available }, "바꾸지 못했습니다.");
      success(`${saved.name}: ${saved.available ? "판매중" : "품절"}`);
      setMenus((list) => list?.map((x) => (x.id === saved.id ? { ...x, available: saved.available } : x)));
    } catch (e) {
      fail(e, "바꾸지 못했습니다.");
      load();
    } finally {
      setBusy(undefined);
    }
  }

  const categories = [...new Set(menus?.map((m) => m.category))];
  const soldOut = menus?.filter((m) => !m.available).length ?? 0;
  return (
    <>
      <PageHeader title="품절 관리" sub={`${shop.name} 매장에만 적용됩니다. 품절로 바꾸면 손님 화면에 "품절"로 보이고 주문할 수 없습니다.`} />
      {menus && soldOut > 0 && <Text className="mb-4 font-medium text-red">지금 품절 {soldOut}개</Text>}
      <div className="grid gap-6">
        {categories.map((cat) => (
          <section key={cat}>
            <h3 className="mb-3 text-base font-semibold text-gray-700">{cat}</h3>
            <div className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-3">
              {menus
                ?.filter((m) => m.category === cat)
                .map((m) => (
                  <div key={m.id} className={cn("flex items-center gap-3 rounded-lg border border-muted bg-gray-0 px-4 py-3", !m.available && "border-red-lighter bg-red-lighter/30")}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={photo(m.image)} alt="" className={cn("h-12 w-12 shrink-0 rounded-md object-cover", !m.available && "grayscale")} />
                    <span className="min-w-0 flex-1 truncate font-medium text-gray-900">{m.name}</span>
                    <Switch
                      aria-label={`${m.name} 판매`}
                      label={m.available ? "판매중" : "품절"}
                      labelPlacement="left"
                      checked={m.available}
                      disabled={busy === m.id}
                      onChange={() => void toggle(m)}
                      labelClassName={cn("w-12 text-right font-semibold", m.available ? "text-green-dark" : "text-red")}
                    />
                  </div>
                ))}
            </div>
          </section>
        ))}
      </div>
    </>
  );
}
