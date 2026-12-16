// The staff and HQ console (Next.js, Isomorphic admin template), at /console of the cafe site.
//
// `next build` exports static pages to out/, which the cafe server serves at /console: one
// server, one site, so the session cookies and the live order stream just work.
// `next dev` (port 3001) forwards /api, /uploads and menu photos to the cafe server on 3000.
import { existsSync, readFileSync } from "node:fs";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants.js";

const api = process.env.API_ORIGIN ?? "http://localhost:3000";

/**
 * Brand name shown in the console: the same VITE_BRAND_NAME as the customer pages. From the
 * environment (Docker build), else read from the cafe's .env (only this one line: the file
 * also has PINs and payment keys, which must never reach the browser).
 */
function brandName() {
  if (process.env.VITE_BRAND_NAME) return process.env.VITE_BRAND_NAME;
  const envFile = new URL("../.env", import.meta.url);
  const line = existsSync(envFile) && readFileSync(envFile, "utf8").match(/^VITE_BRAND_NAME=(.*)$/m);
  return line ? line[1].trim().replace(/^["']|["']$/g, "") : "COFFEE NODE";
}

/** @type {(phase: string) => import('next').NextConfig} */
export default function config(phase) {
  const dev = phase === PHASE_DEVELOPMENT_SERVER;
  return {
    basePath: "/console",
    env: { NEXT_PUBLIC_BRAND_NAME: brandName() },
    reactStrictMode: true,
    poweredByHeader: false,
    // Shares types, labels and option text with the cafe server (../src).
    experimental: { externalDir: true },
    ...(dev
      ? {
          // The live order stream (server-sent events) must not be gzipped and held back.
          compress: false,
          async rewrites() {
            return ["/api/:path*", "/uploads/:path*", "/menus/:path*"].map((source) => ({
              source,
              destination: `${api}${source}`,
              basePath: false,
            }));
          },
        }
      : { output: "export" }),
  };
}
