import Link from "next/link";
import { PiBuildingsDuotone, PiStorefrontDuotone } from "react-icons/pi";
import { BRAND } from "@/lib/format";

const AREAS = [
  { href: "/staff", icon: <PiStorefrontDuotone />, title: "매장 직원", text: "주문 현황판, 품절 관리, 주문 일시중지, 매장 매출" },
  { href: "/admin", icon: <PiBuildingsDuotone />, title: "본사 관리", text: "전체 매출, 매장 추가·영업시간·PIN·QR, 메뉴·가격·옵션" },
];

export default function Home() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gray-50 px-4 py-10">
      <p className="mb-2 font-lexend text-sm font-semibold tracking-wider text-primary">☕ {BRAND}</p>
      <h1 className="mb-8 text-center text-2xl">관리 화면</h1>
      <div className="grid w-full max-w-2xl gap-4 sm:grid-cols-2">
        {AREAS.map((a) => (
          <Link
            key={a.href}
            href={a.href}
            className="group rounded-xl border border-muted bg-gray-0 p-6 transition hover:border-primary hover:shadow-md"
          >
            <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-lg bg-primary-lighter text-primary [&>svg]:h-7 [&>svg]:w-7">
              {a.icon}
            </span>
            <span className="block font-lexend text-lg font-semibold text-gray-900 group-hover:text-primary">{a.title}</span>
            <span className="mt-1 block text-gray-500">{a.text}</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
