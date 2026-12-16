"use client";
// Choose the shop to order from, as cards with their state and hours.
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { PiCheckCircleFill, PiClockDuotone, PiMagnifyingGlassBold, PiMapPinDuotone, PiPhoneDuotone, PiStorefrontDuotone } from "react-icons/pi";
import { Input, Text, Title } from "rizzui";
import type { ShopDto } from "@shared/types.ts";
import { EmptyBox, Pill, Skeleton } from "@/components/ui/bits";
import PageHeader from "@/components/ui/page-header";
import cn from "@/lib/cn";
import { savedShopId, saveShopId, shopHome } from "@/lib/customer";
import { fail } from "@/lib/notify";

export default function ShopsPage() {
  const router = useRouter();
  const [shops, setShops] = useState<ShopDto[]>();
  const [current, setCurrent] = useState<string | null>(null);
  const [term, setTerm] = useState("");

  useEffect(() => {
    setCurrent(savedShopId());
    fetch("/api/shops")
      .then((r) => r.json() as Promise<ShopDto[]>)
      .then((list) => {
        // With only one shop there is nothing to choose.
        const only = list[0];
        if (list.length === 1 && only && !savedShopId()) {
          saveShopId(only.id);
          router.replace(shopHome(only.id));
          return;
        }
        setShops(list);
      })
      .catch((e) => fail(e, "매장을 불러오지 못했습니다."));
  }, [router]);

  const choose = (id: string) => {
    saveShopId(id);
    // A full load, so the menu page starts with this shop.
    window.location.href = shopHome(id);
  };

  const q = term.trim().toLowerCase();
  const list = shops?.filter((s) => !q || `${s.name} ${s.address}`.toLowerCase().includes(q));

  return (
    <>
      <PageHeader title="매장 선택" breadcrumb={[{ name: "주문", href: shopHome(current) }, { name: "매장 선택" }]}>
        <Input
          type="search"
          aria-label="매장 검색"
          placeholder="매장 이름이나 주소"
          value={term}
          clearable
          onClear={() => setTerm("")}
          onChange={(e) => setTerm(e.target.value)}
          prefix={<PiMagnifyingGlassBold className="h-4 w-4" />}
          className="w-full @lg:w-72"
        />
      </PageHeader>
      <Text className="-mt-2 mb-6 text-gray-500">픽업할 매장을 골라 주세요. 모든 매장의 메뉴와 가격은 같아요.</Text>

      {!list ? (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} className="h-44" />
          ))}
        </div>
      ) : list.length === 0 ? (
        <EmptyBox text="찾는 매장이 없어요." />
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3 3xl:gap-8">
          {list.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => choose(s.id)}
              className={cn(
                "group relative rounded-lg border border-muted bg-gray-0 p-5 text-start transition-shadow hover:shadow-lg lg:p-6",
                s.id === current && "border-primary ring-1 ring-primary",
              )}
            >
              <div className="flex items-start justify-between gap-3">
                <span className="flex items-center gap-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-primary-lighter text-primary lg:h-12 lg:w-12">
                    <PiStorefrontDuotone className="h-6 w-6" />
                  </span>
                  <span>
                    <Title as="h3" className="text-base font-semibold group-hover:text-primary lg:text-lg">
                      {s.name}
                    </Title>
                    {s.id === current && (
                      <span className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-primary">
                        <PiCheckCircleFill className="h-3.5 w-3.5" /> 지금 고른 매장
                      </span>
                    )}
                  </span>
                </span>
                <Pill tone={s.ordering ? "success" : "warning"}>{s.ordering ? "주문 가능" : s.paused ? "잠시 중지" : "영업 준비 중"}</Pill>
              </div>
              <div className="mt-5 grid gap-2 border-t border-dashed border-muted pt-4 text-sm text-gray-600">
                <span className="flex items-center gap-2">
                  <PiClockDuotone className="h-4 w-4 shrink-0 text-gray-500" />
                  {s.openTime} ~ {s.closeTime}
                </span>
                {s.address && (
                  <span className="flex items-center gap-2">
                    <PiMapPinDuotone className="h-4 w-4 shrink-0 text-gray-500" />
                    <span className="truncate">{s.address}</span>
                  </span>
                )}
                {s.phone && (
                  <span className="flex items-center gap-2">
                    <PiPhoneDuotone className="h-4 w-4 shrink-0 text-gray-500" />
                    {s.phone}
                  </span>
                )}
              </div>
            </button>
          ))}
        </div>
      )}
    </>
  );
}
