import Link from "next/link";
import { PiCoffeeDuotone } from "react-icons/pi";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-4 text-center">
      <span className="mb-6 inline-flex h-16 w-16 items-center justify-center rounded-2xl bg-primary-lighter text-primary">
        <PiCoffeeDuotone className="h-9 w-9" />
      </span>
      <p className="font-lexend text-6xl font-bold text-gray-900">404</p>
      <h1 className="mt-4 text-xl font-semibold text-gray-900">찾는 화면이 없어요</h1>
      <p className="mt-2 text-gray-500">주소를 다시 확인해 주세요.</p>
      <Link href="/" className="mt-8 rounded-md bg-primary px-6 py-2.5 font-medium text-primary-foreground hover:bg-primary-dark">
        메뉴로 가기
      </Link>
    </div>
  );
}
