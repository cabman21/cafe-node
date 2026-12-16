"use client";
// Cart lines as in the template's checkout OrderProducts: photo, name, options, price, and
// optionally the quantity controls and remove button.
import { PiTrashBold } from "react-icons/pi";
import { ActionIcon, Text, Title } from "rizzui";
import QuantityInput from "@/components/ui/quantity-input";
import cn from "@/lib/cn";
import { MAX_QUANTITY, type PricedLine, useCart } from "@/lib/customer";
import { photo, won } from "@/lib/format";

export default function OrderProducts({ lines, controls = false, className, itemClassName }: { lines: PricedLine[]; controls?: boolean; className?: string; itemClassName?: string }) {
  const cart = useCart();
  return (
    <div className={cn("grid gap-5", className)}>
      {lines.map(({ line, menu, price, optionText }) => (
        <div key={line.key} className={cn("flex items-start gap-3", price === null && "opacity-60", itemClassName)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photo(menu.image)} alt="" className="h-16 w-16 shrink-0 rounded-lg bg-gray-100 object-cover" />
          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <Title as="h3" className="truncate text-sm font-medium">
                {menu.name}
                {!controls && <span className="ms-1 font-normal text-gray-500">× {line.quantity}</span>}
              </Title>
              <span className="shrink-0 text-sm font-semibold tabular-nums text-gray-900">{price === null ? "-" : won(price * line.quantity)}</span>
            </div>
            {optionText && <Text className="mt-0.5 truncate text-[13px] text-gray-500">{optionText}</Text>}
            {price === null && <Text className="mt-0.5 text-[13px] font-medium text-red">{menu.available ? "옵션이 바뀌었어요. 빼고 다시 담아 주세요." : "품절이에요. 빼 주세요."}</Text>}
            {controls && (
              <div className="mt-2.5 flex items-center justify-between">
                <QuantityInput value={line.quantity} max={MAX_QUANTITY} label={`${menu.name} 수량`} onChange={(q) => cart.setQuantity(line.key, q)} />
                <ActionIcon variant="text" size="sm" className="text-gray-500 hover:text-red" aria-label={`${menu.name} 빼기`} onClick={() => cart.remove(line.key)}>
                  <PiTrashBold className="h-4 w-4" />
                </ActionIcon>
              </div>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
