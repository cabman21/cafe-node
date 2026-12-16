"use client";
import { useEffect, useState } from "react";
import type { ShopDto } from "@shared/types.ts";
import ShopForm from "@/components/admin/shop-form";
import { EmptyBox, Skeleton } from "@/components/ui/bits";
import PageHeader from "@/components/ui/page-header";
import { get } from "@/lib/api";
import { fail } from "@/lib/notify";
import { useQuery } from "@/lib/query";

export default function EditShop() {
  const id = useQuery()?.get("id");
  const [shop, setShop] = useState<ShopDto | null>();
  useEffect(() => {
    if (id === undefined) return;
    get<ShopDto[]>("/api/admin/shops").then(
      (list) => setShop(list.find((s) => s.id === id) ?? null),
      (e) => fail(e, "매장 정보를 불러오지 못했습니다."),
    );
  }, [id]);

  return (
    <>
      <PageHeader
        title={shop ? `${shop.name} 수정` : "매장 수정"}
        breadcrumb={[{ name: "본사 관리", href: "/admin" }, { name: "매장", href: "/admin/shops" }, { name: "수정" }]}
      />
      {shop === undefined ? <Skeleton className="h-96" /> : shop === null ? <EmptyBox text="없는 매장이에요." /> : <ShopForm key={shop.id} shop={shop} />}
    </>
  );
}
