"use client";
import OptionForm from "@/components/admin/option-form";
import PageHeader from "@/components/ui/page-header";

export default function CreateOption() {
  return (
    <>
      <PageHeader title="옵션 추가" breadcrumb={[{ name: "본사 관리", href: "/admin" }, { name: "옵션", href: "/admin/options" }, { name: "옵션 추가" }]} />
      <OptionForm />
    </>
  );
}
