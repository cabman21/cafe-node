"use client";
// The template's controlled table: search and filters above (table-filter), the "modern" rows
// (app/shared/table), pagination below (table-pagination). Columns can sort.
import { useEffect, useMemo, useState } from "react";
import { PiCaretDownBold, PiCaretLeftBold, PiCaretRightBold, PiCaretUpBold, PiMagnifyingGlassBold } from "react-icons/pi";
import { Input } from "rizzui";
import cn from "@/lib/cn";

export const tableClass =
  "w-full min-w-full border-collapse text-sm [&_thead]:bg-gray-100 [&_th]:whitespace-nowrap [&_th:not(.text-end):not(.text-center)]:text-start [&_th]:text-gray-500 [&_th]:tracking-wider [&_th]:uppercase [&_th]:font-semibold [&_th]:text-xs [&_th]:p-3 [&_tbody_tr]:border-b [&_tbody_tr]:border-muted/70 hover:[&_tbody_tr]:bg-gray-50 [&_td]:py-4 [&_td]:px-3 [&_td]:text-gray-700";

export type Column<T> = {
  key: string;
  title: React.ReactNode;
  render: (row: T, index: number) => React.ReactNode;
  /** Sort by this value when the header is clicked. */
  sort?: (row: T) => number | string;
  align?: "left" | "right" | "center";
  className?: string;
};

/** Page numbers with gaps: 1 … 4 5 6 … 12. */
function pages(current: number, total: number): (number | "gap")[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const out: (number | "gap")[] = [1];
  const from = Math.max(2, current - 1);
  const to = Math.min(total - 1, current + 1);
  if (from > 2) out.push("gap");
  for (let p = from; p <= to; p++) out.push(p);
  if (to < total - 1) out.push("gap");
  out.push(total);
  return out;
}

export function TablePagination({ current, total, pageSize, onChange }: { current: number; total: number; pageSize: number; onChange: (page: number) => void }) {
  const last = Math.max(1, Math.ceil(total / pageSize));
  if (last <= 1) return null;
  const item = "inline-flex h-8 min-w-8 items-center justify-center rounded-md border px-2 text-sm font-medium transition-colors";
  return (
    <div className="mt-5 flex items-center justify-center xs:mt-6 sm:justify-between">
      <div className="hidden text-gray-500 sm:inline-flex">
        {current} / {last} 페이지 · 전체 {total.toLocaleString("ko-KR")}개
      </div>
      <nav aria-label="페이지" className="flex items-center gap-1.5">
        <button type="button" className={cn(item, "border-transparent text-gray-500 hover:text-gray-900 disabled:opacity-40")} disabled={current === 1} onClick={() => onChange(current - 1)} aria-label="이전 페이지">
          <PiCaretLeftBold className="h-4 w-4" />
        </button>
        {pages(current, last).map((p, i) =>
          p === "gap" ? (
            <span key={`gap${i}`} className="px-1 text-gray-400">
              …
            </span>
          ) : (
            <button
              key={p}
              type="button"
              onClick={() => onChange(p)}
              aria-current={p === current ? "page" : undefined}
              className={cn(item, p === current ? "border-primary bg-primary text-primary-foreground" : "border-muted text-gray-700 hover:border-gray-900 hover:text-gray-900")}
            >
              {p}
            </button>
          ),
        )}
        <button type="button" className={cn(item, "border-transparent text-gray-500 hover:text-gray-900 disabled:opacity-40")} disabled={current === last} onClick={() => onChange(current + 1)} aria-label="다음 페이지">
          <PiCaretRightBold className="h-4 w-4" />
        </button>
      </nav>
    </div>
  );
}

export default function DataTable<T>({
  data,
  columns,
  rowKey,
  rowClassName,
  onRowClick,
  pageSize = 10,
  searchText,
  searchPlaceholder = "검색",
  filters,
  empty = "자료가 없습니다.",
  minWidth = 640,
  loading = false,
}: {
  data: T[];
  columns: Column<T>[];
  rowKey: (row: T) => string | number;
  rowClassName?: (row: T) => string | undefined;
  /** Makes the whole row a link-like target (e.g. to the details page). */
  onRowClick?: (row: T) => void;
  pageSize?: number;
  searchText?: (row: T) => string;
  searchPlaceholder?: string;
  filters?: React.ReactNode;
  empty?: React.ReactNode;
  minWidth?: number;
  loading?: boolean;
}) {
  const [term, setTerm] = useState("");
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState<{ key: string; asc: boolean }>();

  const rows = useMemo(() => {
    const q = term.trim().toLowerCase();
    let out = q && searchText ? data.filter((r) => searchText(r).toLowerCase().includes(q)) : data;
    const col = sort && columns.find((c) => c.key === sort.key);
    if (col?.sort) {
      const by = col.sort;
      out = [...out].sort((a, b) => {
        const x = by(a);
        const y = by(b);
        const d = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), "ko");
        return sort!.asc ? d : -d;
      });
    }
    return out;
  }, [data, term, searchText, sort, columns]);
  const last = Math.max(1, Math.ceil(rows.length / pageSize));
  useEffect(() => {
    if (page > last) setPage(last);
  }, [page, last]);
  const shown = rows.slice((page - 1) * pageSize, page * pageSize);
  const align = (a?: Column<T>["align"]) => (a === "right" ? "text-end" : a === "center" ? "text-center" : "text-start");

  return (
    <div className="min-w-0">
      {(searchText || filters) && (
        <div className="mb-4 flex flex-wrap items-center gap-3">
          {searchText && (
            <Input
              type="search"
              aria-label={searchPlaceholder}
              placeholder={searchPlaceholder}
              value={term}
              onClear={() => setTerm("")}
              onChange={(e) => {
                setTerm(e.target.value);
                setPage(1);
              }}
              inputClassName="h-9"
              clearable
              prefix={<PiMagnifyingGlassBold className="h-4 w-4" />}
              className="w-full sm:w-64"
            />
          )}
          {filters}
        </div>
      )}
      <div className="custom-scrollbar relative max-w-full overflow-x-auto">
        <table className={tableClass} style={{ minWidth }}>
          <thead>
            <tr>
              {columns.map((c) => (
                <th key={c.key} className={cn(align(c.align), c.className)} aria-sort={sort?.key === c.key ? (sort.asc ? "ascending" : "descending") : undefined}>
                  {c.sort ? (
                    <button
                      type="button"
                      className="inline-flex items-center gap-1 uppercase tracking-wider hover:text-gray-900"
                      onClick={() => setSort((s) => (s?.key === c.key ? { key: c.key, asc: !s.asc } : { key: c.key, asc: false }))}
                    >
                      {c.title}
                      <span className="flex flex-col text-[8px] leading-[6px]" aria-hidden>
                        <PiCaretUpBold className={cn(sort?.key === c.key && sort.asc ? "text-gray-900" : "text-gray-300")} />
                        <PiCaretDownBold className={cn(sort?.key === c.key && !sort.asc ? "text-gray-900" : "text-gray-300")} />
                      </span>
                    </button>
                  ) : (
                    c.title
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              Array.from({ length: 4 }, (_, i) => (
                <tr key={i}>
                  <td colSpan={columns.length}>
                    <div className="h-6 animate-pulse rounded bg-gray-100" />
                  </td>
                </tr>
              ))
            ) : shown.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="!py-12 text-center !text-gray-500">
                  {term ? `"${term}"에 맞는 항목이 없어요.` : empty}
                </td>
              </tr>
            ) : (
              shown.map((row, i) => (
                <tr
                  key={rowKey(row)}
                  className={cn(onRowClick && "cursor-pointer", rowClassName?.(row))}
                  onClick={onRowClick ? (e) => !(e.target as HTMLElement).closest("button, a, input, label") && onRowClick(row) : undefined}
                >
                  {columns.map((c) => (
                    <td key={c.key} className={cn(align(c.align), c.className)}>
                      {c.render(row, (page - 1) * pageSize + i)}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      <TablePagination current={Math.min(page, last)} total={rows.length} pageSize={pageSize} onChange={setPage} />
    </div>
  );
}
