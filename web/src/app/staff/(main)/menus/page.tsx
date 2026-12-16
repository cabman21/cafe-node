"use client";
// Sold-out switches for this shop, as the template's product grid: a sold-out menu shows as
// "품절" to customers and cannot be ordered.
import { useCallback, useEffect, useState } from "react";
import { PiMagnifyingGlassBold } from "react-icons/pi";
import { Input, Switch, Text, Title } from "rizzui";
import type { Menu } from "@shared/types.ts";
import { useStaff } from "@/components/staff/context";
import { Skeleton } from "@/components/ui/bits";
import { MetricCard } from "@/components/ui/cards";
import PageHeader from "@/components/ui/page-header";
import { get, send } from "@/lib/api";
import cn from "@/lib/cn";
import { photo, won } from "@/lib/format";
import { fail, success } from "@/lib/notify";
import { PiCheckCircleDuotone, PiProhibitDuotone } from "react-icons/pi";

export default function SoldOut() {
  const { shop } = useStaff();
  const [menus, setMenus] = useState<Menu[]>();
  const [busy, setBusy] = useState<number>();
  const [term, setTerm] = useState("");

  const load = useCallback(() => {
    get<Menu[]>(`/api/menus?shop=${encodeURIComponent(shop.id)}`, "메뉴를 불러오지 못했습니다.").then(setMenus, (e) => fail(e, "메뉴를 불러오지 못했습니다."));
  }, [shop.id]);
  useEffect(load, [load]);

  async function toggle(m: Menu) {
    setBusy(m.id);
    try {
      const saved = await send<Menu>(`/api/staff/menus/${m.id}`, "PATCH", { available: !m.available }, "바꾸지 못했습니다.");
      success(`${saved.name}: ${saved.available ? "판매 중" : "품절"}`);
      setMenus((list) => list?.map((x) => (x.id === saved.id ? { ...x, available: saved.available } : x)));
    } catch (e) {
      fail(e, "바꾸지 못했습니다.");
      load();
    } finally {
      setBusy(undefined);
    }
  }

  const q = term.trim().toLowerCase();
  const shown = menus?.filter((m) => !q || m.name.toLowerCase().includes(q));
  const categories = [...new Set(shown?.map((m) => m.category))];
  const soldOut = menus?.filter((m) => !m.available).length ?? 0;

  return (
    <>
      <PageHeader title="품절 관리" breadcrumb={[{ name: shop.name, href: "/staff" }, { name: "품절 관리" }]}>
        <Input
          type="search"
          aria-label="메뉴 검색"
          placeholder="메뉴 검색"
          value={term}
          clearable
          onClear={() => setTerm("")}
          onChange={(e) => setTerm(e.target.value)}
          prefix={<PiMagnifyingGlassBold className="h-4 w-4" />}
          className="w-full @lg:w-64"
        />
      </PageHeader>
      <div className="mb-6 grid gap-5 sm:grid-cols-2 3xl:gap-8">
        <MetricCard title="판매 중" metric={`${(menus?.length ?? 0) - soldOut}개`} icon={<PiCheckCircleDuotone />} iconClassName="bg-green-lighter text-green-dark" />
        <MetricCard title="품절" metric={`${soldOut}개`} icon={<PiProhibitDuotone />} iconClassName="bg-red-lighter text-red-dark" />
      </div>
      <Text className="mb-6 text-gray-500">{shop.name}에만 적용됩니다. 품절로 바꾸면 손님 화면에 &quot;품절&quot;로 보이고 주문할 수 없어요.</Text>
      {!shown ? (
        <div className="grid grid-cols-2 gap-5 md:grid-cols-4">
          {Array.from({ length: 8 }, (_, i) => (
            <Skeleton key={i} className="aspect-square" />
          ))}
        </div>
      ) : (
        <div className="grid gap-10 @container">
          {categories.map((cat) => (
            <section key={cat}>
              <Title as="h3" className="mb-4 text-base font-semibold sm:text-lg">
                {cat}
              </Title>
              <div className="grid grid-cols-2 gap-x-4 gap-y-6 @3xl:grid-cols-3 @5xl:grid-cols-4 @5xl:gap-x-6 @7xl:grid-cols-5">
                {shown
                  .filter((m) => m.category === cat)
                  .map((m) => (
                    <div key={m.id} className={cn("overflow-hidden rounded-lg border border-muted bg-gray-0", !m.available && "border-red-lighter")}>
                      <div className="relative aspect-[4/3] bg-gray-100">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={photo(m.image)} alt="" className={cn("h-full w-full object-cover", !m.available && "grayscale")} />
                        {!m.available && <span className="absolute start-2 top-2 rounded-md bg-red px-2 py-0.5 text-xs font-semibold text-white">품절</span>}
                      </div>
                      <div className="flex items-center justify-between gap-2 p-3">
                        <span className="min-w-0">
                          <span className="block truncate font-medium text-gray-900">{m.name}</span>
                          <span className="block text-[13px] tabular-nums text-gray-500">{won(m.price)}</span>
                        </span>
                        <Switch aria-label={`${m.name} 판매`} checked={m.available} disabled={busy === m.id} onChange={() => void toggle(m)} />
                      </div>
                    </div>
                  ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
