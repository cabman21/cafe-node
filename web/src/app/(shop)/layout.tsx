"use client";
import { ShopProvider } from "@/components/shop/context";
import ShopLayout from "@/layouts/shop";

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <ShopProvider>
      <ShopLayout>{children}</ShopLayout>
    </ShopProvider>
  );
}
