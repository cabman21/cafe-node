"use client";
// One business day with previous / next buttons (staff screens).
import { PiCaretLeftBold, PiCaretRightBold } from "react-icons/pi";
import { ActionIcon, Button, Input } from "rizzui";
import { addDays, todayKst } from "@/lib/format";

export default function DayStepper({ date, onDate }: { date: string; onDate: (d: string) => void }) {
  const today = todayKst();
  return (
    <div className="flex items-center gap-2">
      <ActionIcon variant="outline" aria-label="전날" onClick={() => onDate(addDays(date, -1))}>
        <PiCaretLeftBold className="h-4 w-4" />
      </ActionIcon>
      <Input type="date" aria-label="날짜" value={date} max={today} onChange={(e) => e.target.value && onDate(e.target.value)} />
      <ActionIcon variant="outline" aria-label="다음 날" disabled={date >= today} onClick={() => onDate(addDays(date, 1))}>
        <PiCaretRightBold className="h-4 w-4" />
      </ActionIcon>
      <Button variant="outline" onClick={() => onDate(today)} disabled={date === today}>
        오늘
      </Button>
    </div>
  );
}
