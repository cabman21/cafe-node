"use client";
// HQ console: signed-in check, then the template layout with the HQ menu.
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { PiChartLineUpDuotone, PiListPlusDuotone, PiStorefrontDuotone, PiCoffeeDuotone } from "react-icons/pi";
import { Loader } from "rizzui";
import HydrogenLayout from "@/layouts/hydrogen";
import type { MenuItem } from "@/layouts/hydrogen";
import { call, whenSignedOut } from "@/lib/api";

const MENU: MenuItem[] = [
  { name: "현황" },
  { name: "매출", href: "/admin", icon: <PiChartLineUpDuotone /> },
  { name: "운영" },
  { name: "매장", href: "/admin/shops", icon: <PiStorefrontDuotone /> },
  { name: "메뉴·가격", href: "/admin/menus", icon: <PiCoffeeDuotone /> },
  { name: "옵션", href: "/admin/options", icon: <PiListPlusDuotone /> },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    whenSignedOut(() => router.replace("/admin/login"));
    call("/api/admin/session")
      .then((res) => res.ok && setReady(true))
      .catch(() => {});
  }, [router]);

  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader variant="spinner" size="xl" />
      </div>
    );
  }
  return (
    <HydrogenLayout
      area="본사 관리"
      home="/admin"
      menu={MENU}
      user={{ name: "본사", sub: "본사 관리자" }}
      onLogout={() => void fetch("/api/admin/logout", { method: "POST" }).then(() => router.replace("/admin/login"))}
    >
      {children}
    </HydrogenLayout>
  );
}
