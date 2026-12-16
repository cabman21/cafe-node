"use client";
import { useEffect, useState } from "react";
import type { Catalog } from "@shared/types.ts";
import MenuForm from "@/components/admin/menu-form";
import { EmptyBox, Skeleton } from "@/components/ui/bits";
import PageHeader from "@/components/ui/page-header";
import { get } from "@/lib/api";
import { fail } from "@/lib/notify";
import { useQuery } from "@/lib/query";

export default function EditMenu() {
  const id = useQuery()?.get("id");
  const [catalog, setCatalog] = useState<Catalog>();
  useEffect(() => {
    get<Catalog>("/api/admin/catalog").then(setCatalog, (e) => fail(e, "메뉴를 불러오지 못했습니다."));
  }, []);
  const menu = catalog && id !== undefined ? (catalog.menus.find((m) => String(m.id) === id) ?? null) : undefined;

  return (
    <>
      <PageHeader title={menu ? `${menu.name} 수정` : "메뉴 수정"} breadcrumb={[{ name: "본사 관리", href: "/admin" }, { name: "메뉴·가격", href: "/admin/menus" }, { name: "수정" }]} />
      {!catalog || menu === undefined ? <Skeleton className="h-96" /> : menu === null ? <EmptyBox text="없는 메뉴예요." /> : <MenuForm key={menu.id} catalog={catalog} menu={menu} />}
    </>
  );
}
