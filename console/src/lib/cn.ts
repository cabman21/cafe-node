// From the Isomorphic template (packages/isomorphic-core/src/utils/class-names.ts).
import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export default function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
