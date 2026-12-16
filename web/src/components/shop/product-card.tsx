// The template's ProductModernCard: photo, name, description, price. Sold-out menus stay
// visible, greyed out.
import { Text, Title } from "rizzui";
import type { Menu } from "@shared/types.ts";
import cn from "@/lib/cn";
import { photo, won } from "@/lib/format";

export default function ProductCard({ menu, onOpen }: { menu: Menu; onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      disabled={!menu.available}
      aria-label={`${menu.name} ${won(menu.price)}${menu.available ? "" : " 품절"}`}
      className="group block w-full text-start disabled:cursor-not-allowed"
    >
      <div className="relative mx-auto aspect-square w-full overflow-hidden rounded-lg bg-gray-100">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={photo(menu.image)}
          alt=""
          loading="lazy"
          className={cn("h-full w-full object-cover transition-transform duration-300 group-enabled:group-hover:scale-105", !menu.available && "grayscale")}
        />
        {menu.badge && (
          <span className={cn("absolute start-3 top-3 rounded-md px-2 py-1 font-lexend text-xs font-semibold text-white", menu.badge === "NEW" ? "bg-green" : "bg-orange")}>{menu.badge}</span>
        )}
        {!menu.available && (
          <span className="absolute inset-0 flex items-center justify-center bg-gray-900/40">
            <span className="rounded-full bg-gray-900/80 px-4 py-1.5 text-sm font-semibold text-white">품절</span>
          </span>
        )}
      </div>
      <div className="pt-3">
        <Title as="h6" className="mb-1 truncate font-semibold transition-colors group-enabled:group-hover:text-primary">
          {menu.name}
        </Title>
        <Text as="p" className="truncate text-gray-500">
          {menu.description}
        </Text>
        <div className="mt-2 flex items-center font-semibold tabular-nums text-gray-900">{won(menu.price)}</div>
      </div>
    </button>
  );
}
