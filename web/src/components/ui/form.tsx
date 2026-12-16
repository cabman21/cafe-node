"use client";
// The template's create/edit form parts: FormNav (sticky section tabs that follow the scroll),
// FormGroup (section: title and help on the left, fields on the right) and FormFooter (sticky
// bottom bar with the buttons).
import { useEffect, useState } from "react";
import { Button } from "rizzui";
import cn from "@/lib/cn";

export function FormNav({ items }: { items: { id: string; label: string }[] }) {
  const [active, setActive] = useState(items[0]?.id);
  useEffect(() => {
    const seen = new Map<string, boolean>();
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) seen.set(e.target.id, e.isIntersecting);
        const first = items.find((i) => seen.get(i.id));
        if (first) setActive(first.id);
      },
      { rootMargin: "-140px 0px -55% 0px" },
    );
    items.forEach((i) => {
      const el = document.getElementById(i.id);
      if (el) io.observe(el);
    });
    return () => io.disconnect();
  }, [items]);

  return (
    <div className="sticky top-[68px] z-20 -mx-4 border-b border-gray-300 bg-gray-0 px-4 font-medium text-gray-500 md:-mx-5 md:px-5 lg:-mx-6 lg:px-6 2xl:top-20 3xl:-mx-8 3xl:px-8">
      <div className="custom-scrollbar flex gap-5 overflow-x-auto md:gap-7 lg:gap-10">
        {items.map((tab) => (
          <a
            key={tab.id}
            href={`#${tab.id}`}
            onClick={(e) => {
              e.preventDefault();
              const el = document.getElementById(tab.id);
              if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 140, behavior: "smooth" });
              setActive(tab.id);
            }}
            className={cn(
              "relative shrink-0 cursor-pointer whitespace-nowrap py-4 hover:text-gray-1000",
              active === tab.id && "font-semibold text-gray-1000 before:absolute before:bottom-0 before:left-0 before:h-0.5 before:w-full before:bg-gray-1000",
            )}
          >
            {tab.label}
          </a>
        ))}
      </div>
    </div>
  );
}

export function FormGroup({
  id,
  title,
  description,
  className,
  children,
}: {
  id?: string;
  title: string;
  description?: React.ReactNode;
  className?: string;
  children?: React.ReactNode;
}) {
  return (
    <div id={id} className={cn("grid gap-5 pt-7 @container @2xl:pt-9 @3xl:grid-cols-12 @3xl:pt-11", className)}>
      <div className="col-span-full @4xl:col-span-4">
        <h4 className="text-base font-medium text-gray-900">{title}</h4>
        {description && <p className="mt-2 text-sm text-gray-500">{description}</p>}
      </div>
      {children && <div className="col-span-full grid min-w-0 grid-cols-1 gap-4 @2xl:grid-cols-2 @4xl:col-span-8 @4xl:gap-5 xl:gap-7">{children}</div>}
    </div>
  );
}

/** Sections of a create/edit form, divided by dashed lines. */
export function FormSections({ children }: { children: React.ReactNode }) {
  return <div className="mb-10 grid gap-7 divide-y divide-dashed divide-gray-200 @2xl:gap-9 @3xl:gap-11">{children}</div>;
}

export function FormFooter({
  submitText,
  altText = "취소",
  onAlt,
  busy,
  disabled,
  children,
}: {
  submitText: string;
  altText?: string;
  onAlt: () => void;
  busy?: boolean;
  disabled?: boolean;
  /** On the left, e.g. a delete button. */
  children?: React.ReactNode;
}) {
  return (
    <div className="sticky bottom-0 left-0 right-0 z-10 -mx-4 -mb-6 flex items-center justify-between gap-3 border-t border-muted bg-gray-0 px-4 py-4 md:-mx-5 md:px-5 lg:-mx-6 lg:-mb-8 lg:px-6 3xl:-mx-8 3xl:px-8">
      <div>{children}</div>
      <div className="flex items-center gap-3 @sm:gap-4">
        <Button variant="outline" onClick={onAlt} className="w-full @xl:w-auto">
          {altText}
        </Button>
        <Button type="submit" isLoading={busy} disabled={disabled} className="w-full @xl:w-auto">
          {submitText}
        </Button>
      </div>
    </div>
  );
}
