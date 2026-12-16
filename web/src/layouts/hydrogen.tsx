"use client";
// The template's "Hydrogen" layout (layouts/hydrogen): fixed sidebar on wide screens, a drawer
// from the hamburger on narrow ones, a sticky header (with a shadow once scrolled) holding the
// page search (⌘K), the screen's own items and the profile menu.
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { PiCoffeeDuotone, PiMagnifyingGlassBold, PiSignOutBold, PiTextIndent } from "react-icons/pi";
import { ActionIcon, Avatar, Button, Empty, Input, Popover, SearchNotFoundIcon, Text, Title } from "rizzui";
import SimpleBar from "simplebar-react";
import "simplebar-react/dist/simplebar.min.css";
import useWindowScroll from "react-use/lib/useWindowScroll";
import cn from "@/lib/cn";
import { BRAND } from "@/lib/format";
import { useDrawer, useModal } from "./views";

/** A link, or a section label when it has no href. */
export type MenuItem = { name: string; href?: string; icon?: React.ReactNode; badge?: React.ReactNode; match?: string[] };

function isActive(pathname: string, item: MenuItem): boolean {
  const path = pathname.replace(/\/+$/, "") || "/";
  return path === item.href || (item.match ?? []).some((m) => path.startsWith(m));
}

function Logo({ area }: { area: string }) {
  return (
    <span className="flex items-center gap-2.5">
      <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
        <PiCoffeeDuotone className="h-5 w-5" />
      </span>
      <span className="min-w-0 leading-tight">
        <span className="block truncate font-lexend text-base font-bold text-gray-900">{BRAND}</span>
        <span className="block truncate text-xs text-gray-500">{area}</span>
      </span>
    </span>
  );
}

function SidebarMenu({ menu }: { menu: MenuItem[] }) {
  const pathname = usePathname();
  return (
    <div className="mt-4 pb-3 3xl:mt-6">
      {menu.map((item, index) => {
        const active = item.href ? isActive(pathname, item) : false;
        return (
          <Fragment key={item.name + index}>
            {item.href ? (
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "group relative mx-3 my-0.5 flex items-center justify-between rounded-md px-3 py-2 font-medium capitalize lg:my-1 2xl:mx-5 2xl:my-2",
                  active
                    ? "before:top-2/5 text-primary before:absolute before:-start-3 before:block before:h-4/5 before:w-1 before:rounded-ee-md before:rounded-se-md before:bg-primary 2xl:before:-start-5"
                    : "text-gray-700 transition-colors duration-200 hover:bg-gray-100 hover:text-gray-900",
                )}
              >
                <div className="flex items-center truncate">
                  {item.icon && (
                    <span className={cn("me-2 inline-flex h-5 w-5 items-center justify-center rounded-md [&>svg]:h-[20px] [&>svg]:w-[20px]", active ? "text-primary" : "text-gray-800")}>
                      {item.icon}
                    </span>
                  )}
                  <span className="truncate">{item.name}</span>
                </div>
                {item.badge}
              </Link>
            ) : (
              <Title as="h6" className={cn("mb-2 truncate px-6 text-xs font-normal uppercase tracking-widest text-gray-500 2xl:px-8", index !== 0 && "mt-6 3xl:mt-7")}>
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
    <aside className={cn("fixed bottom-0 start-0 z-50 h-full w-[270px] border-e-2 border-gray-100 bg-white 2xl:w-72", className)}>
      <div className="sticky top-0 z-40 bg-gray-0/10 px-6 pb-5 pt-5 2xl:px-8 2xl:pt-6">
        <Link href={home} aria-label="처음으로">
          <Logo area={area} />
        </Link>
      </div>
      <SimpleBar className="h-[calc(100%-80px)]">
        <SidebarMenu menu={menu} />
      </SimpleBar>
    </aside>
  );
}

/** The template's search widget: find a screen by name and go there. */
function SearchWidget({ menu, onClose }: { menu: MenuItem[]; onClose: () => void }) {
  const router = useRouter();
  const [term, setTerm] = useState("");
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.focus(), []);
  const groups = useMemo(() => {
    const out: { label: string; items: MenuItem[] }[] = [];
    for (const m of menu) {
      if (!m.href) out.push({ label: m.name, items: [] });
      else if (m.name.toLowerCase().includes(term.trim().toLowerCase())) (out.at(-1) ?? out[out.push({ label: "", items: [] }) - 1]!).items.push(m);
    }
    return out.filter((g) => g.items.length);
  }, [menu, term]);
  const go = (href: string) => {
    onClose();
    router.push(href);
  };

  return (
    <div className="flex max-h-[80vh] flex-col py-3">
      <div className="flex items-center px-5 py-2">
        <Input
          ref={input}
          variant="flat"
          value={term}
          placeholder="이동할 화면 이름"
          aria-label="화면 검색"
          className="w-full"
          prefix={<PiMagnifyingGlassBold className="h-[18px] w-[18px] text-gray-600" />}
          onChange={(e) => setTerm(e.target.value)}
          onKeyDown={(e) => {
            const first = groups[0]?.items[0]?.href;
            if (e.key === "Enter" && first) go(first);
          }}
        />
        <ActionIcon variant="text" size="sm" className="ms-3 text-gray-500 hover:text-gray-700" onClick={onClose} aria-label="닫기">
          <span className="text-xs font-semibold">ESC</span>
        </ActionIcon>
      </div>
      <div className="custom-scrollbar overflow-y-auto border-t border-muted px-2 py-4">
        {groups.length === 0 ? (
          <Empty className="scale-75" image={<SearchNotFoundIcon />} text="맞는 화면이 없어요." textClassName="text-xl" />
        ) : (
          groups.map((g, i) => (
            <Fragment key={g.label + i}>
              {g.label && <Title as="h6" className={cn("mb-2 px-5 font-semibold text-gray-500", i > 0 && "mt-4")}>{g.label}</Title>}
              {g.items.map((item) => (
                <button
                  key={item.href}
                  type="button"
                  onClick={() => go(item.href!)}
                  className="relative my-0.5 flex w-full items-center rounded-lg px-3 py-2 text-sm hover:bg-gray-100 focus:outline-none focus-visible:bg-gray-100"
                >
                  <span className="inline-flex items-center justify-center rounded-md border border-gray-300 p-2 text-gray-500 [&>svg]:h-5 [&>svg]:w-5">{item.icon}</span>
                  <span className="ms-3 grid gap-0.5 text-start">
                    <span className="font-medium capitalize text-gray-900">{item.name}</span>
                    <span className="text-gray-500">{item.href}</span>
                  </span>
                </button>
              ))}
            </Fragment>
          ))
        )}
      </div>
    </div>
  );
}

function ProfileMenu({ user, onLogout }: { user: { name: string; sub: string }; onLogout: () => void }) {
  return (
    <Popover placement="bottom-end">
      <Popover.Trigger>
        <button type="button" aria-label="내 정보" className="w-9 shrink-0 rounded-full outline-none focus-visible:ring-[1.5px] focus-visible:ring-gray-400 focus-visible:ring-offset-2 sm:w-10">
          <Avatar name={user.name} initials={user.name.slice(0, 1)} className="!h-9 w-9 bg-primary font-lexend !text-primary-foreground sm:!h-10 sm:!w-10" />
        </button>
      </Popover.Trigger>
      <Popover.Content className="z-[9999] p-0 [&>svg]:dark:fill-gray-100">
        <div className="w-64 text-left">
          <div className="flex items-center border-b border-gray-300 px-6 pb-5 pt-6">
            <Avatar name={user.name} initials={user.name.slice(0, 1)} className="bg-primary font-lexend text-primary-foreground" />
            <div className="ms-3 min-w-0">
              <Title as="h6" className="truncate font-semibold">
                {user.name}
              </Title>
              <Text className="truncate text-gray-600">{user.sub}</Text>
            </div>
          </div>
          <div className="px-6 pb-6 pt-5">
            <Button className="h-auto w-full justify-start p-0 font-medium text-gray-700 outline-none focus-within:text-gray-600 hover:text-gray-900 focus-visible:ring-0" variant="text" onClick={onLogout}>
              <PiSignOutBold className="me-2 h-4 w-4" />
              로그아웃
            </Button>
          </div>
        </div>
      </Popover.Content>
    </Popover>
  );
}

export default function HydrogenLayout({
  area,
  home,
  menu,
  headerItems,
  user,
  onLogout,
  children,
}: {
  /** Under the brand: "본사 관리" or the shop name. */
  area: string;
  home: string;
  menu: MenuItem[];
  headerItems?: React.ReactNode;
  user: { name: string; sub: string };
  onLogout: () => void;
  children: React.ReactNode;
}) {
  const { openDrawer, closeDrawer } = useDrawer();
  const { openModal, closeModal } = useModal();
  const { y } = useWindowScroll();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const openSearch = () => openModal({ view: <SearchWidget menu={menu} onClose={closeModal} />, customSize: "600px" });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        openSearch();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [menu]);

  return (
    <main className="flex min-h-screen flex-grow">
      <Sidebar className="fixed hidden xl:block" area={area} home={home} menu={menu} />
      <div className="flex w-full min-w-0 flex-col xl:ms-[270px] xl:w-[calc(100%-270px)] 2xl:ms-72 2xl:w-[calc(100%-288px)]">
        <header
          className={cn(
            "sticky top-0 z-[990] flex items-center bg-gray-0/80 px-4 py-4 backdrop-blur-xl md:px-5 lg:px-6 2xl:py-5 3xl:px-8 4xl:px-10",
            mounted && y > 2 && "card-shadow",
          )}
        >
          <div className="flex w-full max-w-2xl items-center">
            <ActionIcon
              aria-label="메뉴 열기"
              variant="text"
              className="me-3 h-auto w-auto p-0 sm:me-4 xl:hidden"
              onClick={() =>
                openDrawer({
                  view: <Sidebar className="static w-full 2xl:w-full" area={area} home={home} menu={menu} />,
                  placement: "left",
                  containerClassName: "max-w-[270px]",
                })
              }
            >
              <PiTextIndent className="h-[26px] w-[26px]" />
            </ActionIcon>
            <Link href={home} aria-label="처음으로" className="me-4 w-9 shrink-0 text-gray-800 hover:text-gray-900 lg:me-5 xl:hidden">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                <PiCoffeeDuotone className="h-5 w-5" />
              </span>
            </Link>
            <button
              type="button"
              aria-label="화면 검색"
              onClick={openSearch}
              className="group inline-flex items-center focus:outline-none active:translate-y-px xl:h-10 xl:w-full xl:max-w-sm xl:rounded-xl xl:border xl:border-gray-200 xl:py-2 xl:pe-2 xl:ps-3.5 xl:shadow-sm xl:backdrop-blur-md xl:transition-colors xl:duration-200 xl:hover:border-gray-900 xl:hover:outline-double xl:hover:outline-[0.5px] xl:hover:outline-gray-900 xl:focus-visible:border-gray-900 xl:focus-visible:outline-double xl:focus-visible:outline-[0.5px] xl:focus-visible:outline-gray-900"
            >
              <PiMagnifyingGlassBold className="magnifying-glass me-2 h-[18px] w-[18px] text-gray-600 group-hover:text-gray-900" />
              <span className="placeholder-text hidden text-sm text-gray-600 group-hover:text-gray-900 xl:inline-flex">화면 찾기</span>
              <span className="search-command ms-auto hidden items-center text-sm text-gray-600 lg:flex lg:rounded-md lg:bg-gray-200/70 lg:px-1.5 lg:py-1 lg:font-semibold xl:justify-normal">
                Ctrl K
              </span>
            </button>
          </div>
          <div className="ms-auto flex shrink-0 items-center gap-2 text-gray-700 xs:gap-3 xl:gap-4">
            {headerItems}
            <ProfileMenu user={user} onLogout={onLogout} />
          </div>
        </header>
        <div className="flex flex-grow flex-col px-4 pb-6 pt-2 md:px-5 lg:px-6 lg:pb-8 3xl:px-8 3xl:pt-4 4xl:px-10 4xl:pb-9">{children}</div>
      </div>
    </main>
  );
}
