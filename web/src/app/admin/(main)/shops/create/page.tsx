"use client";
import ShopForm from "@/components/admin/shop-form";
import PageHeader from "@/components/ui/page-header";

export default function CreateShop() {
  return (
    <>
      <PageHeader title="매장 추가" breadcrumb={[{ name: "본사 관리", href: "/admin" }, { name: "매장", href: "/admin/shops" }, { name: "매장 추가" }]} />
      <ShopForm />
    </>
  );
}
