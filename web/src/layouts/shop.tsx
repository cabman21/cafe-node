"use client";
// The customer storefront: a sticky header (brand, chosen shop, menu and my orders, the cart
// button with its count) over the page, in the template's header style.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { PiCaretDownBold, PiCoffeeDuotone, PiReceiptDuotone, PiShoppingCartSimpleDuotone, PiStorefrontDuotone } from "react-icons/pi";
import { ActionIcon, Badge } from "rizzui";
import useWindowScroll from "react-use/lib/useWindowScroll";
import CartDrawerView from "@/components/shop/cart-drawer";
import { useShop } from "@/components/shop/context";
import cn from "@/lib/cn";
import { shopHome, useCart } from "@/lib/customer";
import { BRAND } from "@/lib/format";
import { useDrawer } from "./views";

function NavLink({ href, active, children }: { href: string; active: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "relative inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-sm font-medium transition-colors",
        active ? "bg-primary-lighter text-primary" : "text-gray-700 hover:bg-gray-100 hover:text-gray-900",
      )}
    >
      {children}
    </Link>
  );
}

export default function ShopLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname().replace(/\/+$/, "") || "/";
  const { shop, shopId, activeOrders } = useShop();
  const cart = useCart();
  const { openDrawer, closeDrawer } = useDrawer();
  const { y } = useWindowScroll();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const openCart = () => openDrawer({ view: <CartDrawerView onClose={closeDrawer} />, placement: "right", containerClassName: "w-full max-w-[420px]" });

  return (
    <div className="flex min-h-screen flex-col bg-gray-0">
      <header className={cn("sticky top-0 z-[990] bg-gray-0/80 backdrop-blur-xl", mounted && y > 2 && "card-shadow")}>
        <div className="mx-auto flex w-full max-w-[1536px] items-center gap-3 px-4 py-3 md:px-6 lg:py-4 3xl:px-8">
          <Link href={shopHome(shopId)} className="flex shrink-0 items-center gap-2.5" aria-label={`${BRAND} 메뉴`}>
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <PiCoffeeDuotone className="h-5 w-5" />
            </span>
            <span className="hidden font-lexend text-base font-bold text-gray-900 sm:block">{BRAND}</span>
          </Link>

          <Link
            href="/shops"
            className="ms-1 flex min-w-0 items-center gap-1.5 rounded-lg border border-muted px-2.5 py-1.5 text-sm hover:border-gray-900 sm:ms-3"
            aria-label={shop ? `매장: ${shop.name} (바꾸기)` : "매장 고르기"}
          >
            <PiStorefrontDuotone className="h-4 w-4 shrink-0 text-primary" />
            <span className="truncate font-medium text-gray-900">{shop?.name ?? "매장 고르기"}</span>
            <PiCaretDownBold className="h-3 w-3 shrink-0 text-gray-500" />
          </Link>

          <nav className="ms-auto hidden items-center gap-1 md:flex" aria-label="주문">
            <NavLink href={shopHome(shopId)} active={pathname === "/"}>
              메뉴
            </NavLink>
            <NavLink href="/orders" active={pathname.startsWith("/orders")}>
              내 주문
              {activeOrders > 0 && (
                <Badge size="sm" color="danger" rounded="pill" className="min-w-5">
                  {activeOrders}
                </Badge>
              )}
            </NavLink>
          </nav>

          <div className="ms-auto flex items-center gap-1 md:ms-2">
            <Link href="/orders" className="relative md:hidden" aria-label={`내 주문${activeOrders ? `, 진행 중 ${activeOrders}건` : ""}`}>
              <ActionIcon as="span" variant="text" className="relative h-10 w-10">
                <PiReceiptDuotone className="h-6 w-6 text-gray-800" />
              </ActionIcon>
              {activeOrders > 0 && (
                <Badge size="sm" color="danger" rounded="pill" className="absolute end-0.5 top-0.5 min-w-5 translate-x-1/3 -translate-y-1/3">
                  {activeOrders}
                </Badge>
              )}
            </Link>
            <button type="button" onClick={openCart} className="relative" aria-label={`장바구니, ${cart.count}개`}>
              <ActionIcon as="span" variant="text" className="h-10 w-10">
                <PiShoppingCartSimpleDuotone className="h-6 w-6 text-gray-800" />
              </ActionIcon>
              {cart.count > 0 && (
                <Badge size="sm" rounded="pill" className="absolute end-0.5 top-0.5 min-w-5 translate-x-1/3 -translate-y-1/3 bg-primary">
                  {cart.count}
                </Badge>
              )}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1536px] flex-1 px-4 pb-16 pt-4 md:px-6 lg:pt-6 3xl:px-8">{children}</main>

      <footer className="border-t border-muted">
        <div className="mx-auto flex w-full max-w-[1536px] flex-wrap items-center justify-between gap-3 px-4 py-6 text-sm text-gray-500 md:px-6 3xl:px-8">
          <span>
            © {BRAND}
            {shop && ` · ${shop.name}${shop.phone ? ` ${shop.phone}` : ""}`}
          </span>
          <span className="flex gap-4">
            <Link href="/staff" className="hover:text-gray-900">
              매장 직원
            </Link>
            <Link href="/admin" className="hover:text-gray-900">
              본사 관리
            </Link>
          </span>
        </div>
      </footer>
    </div>
  );
}
