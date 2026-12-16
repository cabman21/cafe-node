// The template's WidgetCard and MetricCard (core components/cards), with the e-commerce
// stat cards' dashed footer.
import { Text, Title } from "rizzui";
import cn from "@/lib/cn";

export function WidgetCard({
  title,
  description,
  action,
  className,
  headerClassName,
  children,
}: {
  title?: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
  headerClassName?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={cn("min-w-0 rounded-lg border border-muted bg-gray-0 p-5 lg:p-7", className)}>
      {(title || action) && (
        <div className={cn("mb-4 flex items-start justify-between gap-3 lg:mb-5", headerClassName)}>
          <div className="min-w-0">
            {title && (
              <Title as="h3" className="text-base font-semibold sm:text-lg">
                {title}
              </Title>
            )}
            {description && <div className="mt-1.5 text-sm text-gray-500">{description}</div>}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

export function MetricCard({
  title,
  metric,
  icon,
  iconClassName,
  chart,
  className,
  children,
}: {
  title: string;
  metric: React.ReactNode;
  icon?: React.ReactNode;
  iconClassName?: string;
  chart?: React.ReactNode;
  className?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className={cn("min-w-0 rounded-lg border border-muted bg-gray-0 p-5 lg:p-6", className)}>
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center">
          {icon && (
            <div className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-gray-100 lg:h-12 lg:w-12 [&>svg]:h-6 [&>svg]:w-6", iconClassName)}>
              {icon}
            </div>
          )}
          <div className={cn("min-w-0", icon && "ps-3")}>
            <Text className="mb-0.5 truncate text-gray-500">{title}</Text>
            <Text className="font-lexend text-lg font-semibold tabular-nums text-gray-900 2xl:text-xl">{metric}</Text>
          </div>
        </div>
        {chart && <div className="h-12 w-20 shrink-0">{chart}</div>}
      </div>
      {children}
    </div>
  );
}

/** Dashed footer of a stat card: the change against the period before, and a note. */
export function MetricFooter({ change, children }: { change?: number | null; children: React.ReactNode }) {
  const has = change !== undefined && change !== null;
  return (
    <div className="mt-5 flex items-center border-t-2 border-dashed border-muted pt-4 leading-none text-gray-500">
      {has && (
        <span className={cn("me-1.5 font-medium tabular-nums", change >= 0 ? "text-green-dark" : "text-red")}>
          {change >= 0 ? "▲" : "▼"} {Math.abs(change).toFixed(1)}%
        </span>
      )}
      <span className="truncate text-sm">{children}</span>
    </div>
  );
}

/** Box with a title above, as on the template's order details page. */
export function TitledBox({ title, className, boxClassName, children }: { title: string; className?: string; boxClassName?: string; children: React.ReactNode }) {
  return (
    <div className={className}>
      <Title as="h3" className="mb-3.5 text-base font-semibold @5xl:mb-5 4xl:text-lg">
        {title}
      </Title>
      <div className={cn("rounded-lg border border-muted px-5 @sm:px-7 @5xl:rounded-xl", boxClassName)}>{children}</div>
    </div>
  );
}
