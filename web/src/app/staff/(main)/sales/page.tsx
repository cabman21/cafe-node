"use client";
// This shop's sales for one business day, compared with the day before. Today's figures
// follow new orders live.
import { useEffect, useRef, useState } from "react";
import type { Menu, SalesReport } from "@shared/types.ts";
import DayStepper from "@/components/day-stepper";
import SalesDashboard from "@/components/sales/dashboard";
import { useStaff } from "@/components/staff/context";
import { Skeleton } from "@/components/ui/bits";
import PageHeader from "@/components/ui/page-header";
import { get } from "@/lib/api";
import { addDays, periodText, photo, todayKst } from "@/lib/format";
import { fail } from "@/lib/notify";

export default function StaffSales() {
  const { shop, changes } = useStaff();
  const [date, setDate] = useState(todayKst);
  const [report, setReport] = useState<{ now: SalesReport; before: SalesReport }>();
  const [photos, setPhotos] = useState<Map<number, string>>();
  const seq = useRef(0);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    get<Menu[]>(`/api/menus?shop=${encodeURIComponent(shop.id)}`).then((m) => setPhotos(new Map(m.map((x) => [x.id, photo(x.image)]))), () => undefined);
  }, [shop.id]);
  useEffect(() => {
    if (date !== todayKst()) return;
    const t = setTimeout(() => setTick((n) => n + 1), 1000);
    return () => clearTimeout(t);
  }, [changes, date]);
  useEffect(() => {
    const mine = ++seq.current;
    const before = addDays(date, -1);
    Promise.all([
      get<SalesReport>(`/api/staff/sales?from=${date}&to=${date}`, "매출을 불러오지 못했습니다."),
      get<SalesReport>(`/api/staff/sales?from=${before}&to=${before}`, "매출을 불러오지 못했습니다."),
    ]).then(
      ([now, prev]) => mine === seq.current && setReport({ now, before: prev }),
      (e) => mine === seq.current && fail(e, "매출을 불러오지 못했습니다."),
    );
  }, [date, tick]);

  return (
    <>
      <PageHeader title="매출" breadcrumb={[{ name: shop.name, href: "/staff" }, { name: "매출" }, { name: periodText(date, date) }]}>
        <DayStepper date={date} onDate={setDate} />
      </PageHeader>
      {report ? <SalesDashboard report={report.now} previous={report.before} compareLabel="전날 대비" photos={photos} /> : <Skeleton className="h-96" />}
    </>
  );
}
