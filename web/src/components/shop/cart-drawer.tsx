"use client";
// The template's cart drawer: the cart lines with controls, and a checkout bar with the total.
import Link from "next/link";
import { Button, EmptyProductBoxIcon, Text, Title } from "rizzui";
import { DrawerHeader } from "@/layouts/views";
import { priceCart, useCart } from "@/lib/customer";
import { won } from "@/lib/format";
import OrderProducts from "./order-products";
import { useShop } from "./context";

export default function CartDrawerView({ onClose }: { onClose: () => void }) {
  const cart = useCart();
  const { menus } = useShop();
  const lines = priceCart(cart.lines, menus);
  const total = lines.reduce((n, l) => n + (l.price ?? 0) * l.line.quantity, 0);

  return (
    <div className="flex h-full w-full flex-col">
      <DrawerHeader title={`장바구니 (${cart.count})`} onClose={onClose} />
      {lines.length === 0 ? (
        <>
          <div className="grid flex-1 place-content-center">
            <EmptyProductBoxIcon className="mx-auto h-auto w-40 text-gray-400" />
            <Title as="h5" className="mt-6 text-center">
              장바구니가 비어 있어요
            </Title>
            <Text className="mt-1 text-center text-gray-500">메뉴를 골라 담아 주세요.</Text>
          </div>
          <div className="px-4 py-5">
            <Button className="w-full" variant="flat" onClick={onClose}>
              메뉴 보러 가기
            </Button>
          </div>
        </>
      ) : (
        <>
          <div className="custom-scrollbar flex-1 overflow-y-auto">
            <OrderProducts lines={lines} controls className="gap-0 divide-y divide-gray-100" itemClassName="p-4 pb-5 md:px-6" />
          </div>
          <div className="grid gap-2 border-t border-muted p-4 md:px-6">
            <Link href="/checkout" onClick={onClose} className="flex items-center justify-between rounded-md bg-primary px-5 py-2 font-medium text-primary-foreground">
              주문하기
              <span className="-me-3 inline-flex rounded-md bg-primary-lighter p-2 px-4 tabular-nums text-primary-dark">{won(total)}</span>
            </Link>
            <Link href="/cart" onClick={onClose} className="py-1.5 text-center text-sm font-medium text-gray-600 hover:text-gray-900">
              장바구니 크게 보기
            </Link>
          </div>
        </>
      )}
    </div>
  );
}
