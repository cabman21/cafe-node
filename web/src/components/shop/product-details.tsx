"use client";
// Menu details in a modal, laid out like the template's product details page: the photo, then
// the summary with the options (as its size picker), quantity and "장바구니 담기".
import { useMemo, useState } from "react";
import { PiShoppingCartSimple, PiXBold } from "react-icons/pi";
import { ActionIcon, Button, Text, Title } from "rizzui";
import type { Menu, OptionGroup, OptionPicks } from "@shared/types.ts";
import QuantityInput from "@/components/ui/quantity-input";
import cn from "@/lib/cn";
import { MAX_QUANTITY, unitPrice, useCart } from "@/lib/customer";
import { photo, won } from "@/lib/format";
import { notify, success } from "@/lib/notify";

const firstPicks = (menu: Menu): OptionPicks =>
  Object.fromEntries(menu.options.map((g) => [g.id, g.type === "single" && g.choices[0] ? [g.choices[0].id] : []]));

function OptionPicker({ group, picked, onChange }: { group: OptionGroup; picked: string[]; onChange: (ids: string[]) => void }) {
  const full = group.type === "multi" && group.max !== undefined && picked.length >= group.max;
  return (
    <div role="group" aria-labelledby={`opt-${group.id}`} className="pt-5">
      <div className="mb-3 flex w-full items-center justify-between">
        <Title as="h6" id={`opt-${group.id}`} className="font-inter text-sm font-medium">
          {group.name}
        </Title>
        <Text className="text-xs text-gray-500">{group.type === "single" ? "1개 선택" : group.max ? `최대 ${group.max}개` : "여러 개 선택"}</Text>
      </div>
      <div className="flex flex-wrap gap-2.5">
        {group.choices.map((c) => {
          const on = picked.includes(c.id);
          const disabled = !on && full;
          return (
            <label
              key={c.id}
              className={cn(
                "relative flex cursor-pointer items-center gap-1.5 rounded-md border border-muted px-3 py-2 text-sm transition-colors hover:border-gray-900 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary/40",
                on && "border-primary bg-primary-lighter/60 font-medium text-gray-900 ring-1 ring-primary",
                disabled && "cursor-not-allowed opacity-40 hover:border-muted",
              )}
            >
              <input
                type={group.type === "single" ? "radio" : "checkbox"}
                name={group.id}
                className="sr-only"
                checked={on}
                disabled={disabled}
                onChange={() => onChange(group.type === "single" ? [c.id] : on ? picked.filter((x) => x !== c.id) : [...picked, c.id])}
              />
              {c.name}
              {c.price > 0 && <span className="text-xs text-gray-500">+{won(c.price)}</span>}
            </label>
          );
        })}
      </div>
    </div>
  );
}

export default function ProductDetails({ menu, onClose, canOrder }: { menu: Menu; onClose: () => void; canOrder: boolean }) {
  const cart = useCart();
  const [picks, setPicks] = useState<OptionPicks>(() => firstPicks(menu));
  const [quantity, setQuantity] = useState(1);
  const price = useMemo(() => unitPrice(menu, picks), [menu, picks]);

  function add() {
    const ok = cart.add(menu.id, picks, quantity);
    if (ok) success(`${menu.name}을(를) 장바구니에 담았어요.`);
    else notify(`같은 메뉴는 ${MAX_QUANTITY}개까지 담을 수 있어요.`);
    onClose();
  }

  return (
    <div className="relative @container">
      <ActionIcon variant="text" size="sm" onClick={onClose} aria-label="닫기" className="absolute end-3 top-3 z-10 rounded-full bg-white/80 backdrop-blur">
        <PiXBold className="h-4 w-4" />
      </ActionIcon>
      <div className="grid @2xl:grid-cols-2">
        <div className="bg-gray-100 @2xl:rounded-s-xl">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photo(menu.image)} alt={menu.name} className="aspect-[4/3] w-full object-cover @2xl:aspect-square @2xl:h-full @2xl:rounded-s-xl" />
        </div>
        <div className="flex max-h-[80vh] flex-col p-5 @lg:p-7">
          <div className="custom-scrollbar flex-1 overflow-y-auto pe-1">
            <div className="border-b border-muted pb-5">
              <div className="mb-2 flex items-center gap-2">
                <Title as="h2" className="text-2xl font-bold">
                  {menu.name}
                </Title>
                {menu.badge && (
                  <span className={cn("rounded-md px-2 py-0.5 font-lexend text-xs font-semibold text-white", menu.badge === "NEW" ? "bg-green" : "bg-orange")}>{menu.badge}</span>
                )}
              </div>
              <Text className="text-base leading-relaxed text-gray-600">{menu.description}</Text>
              <div className="mt-4 font-lexend text-2xl font-semibold tabular-nums text-gray-900">{won(menu.price)}</div>
              <div className="mt-1 text-sm font-medium text-green-dark">{menu.category} · 매장 가격 동일</div>
            </div>
            {menu.options.map((g) => (
              <OptionPicker key={g.id} group={g} picked={picks[g.id] ?? []} onChange={(ids) => setPicks({ ...picks, [g.id]: ids })} />
            ))}
            <div className="flex items-center justify-between pt-6">
              <Title as="h6" className="font-inter text-sm font-medium">
                수량
              </Title>
              <QuantityInput value={quantity} max={MAX_QUANTITY} label="수량" onChange={setQuantity} />
            </div>
          </div>
          {!canOrder && <Text className="mt-4 rounded-md bg-orange-lighter px-3 py-2 text-sm text-orange-dark">지금은 주문을 받지 않아요. 담아 두었다가 나중에 주문할 수 있어요.</Text>}
          <Button size="xl" className="mt-4 h-12 w-full text-base" disabled={price === null} onClick={add}>
            <PiShoppingCartSimple className="me-2 h-5 w-5" />
            {price === null ? "옵션을 골라 주세요" : `${won(price * quantity)} 장바구니 담기`}
          </Button>
        </div>
      </div>
    </div>
  );
}
