// Pictures for the sign-in banners, drawn with plain shapes (no figures in them).
import { PiChartBarDuotone, PiCoffeeDuotone, PiReceiptDuotone, PiStorefrontDuotone } from "react-icons/pi";

const BARS = [38, 52, 44, 70, 58, 82, 64, 90, 72, 60, 78, 96];

export function DashboardArt() {
  return (
    <div className="mx-auto w-full max-w-[560px] rounded-2xl border border-muted bg-gray-0 p-6 text-start shadow-xl" aria-hidden>
      <div className="mb-6 grid grid-cols-3 gap-3">
        {[
          { icon: <PiChartBarDuotone />, tone: "bg-primary-lighter text-primary" },
          { icon: <PiReceiptDuotone />, tone: "bg-blue-lighter text-blue-dark" },
          { icon: <PiStorefrontDuotone />, tone: "bg-green-lighter text-green-dark" },
        ].map((c, i) => (
          <div key={i} className="flex items-center gap-2.5 rounded-lg border border-muted p-3">
            <span className={`flex h-9 w-9 items-center justify-center rounded-lg [&>svg]:h-5 [&>svg]:w-5 ${c.tone}`}>{c.icon}</span>
            <span className="grid flex-1 gap-1.5">
              <span className="h-1.5 w-3/4 rounded-full bg-gray-200" />
              <span className="h-2.5 w-full rounded-full bg-gray-300" />
            </span>
          </div>
        ))}
      </div>
      <div className="flex h-44 items-end gap-2.5 border-b border-dashed border-muted">
        {BARS.map((h, i) => (
          <span key={i} className="flex-1 rounded-t bg-primary" style={{ height: `${h}%`, opacity: 0.35 + (h / 100) * 0.65 }} />
        ))}
      </div>
    </div>
  );
}

export function BoardArt() {
  const columns = [
    { dot: "bg-red", cards: 2 },
    { dot: "bg-orange", cards: 3 },
    { dot: "bg-blue", cards: 1 },
  ];
  return (
    <div className="mx-auto grid w-full max-w-[560px] grid-cols-3 gap-3 text-start" aria-hidden>
      {columns.map((c, i) => (
        <div key={i} className="rounded-xl border border-muted bg-gray-0 p-3 shadow-lg">
          <div className="mb-3 flex items-center gap-2">
            <span className={`h-2.5 w-2.5 rounded-full ${c.dot}`} />
            <span className="h-2 w-12 rounded-full bg-gray-300" />
          </div>
          <div className="grid gap-2.5">
            {Array.from({ length: c.cards }, (_, k) => (
              <div key={k} className="rounded-lg border border-muted p-2.5">
                <div className="mb-2 flex items-center justify-between">
                  <span className="h-3.5 w-10 rounded bg-gray-800" />
                  <PiCoffeeDuotone className="h-4 w-4 text-primary" />
                </div>
                <span className="mb-1.5 block h-1.5 w-full rounded-full bg-gray-200" />
                <span className="block h-1.5 w-2/3 rounded-full bg-gray-200" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
