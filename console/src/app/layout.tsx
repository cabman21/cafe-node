import type { Metadata, Viewport } from "next";
import { Inter, Lexend_Deca } from "next/font/google";
import cn from "@/lib/cn";
import { BRAND } from "@/lib/format";
import Providers from "./providers";
import "./globals.css";

// Template fonts (Latin letters); Korean text uses the system's Korean font.
const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const lexendDeca = Lexend_Deca({ subsets: ["latin"], variable: "--font-lexend" });

export const metadata: Metadata = {
  title: { default: `${BRAND} 관리`, template: `%s - ${BRAND}` },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko" suppressHydrationWarning>
      <body suppressHydrationWarning className={cn(inter.variable, lexendDeca.variable, "font-inter")}>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
