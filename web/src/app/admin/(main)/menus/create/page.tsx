"use client";
import { useEffect, useState } from "react";
import type { Catalog } from "@shared/types.ts";
import MenuForm from "@/components/admin/menu-form";
import { Skeleton } from "@/components/ui/bits";
import PageHeader from "@/components/ui/page-header";
import { get } from "@/lib/api";
import { fail } from "@/lib/notify";

export default function CreateMenu() {
  const [catalog, setCatalog] = useState<Catalog>();
  useEffect(() => {
    get<Catalog>("/api/admin/catalog").then(setCatalog, (e) => fail(e, "메뉴를 불러오지 못했습니다."));
  }, []);
  return (
    <>
      <PageHeader title="메뉴 추가" breadcrumb={[{ name: "본사 관리", href: "/admin" }, { name: "메뉴·가격", href: "/admin/menus" }, { name: "메뉴 추가" }]} />
      {catalog ? <MenuForm catalog={catalog} /> : <Skeleton className="h-96" />}
    </>
  );
}
