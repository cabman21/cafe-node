"use client";
// The template's cart page: the lines with photo, options and quantity on the left, the totals
// and "주문하기" on the right.
import Link from "next/link";
import { PiTrashBold } from "react-icons/pi";
import { ActionIcon, Button, Text, Title } from "rizzui";
import { useShop } from "@/components/shop/context";
import { EmptyBox } from "@/components/ui/bits";
import PageHeader from "@/components/ui/page-header";
import QuantityInput from "@/components/ui/quantity-input";
import { MAX_QUANTITY, priceCart, shopHome, useCart } from "@/lib/customer";
import { photo, won } from "@/lib/format";

export default function CartPage() {
  const cart = useCart();
  const { shop, shopId, menus } = useShop();
  const lines = priceCart(cart.lines, menus);
  const total = lines.reduce((n, l) => n + (l.price ?? 0) * l.line.quantity, 0);
  const blocked = lines.some((l) => l.price === null);

  return (
    <>
      <PageHeader title="장바구니" breadcrumb={[{ name: "메뉴", href: shopHome(shopId) }, { name: "장바구니" }]} />
      {cart.loaded && menus.length > 0 && lines.length === 0 ? (
        <EmptyBox text="장바구니가 비어 있어요.">
          <Link href={shopHome(shopId)}>
            <Button as="span">메뉴 보러 가기</Button>
          </Link>
        </EmptyBox>
      ) : (
        <div className="@container">
          <div className="mx-auto w-full max-w-[1536px] items-start @5xl:grid @5xl:grid-cols-12 @5xl:gap-7 @6xl:grid-cols-10 @7xl:gap-10">
            <div className="@5xl:col-span-8 @6xl:col-span-7">
              {lines.map(({ line, menu, price, optionText }) => (
                <div key={line.key} className="grid grid-cols-12 items-start gap-4 border-b border-muted py-6 first:pt-0 sm:flex sm:gap-6 2xl:py-8">
                  <figure className="col-span-4 sm:w-[140px] sm:shrink-0 lg:w-[180px]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={photo(menu.image)} alt="" className="aspect-square w-full rounded-lg bg-gray-100 object-cover" />
                  </figure>
                  <div className="col-span-8 sm:block sm:w-full">
                    <div className="flex flex-col-reverse gap-1 sm:flex-row sm:items-center sm:justify-between">
                      <Title as="h3" className="truncate text-base font-medium 3xl:text-lg">
                        {menu.name}
                      </Title>
                      <span className="inline-block text-sm font-semibold tabular-nums text-gray-1000 sm:font-medium md:text-base 3xl:text-lg">
                        {price === null ? "-" : won(price * line.quantity)}
                      </span>
                    </div>
                    <Text className="mt-1 w-full max-w-xs truncate leading-6 text-gray-500 2xl:max-w-lg">{menu.description}</Text>
                    {optionText && (
                      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-3 sm:mt-4 sm:gap-x-8">
                        <li className="flex items-center gap-3 text-gray-500">
                          <span>옵션 :</span>
                          <span className="text-gray-1000">{optionText}</span>
                        </li>
                        {price !== null && (
                          <li className="flex items-center gap-3 text-gray-500">
                            <span>1개 :</span>
                            <span className="tabular-nums text-gray-1000">{won(price)}</span>
                          </li>
                        )}
                      </ul>
                    )}
                    {price === null && (
                      <Text className="mt-2 text-sm font-medium text-red">{menu.available ? "옵션이 바뀌었어요. 빼고 다시 담아 주세요." : "품절된 메뉴예요. 빼 주세요."}</Text>
                    )}
                    <div className="mt-3 flex items-center justify-between sm:mt-6">
                      <QuantityInput value={line.quantity} max={MAX_QUANTITY} label={`${menu.name} 수량`} onChange={(q) => cart.setQuantity(line.key, q)} />
                      <ActionIcon variant="outline" size="sm" aria-label={`${menu.name} 빼기`} onClick={() => cart.remove(line.key)} className="hover:border-red hover:text-red">
                        <PiTrashBold className="h-4 w-4" />
                      </ActionIcon>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="sticky top-24 mt-10 @container @5xl:col-span-4 @5xl:mt-0 @5xl:px-4 @6xl:col-span-3 2xl:top-28">
              <Title as="h2" className="border-b border-muted pb-4 text-lg font-medium">
                주문 금액
              </Title>
              <div className="mt-6 grid grid-cols-1 gap-4 @md:gap-6">
                <div className="flex items-center justify-between">
                  메뉴 {cart.count}개
                  <span className="font-medium tabular-nums text-gray-1000">{won(total)}</span>
                </div>
                <div className="flex items-center justify-between">
                  픽업 매장
                  <span className="font-medium text-gray-1000">{shop?.name ?? "-"}</span>
                </div>
                <div className="mt-3 flex items-center justify-between border-t border-muted py-4 font-semibold text-gray-1000">
                  합계
                  <span className="font-lexend text-lg tabular-nums">{won(total)}</span>
                </div>
                <Link href={blocked ? "#" : "/checkout"} aria-disabled={blocked} onClick={(e) => blocked && e.preventDefault()}>
                  <Button as="span" size="xl" rounded="pill" className="w-full" disabled={blocked}>
                    {blocked ? "품절·변경된 메뉴를 빼 주세요" : "주문하기"}
                  </Button>
                </Link>
                <Link href={shopHome(shopId)}>
                  <Button as="span" size="xl" variant="outline" rounded="pill" className="w-full">
                    메뉴 더 담기
                  </Button>
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
