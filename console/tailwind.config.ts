import type { Config } from "tailwindcss";
import preset from "./tailwind.preset";

const config: Pick<Config, "presets" | "content"> = {
  content: ["./src/**/*.{ts,tsx}", "./node_modules/rizzui/dist/*.{js,ts,jsx,tsx}"],
  presets: [preset],
};

export default config;
