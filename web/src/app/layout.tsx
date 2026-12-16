import type { Metadata, Viewport } from "next";
import { Inter, Lexend_Deca } from "next/font/google";
import cn from "@/lib/cn";
import { BRAND } from "@/lib/format";
import Providers from "./providers";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const lexend = Lexend_Deca({ subsets: ["latin"], variable: "--font-lexend" });

export const metadata: Metadata = {
  title: { default: BRAND, template: `%s · ${BRAND}` },
  description: `${BRAND} 모바일 주문`,
};

export const viewport: Viewport = { themeColor: "#4a2f1d", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body className={cn(inter.variable, lexend.variable, "font-inter")} suppressHydrationWarning>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
