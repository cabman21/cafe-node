"use client";
// HQ screens: signed in with the HQ PIN, the template's Hydrogen layout.
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { PiChartLineUpDuotone, PiCoffeeDuotone, PiListBulletsDuotone, PiReceiptDuotone, PiStorefrontDuotone } from "react-icons/pi";
import HydrogenLayout, { type MenuItem } from "@/layouts/hydrogen";
import { call, whenSignedOut } from "@/lib/api";

const MENU: MenuItem[] = [
  { name: "현황" },
  { name: "대시보드", href: "/admin", icon: <PiChartLineUpDuotone /> },
  { name: "주문", href: "/admin/orders", icon: <PiReceiptDuotone />, match: ["/admin/orders"] },
  { name: "운영" },
  { name: "매장", href: "/admin/shops", icon: <PiStorefrontDuotone />, match: ["/admin/shops"] },
  { name: "메뉴·가격", href: "/admin/menus", icon: <PiCoffeeDuotone />, match: ["/admin/menus"] },
  { name: "옵션", href: "/admin/options", icon: <PiListBulletsDuotone />, match: ["/admin/options"] },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    whenSignedOut(() => router.replace("/admin/login"));
    call("/api/admin/session").then(
      (res) => (res.ok ? setReady(true) : router.replace("/admin/login")),
      () => undefined,
    );
  }, [router]);

  async function logout() {
    await fetch("/api/admin/logout", { method: "POST" }).catch(() => undefined);
    router.replace("/admin/login");
  }

  if (!ready) return null;
  return (
    <HydrogenLayout area="본사 관리" home="/admin" menu={MENU} user={{ name: "본사", sub: "본사 관리자" }} onLogout={() => void logout()}>
      {children}
    </HydrogenLayout>
  );
}
