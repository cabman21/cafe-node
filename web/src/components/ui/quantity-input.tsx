// The template's cart QuantityInput.
import { PiMinusBold, PiPlusBold } from "react-icons/pi";
import { ActionIcon } from "rizzui";
import cn from "@/lib/cn";

export default function QuantityInput({
  value,
  onChange,
  min = 1,
  max,
  label,
  className,
}: {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max: number;
  /** For screen readers: what is counted. */
  label: string;
  className?: string;
}) {
  return (
    <div className={cn("inline-flex items-center rounded-lg border border-muted px-1.5 hover:border-gray-1000", className)}>
      <ActionIcon size="sm" variant="flat" className="h-auto px-1 py-[5px]" aria-label={`${label} 줄이기`} disabled={value <= min} onClick={() => onChange(value - 1)}>
        <PiMinusBold className="h-4 w-4" />
      </ActionIcon>
      <output className="w-10 text-center font-medium tabular-nums sm:w-14" aria-label={label}>
        {value}
      </output>
      <ActionIcon size="sm" variant="flat" className="h-auto px-1 py-1.5" aria-label={`${label} 늘리기`} disabled={value >= max} onClick={() => onChange(value + 1)}>
        <PiPlusBold className="h-3.5 w-3.5" />
      </ActionIcon>
    </div>
  );
}
