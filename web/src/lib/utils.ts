import { type ClassValue, clsx } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

/**
 * The design system's text sizes (design-system/code/app.css). Without this
 * list, tailwind-merge takes them for colours and drops the size when a colour
 * follows. A size added there must be added here.
 */
const TEXT_SIZES = ["heading-1", "heading-2", "heading-3", "metric-0", "metric-1", "metric-2", "p-xl", "p-md", "label-1", "label-2"];

const twMerge = extendTailwindMerge({ extend: { theme: { text: TEXT_SIZES } } });

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
