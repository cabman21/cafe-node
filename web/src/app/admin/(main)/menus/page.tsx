"use client";
// The menu, as the template's product list: filters and search above, one row per menu with
// its photo, price and options; arrows move it in the order customers see.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { PiArrowDownBold, PiArrowUpBold, PiPencilSimpleBold, PiPlusBold } from "react-icons/pi";
import { ActionIcon, Button, Select, Tooltip } from "rizzui";
import type { AdminMenu, Catalog } from "@shared/types.ts";
import { AvatarCard, Pill, StatusText } from "@/components/ui/bits";
import { WidgetCard } from "@/components/ui/cards";
import PageHeader from "@/components/ui/page-header";
import DataTable, { type Column } from "@/components/ui/table";
import { get, send } from "@/lib/api";
import { count, photo, won } from "@/lib/format";
import { fail } from "@/lib/notify";

const ALL = "all";
const STATES = [
  { value: ALL, label: "전체 상태" },
  { value: "on", label: "판매 중" },
  { value: "off", label: "판매 종료" },
];

export default function AdminMenus() {
  const router = useRouter();
  const [catalog, setCatalog] = useState<Catalog>();
  const [category, setCategory] = useState(ALL);
  const [state, setState] = useState(ALL);
  const [moving, setMoving] = useState(false);

  useEffect(() => {
    get<Catalog>("/api/admin/catalog").then(setCatalog, (e) => fail(e, "메뉴를 불러오지 못했습니다."));
  }, []);

  async function move(menu: AdminMenu, direction: -1 | 1) {
    setMoving(true);
    try {
      const menus = await send<AdminMenu[]>(`/api/admin/menus/${menu.id}/move`, "POST", { direction }, "순서를 바꾸지 못했습니다.");
      setCatalog((c) => c && { ...c, menus });
    } catch (e) {
      fail(e, "순서를 바꾸지 못했습니다.");
    } finally {
      setMoving(false);
    }
  }

  const menus = catalog?.menus ?? [];
  const categories = [...new Set(menus.map((m) => m.category))];
  const groupName = useMemo(() => new Map(catalog?.groups.map((g) => [g.id, g.name])), [catalog]);
  const shown = menus.filter((m) => (category === ALL || m.category === category) && (state === ALL || (state === "on") === m.active));
  // Moving only makes sense within the whole list's order, so the arrows need an unfiltered category view.
  const index = new Map(menus.map((m, i) => [m.id, i]));
  const sameCategory = (m: AdminMenu, d: -1 | 1) => menus[index.get(m.id)! + d]?.category === m.category;

  const columns: Column<AdminMenu>[] = [
    {
      key: "order",
      title: "순서",
      className: "w-20",
      render: (m) => (
        <div className="flex gap-1">
          <ActionIcon size="sm" variant="text" aria-label={`${m.name} 위로`} disabled={moving || !sameCategory(m, -1)} onClick={() => void move(m, -1)}>
            <PiArrowUpBold className="h-4 w-4" />
          </ActionIcon>
          <ActionIcon size="sm" variant="text" aria-label={`${m.name} 아래로`} disabled={moving || !sameCategory(m, 1)} onClick={() => void move(m, 1)}>
            <PiArrowDownBold className="h-4 w-4" />
          </ActionIcon>
        </div>
      ),
    },
    {
      key: "name",
      title: "메뉴",
      sort: (m) => m.name,
      render: (m) => <AvatarCard src={photo(m.image)} name={m.name} description={m.description || "설명 없음"} className="max-w-[280px]" />,
    },
    { key: "category", title: "분류", sort: (m) => m.category, render: (m) => m.category },
    { key: "price", title: "가격", align: "right", sort: (m) => m.price, render: (m) => <span className="font-medium text-gray-900">{won(m.price)}</span> },
    { key: "badge", title: "배지", render: (m) => (m.badge ? <Pill tone={m.badge === "NEW" ? "info" : "warning"}>{m.badge}</Pill> : <span className="text-gray-400">-</span>) },
    {
      key: "options",
      title: "옵션",
      render: (m) => <span className="block max-w-[200px] truncate text-gray-600">{m.groupIds.map((g) => groupName.get(g) ?? g).join(", ") || "-"}</span>,
    },
    { key: "status", title: "상태", render: (m) => (m.active ? <StatusText tone="success">판매 중</StatusText> : <StatusText tone="secondary">판매 종료</StatusText>) },
    {
      key: "actions",
      title: <span className="sr-only">동작</span>,
      align: "right",
      render: (m) => (
        <Tooltip content="수정" placement="top">
          <Link href={`/admin/menus/edit?id=${m.id}`} aria-label={`${m.name} 수정`}>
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
      <PageHeader title="메뉴·가격" breadcrumb={[{ name: "본사 관리", href: "/admin" }, { name: "메뉴·가격" }]}>
        <Link href="/admin/menus/create" className="w-full @lg:w-auto">
          <Button as="span" className="w-full">
            <PiPlusBold className="me-1.5 h-[17px] w-[17px]" />
            메뉴 추가
          </Button>
        </Link>
      </PageHeader>
      <WidgetCard
        title={`메뉴 ${count(menus.filter((m) => m.active).length)}개 판매 중`}
        description="모든 매장이 같은 메뉴를 같은 가격으로 팝니다. 화살표로 손님 화면에 나오는 순서를 바꿔요 (같은 분류 안에서)."
      >
        <DataTable
          data={shown}
          loading={!catalog}
          columns={columns}
          rowKey={(m) => m.id}
          rowClassName={(m) => (m.active ? undefined : "opacity-60")}
          onRowClick={(m) => router.push(`/admin/menus/edit?id=${m.id}`)}
          searchText={(m) => `${m.name} ${m.category} ${m.description}`}
          searchPlaceholder="메뉴 이름, 분류"
          pageSize={20}
          minWidth={900}
          empty="조건에 맞는 메뉴가 없어요."
          filters={
            <>
              <Select
                aria-label="분류"
                options={[{ value: ALL, label: "전체 분류" }, ...categories.map((c) => ({ value: c, label: c }))]}
                value={category}
                onChange={(v: string) => setCategory(v)}
                getOptionValue={(o) => o.value}
                displayValue={(v: string) => (v === ALL ? "전체 분류" : v)}
                className="w-full sm:w-40"
                selectClassName="h-9"
              />
              <Select
                aria-label="상태"
                options={STATES}
                value={state}
                onChange={(v: string) => setState(v)}
                getOptionValue={(o) => o.value}
                displayValue={(v: string) => STATES.find((s) => s.value === v)?.label}
                className="w-full sm:w-36"
                selectClassName="h-9"
              />
            </>
          }
        />
      </WidgetCard>
    </>
  );
}
