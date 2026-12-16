"use client";
// Option groups (온도, 사이즈, 샷 추가 …): one row each, with its choices and the menus using it.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { PiPencilSimpleBold, PiPlusBold } from "react-icons/pi";
import { ActionIcon, Button, Tooltip } from "rizzui";
import type { Catalog, OptionGroup } from "@shared/types.ts";
import { Pill } from "@/components/ui/bits";
import { WidgetCard } from "@/components/ui/cards";
import PageHeader from "@/components/ui/page-header";
import DataTable, { type Column } from "@/components/ui/table";
import { get } from "@/lib/api";
import { won } from "@/lib/format";
import { fail } from "@/lib/notify";

export default function AdminOptions() {
  const router = useRouter();
  const [catalog, setCatalog] = useState<Catalog>();
  useEffect(() => {
    get<Catalog>("/api/admin/catalog").then(setCatalog, (e) => fail(e, "옵션을 불러오지 못했습니다."));
  }, []);
  const users = (g: OptionGroup) => catalog?.menus.filter((m) => m.groupIds.includes(g.id)) ?? [];

  const columns: Column<OptionGroup>[] = [
    { key: "name", title: "옵션", sort: (g) => g.name, render: (g) => <span className="font-medium text-gray-900">{g.name}</span> },
    {
      key: "type",
      title: "방식",
      render: (g) => (g.type === "single" ? <Pill tone="info">하나 고르기</Pill> : <Pill tone="secondary">{g.max ? `${g.max}개까지` : "여러 개"}</Pill>),
    },
    {
      key: "choices",
      title: "선택지",
      render: (g) => (
        <div className="flex max-w-[420px] flex-wrap gap-1.5">
          {g.choices.map((c) => (
            <span key={c.id} className="rounded-md border border-muted px-2 py-0.5 text-xs text-gray-700">
              {c.name}
              {c.price > 0 && <span className="ms-1 text-gray-500">+{won(c.price)}</span>}
            </span>
          ))}
        </div>
      ),
    },
    {
      key: "menus",
      title: "쓰는 메뉴",
      sort: (g) => users(g).length,
      render: (g) => {
        const list = users(g);
        return list.length ? (
          <Tooltip content={list.map((m) => m.name).join(", ")} placement="top">
            <span className="cursor-default underline decoration-dotted underline-offset-4">{list.length}개</span>
          </Tooltip>
        ) : (
          <span className="text-gray-400">없음</span>
        );
      },
    },
    {
      key: "actions",
      title: <span className="sr-only">동작</span>,
      align: "right",
      render: (g) => (
        <Tooltip content="수정" placement="top">
          <Link href={`/admin/options/edit?id=${encodeURIComponent(g.id)}`} aria-label={`${g.name} 수정`}>
            <ActionIcon as="span" size="sm" variant="outline">
              <PiPencilSimpleBold className="h-4 w-4" />
            </ActionIcon>
          </Link>
        </Tooltip>
      ),
    },
  ];

  return (
    <>
      <PageHeader title="옵션" breadcrumb={[{ name: "본사 관리", href: "/admin" }, { name: "옵션" }]}>
        <Link href="/admin/options/create" className="w-full @lg:w-auto">
          <Button as="span" className="w-full">
            <PiPlusBold className="me-1.5 h-[17px] w-[17px]" />
            옵션 추가
          </Button>
        </Link>
      </PageHeader>
      <WidgetCard title="옵션 그룹" description="옵션을 바꾸면 그 옵션을 쓰는 모든 메뉴에 함께 적용됩니다. 메뉴에 붙이는 일은 메뉴 화면에서 해요.">
        <DataTable
          data={catalog?.groups ?? []}
          loading={!catalog}
          columns={columns}
          rowKey={(g) => g.id}
          onRowClick={(g) => router.push(`/admin/options/edit?id=${encodeURIComponent(g.id)}`)}
          searchText={(g) => `${g.name} ${g.choices.map((c) => c.name).join(" ")}`}
          searchPlaceholder="옵션, 선택지 이름"
          minWidth={720}
          empty="아직 옵션이 없어요."
        />
      </WidgetCard>
    </>
  );
}
