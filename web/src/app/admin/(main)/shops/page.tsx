"use client";
// Shops, as the template's list page: counts above, the table with actions per row.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { PiCheckCircleDuotone, PiCopyBold, PiPauseCircleDuotone, PiPencilSimpleBold, PiPlusBold, PiQrCodeBold, PiStorefrontDuotone } from "react-icons/pi";
import { ActionIcon, Button, Tooltip } from "rizzui";
import type { ShopDto } from "@shared/types.ts";
import ShopQr, { customerLink } from "@/components/admin/shop-qr";
import { AvatarCard, StatusText } from "@/components/ui/bits";
import { MetricCard, WidgetCard } from "@/components/ui/cards";
import PageHeader from "@/components/ui/page-header";
import DataTable, { type Column } from "@/components/ui/table";
import { useModal } from "@/layouts/views";
import { get } from "@/lib/api";
import { count } from "@/lib/format";
import { fail, success } from "@/lib/notify";

function status(s: ShopDto) {
  if (!s.active) return <StatusText tone="secondary">운영 중지</StatusText>;
  if (s.paused) return <StatusText tone="warning">주문 일시 중지</StatusText>;
  if (!s.ordering) return <StatusText tone="info">영업시간 외</StatusText>;
  return <StatusText tone="success">주문 받는 중</StatusText>;
}

export default function AdminShops() {
  const router = useRouter();
  const { openModal, closeModal } = useModal();
  const [shops, setShops] = useState<ShopDto[]>();

  useEffect(() => {
    get<ShopDto[]>("/api/admin/shops").then(setShops, (e) => fail(e, "매장 목록을 불러오지 못했습니다."));
  }, []);

  async function copy(shop: ShopDto) {
    try {
      await navigator.clipboard.writeText(customerLink(shop));
      success(`${shop.name} 주문 링크를 복사했습니다.`);
    } catch {
      fail(undefined, `복사하지 못했습니다. 링크: ${customerLink(shop)}`);
    }
  }

  const columns: Column<ShopDto>[] = [
    {
      key: "name",
      title: "매장",
      sort: (s) => s.name,
      render: (s) => <AvatarCard name={s.name} description={s.address || "주소 없음"} />,
    },
    { key: "id", title: "코드", sort: (s) => s.id, render: (s) => <code className="rounded bg-gray-100 px-1.5 py-0.5 text-xs">{s.id}</code> },
    { key: "phone", title: "전화", render: (s) => s.phone || "-" },
    { key: "hours", title: "영업시간", render: (s) => (s.openTime === s.closeTime ? "24시간" : `${s.openTime} ~ ${s.closeTime}`) },
    { key: "status", title: "상태", render: status },
    {
      key: "actions",
      title: <span className="sr-only">동작</span>,
      align: "right",
      render: (s) => (
        <div className="flex items-center justify-end gap-2">
          <Tooltip content="주문 링크 복사" placement="top">
            <ActionIcon size="sm" variant="outline" aria-label={`${s.name} 주문 링크 복사`} onClick={() => void copy(s)}>
              <PiCopyBold className="h-4 w-4" />
            </ActionIcon>
          </Tooltip>
          <Tooltip content="QR 코드" placement="top">
            <ActionIcon size="sm" variant="outline" aria-label={`${s.name} QR 코드`} onClick={() => openModal({ view: <ShopQr shop={s} onClose={closeModal} />, size: "md" })}>
              <PiQrCodeBold className="h-4 w-4" />
            </ActionIcon>
          </Tooltip>
          <Tooltip content="수정" placement="top">
            <Link href={`/admin/shops/edit?id=${encodeURIComponent(s.id)}`} aria-label={`${s.name} 수정`}>
              <ActionIcon as="span" size="sm" variant="outline">
                <PiPencilSimpleBold className="h-4 w-4" />
              </ActionIcon>
            </Link>
          </Tooltip>
        </div>
      ),
    },
  ];

  const list = shops ?? [];
  const active = list.filter((s) => s.active);
  return (
    <>
      <PageHeader title="매장" breadcrumb={[{ name: "본사 관리", href: "/admin" }, { name: "매장" }]}>
        <Link href="/admin/shops/create" className="w-full @lg:w-auto">
          <Button as="span" className="w-full">
            <PiPlusBold className="me-1.5 h-[17px] w-[17px]" />
            매장 추가
          </Button>
        </Link>
      </PageHeader>
      <div className="mb-6 grid gap-5 sm:grid-cols-3 3xl:gap-8">
        <MetricCard title="운영 중인 매장" metric={`${count(active.length)}곳`} icon={<PiStorefrontDuotone />} iconClassName="bg-primary-lighter text-primary" />
        <MetricCard title="지금 주문 받는 매장" metric={`${count(list.filter((s) => s.ordering).length)}곳`} icon={<PiCheckCircleDuotone />} iconClassName="bg-green-lighter text-green-dark" />
        <MetricCard title="일시 중지 · 운영 중지" metric={`${count(active.filter((s) => s.paused).length)} · ${count(list.length - active.length)}곳`} icon={<PiPauseCircleDuotone />} iconClassName="bg-orange-lighter text-orange-dark" />
      </div>
      <WidgetCard title="매장 목록" description="QR 코드를 인쇄해 매장에 두면 손님이 찍어 바로 그 매장 메뉴로 들어갑니다.">
        <DataTable
          data={list}
          loading={!shops}
          columns={columns}
          rowKey={(s) => s.id}
          rowClassName={(s) => (s.active ? undefined : "opacity-60")}
          onRowClick={(s) => router.push(`/admin/shops/edit?id=${encodeURIComponent(s.id)}`)}
          searchText={(s) => `${s.name} ${s.id} ${s.address} ${s.phone}`}
          searchPlaceholder="매장 이름, 코드, 주소"
          empty="아직 매장이 없어요. 매장 추가를 눌러 첫 매장을 만드세요."
          minWidth={820}
        />
      </WidgetCard>
    </>
  );
}
