"use client";
// Small building blocks in the template's style: page header, panel, stat card, login card.
import { Title, Text } from "rizzui";
import cn from "@/lib/cn";
import { BRAND } from "@/lib/format";

export function PageHeader({ title, sub, children }: { title: string; sub?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-3 @container sm:flex-row sm:items-end sm:justify-between xl:mb-8">
      <div className="min-w-0">
        <Title as="h2" className="mb-1 text-[22px] lg:text-2xl 4xl:text-[26px]">
          {title}
        </Title>
        {sub && <Text className="text-gray-500">{sub}</Text>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

export function Panel({
  title,
  action,
  className,
  children,
}: {
  title?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={cn("min-w-0 rounded-lg border border-muted bg-gray-0 p-4 sm:p-5 lg:p-7", className)}>
      {(title || action) && (
        <div className="mb-4 flex items-center justify-between gap-3">
          {title && (
            <Title as="h3" className="text-base font-semibold sm:text-lg">
              {title}
            </Title>
          )}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function StatCard({
  icon,
  label,
  value,
  sub,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  sub?: string;
}) {
  return (
    <div className="flex min-w-0 items-start gap-4 rounded-lg border border-muted bg-gray-0 p-5 lg:p-6">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-primary-lighter text-primary [&>svg]:h-6 [&>svg]:w-6">
        {icon}
      </span>
      <div className="min-w-0">
        <Text className="text-gray-500">{label}</Text>
        <p className="mt-1 font-lexend text-xl font-semibold tabular-nums text-gray-900 2xl:text-2xl">{value}</p>
        {sub && <Text className="mt-1 text-xs text-gray-500">{sub}</Text>}
      </div>
    </div>
  );
}

/** Centered sign-in card, as on the template's sign-in pages. */
export function AuthCard({ title, sub, children }: { title: string; sub: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50 px-4 py-10">
      <div className="w-full max-w-md rounded-xl border border-muted bg-gray-0 p-8 shadow-sm md:p-10">
        <p className="mb-6 text-center font-lexend text-sm font-semibold tracking-wider text-primary">☕ {BRAND}</p>
        <Title as="h2" className="mb-2 text-center text-2xl">
          {title}
        </Title>
        <Text className="mb-8 text-center text-gray-500">{sub}</Text>
        {children}
      </div>
    </div>
  );
}

/** Table styled like the template's basic tables. */
export function Table({ head, children, className }: { head: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("custom-scrollbar max-w-full overflow-x-auto", className)}>
      <table className="w-full border-collapse whitespace-nowrap text-sm">
        <thead>
          <tr className="border-b border-muted bg-gray-50 text-left text-xs font-semibold uppercase tracking-wide text-gray-500 [&>th]:px-2 [&>th]:py-3 sm:[&>th]:px-3">
            {head}
          </tr>
        </thead>
        <tbody className="[&>tr]:border-b [&>tr]:border-muted/70 [&>tr:last-child]:border-0 [&_td]:px-2 [&_td]:py-3 sm:[&_td]:px-3">{children}</tbody>
      </table>
    </div>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-lg border border-dashed border-muted py-10 text-center text-gray-500">{children}</p>;
}
