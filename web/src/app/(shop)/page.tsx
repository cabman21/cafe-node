"use client";
// The menu: the template's shop page (category filter, search, product grid) for the chosen
// shop. A menu opens its details to pick options and add it to the cart.
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { PiClockDuotone, PiMagnifyingGlassBold, PiMapPinDuotone, PiPhoneDuotone, PiShoppingCartSimpleBold } from "react-icons/pi";
import { Alert, Input, Text, Title } from "rizzui";
import ProductCard from "@/components/shop/product-card";
import ProductDetails from "@/components/shop/product-details";
import { useShop } from "@/components/shop/context";
import { EmptyBox, Pill, Skeleton } from "@/components/ui/bits";
import { useModal } from "@/layouts/views";
import cn from "@/lib/cn";
import { priceCart, useCart } from "@/lib/customer";
import { won } from "@/lib/format";

const ALL = "전체";

export default function MenuPage() {
  const router = useRouter();
  const { shopId, shop, categories, menus, error } = useShop();
  const cart = useCart();
  const { openModal, closeModal } = useModal();
  const [category, setCategory] = useState(ALL);
  const [term, setTerm] = useState("");

  useEffect(() => {
    if (shopId === null) router.replace("/shops");
  }, [shopId, router]);

  const shown = useMemo(() => {
    const q = term.trim().toLowerCase();
    return categories
      .filter((c) => category === ALL || c.category === category)
      .map((c) => ({ ...c, menus: c.menus.filter((m) => !q || `${m.name} ${m.description}`.toLowerCase().includes(q)) }))
      .filter((c) => c.menus.length);
  }, [categories, category, term]);

  const lines = priceCart(cart.lines, menus);
  const total = lines.reduce((n, l) => n + (l.price ?? 0) * l.line.quantity, 0);

  if (!shop) {
    return (
      <div className="grid gap-6">
        {error ? <Alert color="danger">{error}</Alert> : <Skeleton className="h-36" />}
        <div className="grid grid-cols-2 gap-5 md:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 8 }, (_, i) => (
            <Skeleton key={i} className="aspect-square" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <>
      {/* Shop banner */}
      <section className="relative mb-6 overflow-hidden rounded-xl bg-primary px-5 py-6 text-primary-foreground sm:px-8 sm:py-8 lg:mb-8">
        <div className="absolute -end-10 -top-16 h-56 w-56 rounded-full bg-white/5" aria-hidden />
        <div className="absolute -bottom-20 end-24 h-48 w-48 rounded-full bg-white/5" aria-hidden />
        <div className="relative">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <Pill tone={shop.ordering ? "success" : "warning"}>{shop.ordering ? "주문 가능" : shop.paused ? "주문 잠시 중지" : "영업 준비 중"}</Pill>
          </div>
          <Title as="h1" className="text-2xl font-bold text-white sm:text-3xl">
            {shop.name}
          </Title>
          <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-sm text-white/80">
            <span className="inline-flex items-center gap-1.5">
              <PiClockDuotone className="h-4 w-4" />
              {shop.openTime} ~ {shop.closeTime}
            </span>
            {shop.address && (
              <span className="inline-flex items-center gap-1.5">
                <PiMapPinDuotone className="h-4 w-4" />
                {shop.address}
              </span>
            )}
            {shop.phone && (
              <a href={`tel:${shop.phone}`} className="inline-flex items-center gap-1.5 hover:text-white">
                <PiPhoneDuotone className="h-4 w-4" />
                {shop.phone}
              </a>
            )}
          </div>
        </div>
      </section>

      {!shop.ordering && (
        <Alert color="warning" variant="flat" className="mb-6">
          <Text className="font-medium">{shop.notice} 메뉴는 둘러보고 장바구니에 담아 둘 수 있어요.</Text>
        </Alert>
      )}

      {/* Filters: categories and search */}
      <div className="sticky top-[60px] z-20 -mx-4 mb-6 flex flex-col gap-3 bg-gray-0/90 px-4 py-3 backdrop-blur md:-mx-6 md:flex-row md:items-center md:justify-between md:px-6 lg:top-[68px] 3xl:-mx-8 3xl:px-8">
        <div className="custom-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-0.5" role="group" aria-label="분류">
          {[ALL, ...categories.map((c) => c.category)].map((c) => (
            <button
              key={c}
              type="button"
              aria-pressed={category === c}
              onClick={() => setCategory(c)}
              className={cn(
                "shrink-0 rounded-full border px-4 py-1.5 text-sm font-medium transition-colors",
                category === c ? "border-gray-900 bg-gray-900 text-gray-0" : "border-muted text-gray-700 hover:border-gray-900 hover:text-gray-900",
              )}
            >
              {c}
            </button>
          ))}
        </div>
        <Input
          type="search"
          aria-label="메뉴 검색"
          placeholder="메뉴 검색"
          value={term}
          clearable
          onClear={() => setTerm("")}
          onChange={(e) => setTerm(e.target.value)}
          prefix={<PiMagnifyingGlassBold className="h-4 w-4" />}
          className="w-full md:w-72"
        />
      </div>

      {shown.length === 0 ? (
        <EmptyBox text={term ? `"${term}"에 맞는 메뉴가 없어요.` : "메뉴가 없어요."} />
      ) : (
        <div className="grid gap-10 @container">
          {shown.map((c) => (
            <section key={c.category} aria-labelledby={`cat-${c.category}`}>
              <Title as="h2" id={`cat-${c.category}`} className="mb-4 text-lg font-semibold lg:text-xl">
                {c.category}
                <span className="ms-2 text-sm font-normal text-gray-500">{c.menus.length}</span>
              </Title>
              <div className="grid grid-cols-2 gap-x-4 gap-y-6 @xl:gap-x-5 @3xl:grid-cols-3 @5xl:grid-cols-4 @5xl:gap-x-7 @5xl:gap-y-9 @7xl:grid-cols-5">
                {c.menus.map((m) => (
                  <ProductCard
                    key={m.id}
                    menu={m}
                    onOpen={() => openModal({ view: <ProductDetails menu={m} canOrder={shop.ordering} onClose={closeModal} />, customSize: "900px" })}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* Cart bar */}
      {cart.count > 0 && (
        <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 px-4 pb-4 md:pb-6">
          <button
            type="button"
            onClick={() => router.push("/checkout")}
            className="pointer-events-auto mx-auto flex w-full max-w-lg items-center justify-between rounded-xl bg-primary px-5 py-3.5 text-primary-foreground shadow-xl transition-transform active:scale-[0.99]"
          >
            <span className="flex items-center gap-2.5 font-medium">
              <span className="relative">
                <PiShoppingCartSimpleBold className="h-6 w-6" />
                <span className="absolute -end-2.5 -top-2 min-w-5 rounded-full bg-white px-1 text-center text-xs font-bold text-primary">{cart.count}</span>
              </span>
              <span className="ms-2">주문하기</span>
            </span>
            <span className="font-lexend text-lg font-semibold tabular-nums">{won(total)}</span>
          </button>
        </div>
      )}
    </>
  );
}
