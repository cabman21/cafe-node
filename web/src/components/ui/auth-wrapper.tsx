// The template's sign-in layout (app/shared/auth-layout/auth-wrapper-one): the form on the
// left, a banner with a picture on the right (wide screens only).
import Link from "next/link";
import { PiArrowLeftBold, PiCoffeeDuotone } from "react-icons/pi";
import { Text, Title } from "rizzui";
import { BRAND } from "@/lib/format";

export default function AuthWrapperOne({
  title,
  description,
  bannerTitle,
  bannerDescription,
  pageImage,
  children,
}: {
  title: React.ReactNode;
  description?: string;
  bannerTitle: string;
  bannerDescription: string;
  pageImage: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <>
      <Link href="/" className="sticky start-0 top-0 z-20 flex items-center justify-center bg-primary p-3.5 text-sm font-medium text-white md:p-4 lg:hidden">
        <PiArrowLeftBold />
        <Text className="ms-1 font-lexend">주문 화면으로</Text>
      </Link>
      <div className="min-h-screen justify-between gap-x-8 px-4 py-8 pt-10 md:pt-12 lg:flex lg:p-6 xl:gap-x-10 xl:p-7 2xl:p-10 2xl:pt-10 [&>div]:min-h-[calc(100vh-80px)]">
        <div className="relative flex w-full items-center justify-center lg:w-5/12 2xl:justify-end 2xl:pe-24">
          <div className="w-full max-w-sm md:max-w-md lg:py-7 lg:ps-3 lg:pt-16 2xl:w-[630px] 2xl:max-w-none 2xl:ps-20 2xl:pt-7">
            <Link href="/" className="absolute -top-4 start-0 hidden p-3 text-gray-500 hover:text-gray-700 lg:flex lg:items-center 2xl:-top-7 2xl:ps-20">
              <PiArrowLeftBold />
              <b className="ms-1 font-medium">주문 화면으로</b>
            </Link>
            <div className="mb-7 px-6 pt-3 text-center md:pt-0 lg:px-0 lg:text-start xl:mb-8 2xl:mb-10">
              <span className="mb-6 inline-flex items-center gap-2.5 xl:mb-8">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                  <PiCoffeeDuotone className="h-6 w-6" />
                </span>
                <span className="font-lexend text-lg font-bold text-gray-900">{BRAND}</span>
              </span>
              <Title as="h2" className="mb-5 text-[26px] leading-snug md:text-3xl md:!leading-normal lg:mb-7 lg:pe-16 lg:text-[28px] xl:text-3xl 2xl:pe-8 2xl:text-4xl">
                {title}
              </Title>
              {description && <Text className="leading-[1.85] text-gray-700 md:leading-loose lg:pe-8 2xl:pe-14">{description}</Text>}
            </div>
            {children}
          </div>
        </div>
        <div className="hidden w-7/12 items-center justify-center rounded-[20px] bg-gray-50 px-6 lg:flex xl:justify-start 2xl:px-16">
          <div className="w-full pb-8 pt-10 text-center xl:pt-16">
            <div className="mx-auto mb-10 max-w-sm pt-2 2xl:max-w-lg">
              <Title as="h2" className="mb-5 font-semibold !leading-normal lg:text-[26px] 2xl:px-10 2xl:text-[32px]">
                {bannerTitle}
              </Title>
              <Text className="leading-[1.85] text-gray-700 md:leading-loose 2xl:px-6">{bannerDescription}</Text>
            </div>
            {pageImage}
          </div>
        </div>
      </div>
    </>
  );
}

/** "…에 <u>로그인</u>하세요" with the template's underline mark. */
export const Marked = ({ children }: { children: React.ReactNode }) => (
  <span className="relative inline-block">
    {children}
    <span className="absolute -bottom-1 start-0 h-1.5 w-full rounded-full bg-primary/20" aria-hidden />
  </span>
);
