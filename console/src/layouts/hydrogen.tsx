"use client";
// The template's "Hydrogen" layout (apps/isomorphic-starter/src/layouts/hydrogen): fixed
// sidebar on wide screens, a drawer from the hamburger button on narrow ones, and a sticky
// header that gets a shadow once the page scrolls. The menu and header items are the cafe's.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Fragment } from "react";
import { PiCoffeeDuotone } from "react-icons/pi";
import { ActionIcon, Avatar, Button, Popover, Text, Title } from "rizzui";
import SimpleBar from "simplebar-react";
import "simplebar-react/dist/simplebar.min.css";
import useWindowScroll from "react-use/lib/useWindowScroll";
import { useEffect, useState } from "react";
import cn from "@/lib/cn";
import { BRAND } from "@/lib/format";
import { useDrawer } from "./views";

/** A link, or a section label when it has no href. */
export type MenuItem = { name: string; href?: string; icon?: React.ReactNode; badge?: React.ReactNode };

export type LayoutProps = {
  /** Under the brand in the sidebar, e.g. "본사 관리" or the shop name. */
  area: string;
  /** Where the logo goes. */
  home: string;
  menu: MenuItem[];
  /** Extra header items before the profile button (staff: pause switch, sound, connection). */
  headerItems?: React.ReactNode;
  user: { name: string; sub: string };
  onLogout: () => void;
  children: React.ReactNode;
};

function Logo({ area, iconOnly = false }: { area: string; iconOnly?: boolean }) {
  return (
    <span className="flex items-center gap-2.5">
      <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
        <PiCoffeeDuotone className="h-5 w-5" />
      </span>
      {!iconOnly && (
        <span className="min-w-0 leading-tight">
          <span className="block truncate font-lexend text-base font-bold text-gray-900">{BRAND}</span>
          <span className="block truncate text-xs text-gray-500">{area}</span>
        </span>
      )}
    </span>
  );
}

function SidebarMenu({ menu }: { menu: MenuItem[] }) {
  const pathname = usePathname();
  return (
    <div className="mt-4 pb-3 3xl:mt-6">
      {menu.map((item, index) => {
        const isActive = pathname === item.href;
        return (
          <Fragment key={item.name + "-" + index}>
            {item.href ? (
              <Link
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "group relative mx-3 my-0.5 flex items-center justify-between rounded-md px-3 py-2 font-medium lg:my-1 2xl:mx-5 2xl:my-2",
                  isActive
                    ? "before:top-2/5 text-primary before:absolute before:-start-3 before:block before:h-4/5 before:w-1 before:rounded-ee-md before:rounded-se-md before:bg-primary 2xl:before:-start-5"
                    : "text-gray-700 transition-colors duration-200 hover:bg-gray-100 hover:text-gray-900",
                )}
              >
                <div className="flex items-center truncate">
                  {item.icon && (
                    <span
                      className={cn(
                        "me-2 inline-flex h-5 w-5 items-center justify-center rounded-md [&>svg]:h-[20px] [&>svg]:w-[20px]",
                        isActive ? "text-primary" : "text-gray-800",
                      )}
                    >
                      {item.icon}
                    </span>
                  )}
                  <span className="truncate">{item.name}</span>
                </div>
                {item.badge}
              </Link>
            ) : (
              <Title
                as="h6"
                className={cn(
                  "mb-2 truncate px-6 text-xs font-normal uppercase tracking-widest text-gray-500 2xl:px-8",
                  index !== 0 && "mt-6 3xl:mt-7",
                )}
              >
                {item.name}
              </Title>
            )}
          </Fragment>
        );
      })}
    </div>
  );
}

function Sidebar({ className, area, home, menu }: { className?: string; area: string; home: string; menu: MenuItem[] }) {
  return (
    <aside
      className={cn(
        "fixed bottom-0 start-0 z-50 h-full w-[270px] border-e-2 border-gray-100 bg-white 2xl:w-72",
        className,
      )}
    >
      <div className="sticky top-0 z-40 px-6 pb-5 pt-5 2xl:px-8 2xl:pt-6">
        <Link href={home} aria-label="처음으로" className="text-gray-800 hover:text-gray-900">
          <Logo area={area} />
        </Link>
      </div>
      <SimpleBar className="h-[calc(100%-80px)]">
        <SidebarMenu menu={menu} />
      </SimpleBar>
    </aside>
  );
}

function StickyHeader({ children }: { children: React.ReactNode }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const { y } = useWindowScroll();
  return (
    <header
      className={cn(
        "sticky top-0 z-[990] flex items-center bg-gray-0/80 p-4 backdrop-blur-xl md:px-5 lg:px-6 2xl:py-5 3xl:px-8 4xl:px-10",
        mounted && y > 2 && "card-shadow",
      )}
    >
      {children}
    </header>
  );
}

function ProfileMenu({ user, onLogout }: Pick<LayoutProps, "user" | "onLogout">) {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <Popover isOpen={isOpen} setIsOpen={setIsOpen} shadow="sm" placement="bottom-end">
      <Popover.Trigger>
        <button
          className="w-9 shrink-0 rounded-full outline-none focus-visible:ring-[1.5px] focus-visible:ring-gray-400 focus-visible:ring-offset-2 active:translate-y-px sm:w-10"
          aria-label="내 계정"
        >
          <Avatar name={user.name} color="primary" className="!h-9 w-9 sm:!h-10 sm:!w-10" />
        </button>
      </Popover.Trigger>
      <Popover.Content className="z-[9999] p-0">
        <div className="w-64 text-left">
          <div className="flex items-center border-b border-gray-300 px-6 pb-5 pt-6">
            <Avatar name={user.name} color="primary" />
            <div className="ms-3 min-w-0">
              <Title as="h6" className="truncate font-semibold">
                {user.name}
              </Title>
              <Text className="truncate text-gray-600">{user.sub}</Text>
            </div>
          </div>
          <div className="px-6 pb-6 pt-5">
            <Button
              className="h-auto w-full justify-start p-0 font-medium text-gray-700 outline-none hover:text-gray-900 focus-visible:ring-0"
              variant="text"
              onClick={() => {
                setIsOpen(false);
                onLogout();
              }}
            >
              로그아웃
            </Button>
          </div>
        </div>
      </Popover.Content>
    </Popover>
  );
}

export default function HydrogenLayout({ area, home, menu, headerItems, user, onLogout, children }: LayoutProps) {
  const { openDrawer } = useDrawer();
  return (
    <main className="flex min-h-screen flex-grow">
      <Sidebar className="fixed hidden xl:block" area={area} home={home} menu={menu} />
      <div className="flex w-full min-w-0 flex-col xl:ms-[270px] xl:w-[calc(100%-270px)] 2xl:ms-72 2xl:w-[calc(100%-288px)]">
        <StickyHeader>
          <div className="flex min-w-0 items-center">
            <ActionIcon
              aria-label="메뉴 열기"
              variant="text"
              className="me-3 h-auto w-auto p-0 sm:me-4 xl:hidden"
              onClick={() =>
                openDrawer({
                  view: <Sidebar className="static w-full 2xl:w-full" area={area} home={home} menu={menu} />,
                  placement: "left",
                })
              }
            >
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="h-6 w-6">
                <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6.75h16.5M3.75 12H12m-8.25 5.25h16.5" />
              </svg>
            </ActionIcon>
            <Link href={home} aria-label="처음으로" className="me-4 shrink-0 xl:hidden">
              <Logo area={area} iconOnly />
            </Link>
            <span className="hidden truncate font-lexend text-base font-semibold text-gray-900 sm:block xl:hidden">{area}</span>
          </div>
          <div className="ms-auto flex shrink-0 items-center gap-2 text-gray-700 xs:gap-3 xl:gap-4">
            {headerItems}
            <ProfileMenu user={user} onLogout={onLogout} />
          </div>
        </StickyHeader>
        <div className="flex min-w-0 flex-grow flex-col px-4 pb-6 pt-2 md:px-5 lg:px-6 lg:pb-8 3xl:px-8 3xl:pt-4 4xl:px-10 4xl:pb-9">
          {children}
        </div>
      </div>
    </main>
  );
}
