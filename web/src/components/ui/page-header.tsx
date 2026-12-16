// The template's PageHeader (app/shared/page-header) with its circle-separated Breadcrumb.
import Link from "next/link";
import { Fragment } from "react";
import { Title } from "rizzui";
import cn from "@/lib/cn";

export type Crumb = { name: string; href?: string };

export function Breadcrumb({ items, className }: { items: Crumb[]; className?: string }) {
  return (
    <nav aria-label="현재 위치" className={cn("flex flex-wrap items-center gap-2.5", className)}>
      {items.map((item, i) => (
        <Fragment key={item.name + i}>
          {i > 0 && <span className="h-1 w-1 rounded-full bg-gray-300" aria-hidden />}
          {item.href ? (
            <Link href={item.href} className="font-medium text-gray-700 hover:text-gray-900">
              {item.name}
            </Link>
          ) : (
            <span className="font-medium text-gray-500" aria-current={i === items.length - 1 ? "page" : undefined}>
              {item.name}
            </span>
          )}
        </Fragment>
      ))}
    </nav>
  );
}

export default function PageHeader({
  title,
  breadcrumb,
  className,
  children,
}: {
  title: React.ReactNode;
  breadcrumb: Crumb[];
  className?: string;
  children?: React.ReactNode;
}) {
  return (
    <header className={cn("mb-6 @container xs:-mt-2 lg:mb-7", className)}>
      <div className="flex flex-col @lg:flex-row @lg:items-center @lg:justify-between">
        <div className="min-w-0">
          <Title as="h2" className="mb-2 text-[22px] lg:text-2xl 4xl:text-[26px]">
            {title}
          </Title>
          <Breadcrumb items={breadcrumb} />
        </div>
        {children && <div className="mt-4 flex flex-wrap items-center gap-3 @lg:mt-0 @lg:shrink-0">{children}</div>}
      </div>
    </header>
  );
}
