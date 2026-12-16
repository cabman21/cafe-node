// Small pieces from the template: AvatarCard (core ui/avatar-card), status dots (order and
// product lists), empty states and loading skeletons.
import { Avatar, Empty, EmptyProductBoxIcon, Text } from "rizzui";
import cn from "@/lib/cn";

export function AvatarCard({
  src,
  name,
  description,
  className,
  avatarClassName,
}: {
  src?: string;
  name: string;
  description?: React.ReactNode;
  className?: string;
  avatarClassName?: string;
}) {
  return (
    <figure className={cn("flex min-w-0 items-center gap-3", className)}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" className={cn("h-12 w-12 shrink-0 rounded-lg bg-gray-100 object-cover", avatarClassName)} />
      ) : (
        <Avatar name={name} initials={name.slice(0, 1)} rounded="lg" className={cn("shrink-0 font-lexend", avatarClassName)} />
      )}
      <figcaption className="grid min-w-0 gap-0.5">
        <Text className="truncate font-lexend text-sm font-medium text-gray-900">{name}</Text>
        {description && <Text className="truncate text-[13px] text-gray-500">{description}</Text>}
      </figcaption>
    </figure>
  );
}

const TONE = {
  success: { dot: "bg-green", text: "text-green-dark", pill: "bg-green-lighter text-green-dark" },
  warning: { dot: "bg-orange", text: "text-orange-dark", pill: "bg-orange-lighter text-orange-dark" },
  danger: { dot: "bg-red", text: "text-red-dark", pill: "bg-red-lighter text-red-dark" },
  info: { dot: "bg-blue", text: "text-blue-dark", pill: "bg-blue-lighter text-blue-dark" },
  secondary: { dot: "bg-gray-400", text: "text-gray-600", pill: "bg-gray-100 text-gray-600" },
} as const;
export type Tone = keyof typeof TONE;

/** A coloured dot and a label, as in the template's status columns. */
export function StatusText({ tone, children, className }: { tone: Tone; children: React.ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center whitespace-nowrap", className)}>
      <span className={cn("h-2 w-2 shrink-0 rounded-full", TONE[tone].dot)} aria-hidden />
      <span className={cn("ms-2 font-medium", TONE[tone].text)}>{children}</span>
    </span>
  );
}

/** A rounded label, like the template's "Paid" pill. */
export function Pill({ tone, children, className }: { tone: Tone; children: React.ReactNode; className?: string }) {
  return <span className={cn("inline-flex items-center whitespace-nowrap rounded-3xl px-2.5 py-1 text-xs font-medium", TONE[tone].pill, className)}>{children}</span>;
}

export function EmptyBox({ text, children, className }: { text: string; children?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col items-center py-12", className)}>
      <Empty image={<EmptyProductBoxIcon />} text={text} textClassName="mt-4 text-gray-500" />
      {children && <div className="mt-6">{children}</div>}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-lg bg-gray-100", className)} />;
}
