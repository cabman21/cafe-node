"use client";
// This shop's sales for one business day. Today's figures follow new orders live.
import { useEffect, useRef, useState } from "react";
import { PiCaretLeftBold, PiCaretRightBold } from "react-icons/pi";
import { ActionIcon, Button, Input } from "rizzui";
import type { SalesReport } from "@shared/types.ts";
import SalesReportView from "@/components/sales-report";
import { useStaff } from "@/components/staff-context";
import { PageHeader } from "@/components/ui";
import { get } from "@/lib/api";
import { addDays, periodText, todayKst } from "@/lib/format";
import { fail } from "@/lib/notify";

export default function StaffSales() {
  const { shop, changes } = useStaff();
  const [date, setDate] = useState(todayKst);
  const [report, setReport] = useState<SalesReport>();
  const seq = useRef(0);
  const today = todayKst();
  // Order changes only matter for today's figures; at most one reload a second.
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (date !== today) return;
    const t = setTimeout(() => setTick((n) => n + 1), 1000);
    return () => clearTimeout(t);
  }, [changes, date, today]);

  useEffect(() => {
    const mine = ++seq.current;
    get<SalesReport>(`/api/staff/sales?from=${date}&to=${date}`, "매출을 불러오지 못했습니다.").then(
      (r) => mine === seq.current && setReport(r),
      (e) => mine === seq.current && fail(e, "매출을 불러오지 못했습니다."),
    );
  }, [date, tick]);

  return (
    <>
      <PageHeader title="매출" sub={`${periodText(date, date)} · ${shop.name}`}>
        <ActionIcon variant="outline" aria-label="전날" onClick={() => setDate(addDays(date, -1))}>
          <PiCaretLeftBold className="h-4 w-4" />
        </ActionIcon>
        <Input type="date" aria-label="날짜" value={date} max={today} onChange={(e) => e.target.value && setDate(e.target.value)} />
        <ActionIcon variant="outline" aria-label="다음 날" disabled={date >= today} onClick={() => setDate(addDays(date, 1))}>
          <PiCaretRightBold className="h-4 w-4" />
        </ActionIcon>
        <Button variant="outline" onClick={() => setDate(today)} disabled={date === today}>
          오늘
        </Button>
      </PageHeader>
      {report && <SalesReportView report={report} perShop={false} />}
    </>
  );
}
