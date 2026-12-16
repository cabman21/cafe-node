"use client";
import { useEffect, useState } from "react";
import type { Catalog } from "@shared/types.ts";
import OptionForm from "@/components/admin/option-form";
import { EmptyBox, Skeleton } from "@/components/ui/bits";
import PageHeader from "@/components/ui/page-header";
import { get } from "@/lib/api";
import { fail } from "@/lib/notify";
import { useQuery } from "@/lib/query";

export default function EditOption() {
  const id = useQuery()?.get("id");
  const [catalog, setCatalog] = useState<Catalog>();
  useEffect(() => {
    get<Catalog>("/api/admin/catalog").then(setCatalog, (e) => fail(e, "옵션을 불러오지 못했습니다."));
  }, []);
  const group = catalog && id !== undefined ? (catalog.groups.find((g) => g.id === id) ?? null) : undefined;

  return (
    <>
      <PageHeader title={group ? `${group.name} 수정` : "옵션 수정"} breadcrumb={[{ name: "본사 관리", href: "/admin" }, { name: "옵션", href: "/admin/options" }, { name: "수정" }]} />
      {!catalog || group === undefined ? (
        <Skeleton className="h-96" />
      ) : group === null ? (
        <EmptyBox text="없는 옵션이에요." />
      ) : (
        <OptionForm key={group.id} group={group} users={catalog.menus.filter((m) => m.groupIds.includes(group.id))} />
      )}
    </>
  );
}
