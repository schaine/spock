import { useSyncExternalStore } from "react";

// Under Tailwind's `md` breakpoint, as the rest of the phone layout.
const PHONE = "(max-width: 767.98px)";

/** Whether the screen is a phone's, for parts that open differently there (a sheet from the bottom, not a pop-over). */
export function useIsPhone(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const query = window.matchMedia(PHONE);
      query.addEventListener("change", onChange);
      return () => query.removeEventListener("change", onChange);
    },
    () => window.matchMedia(PHONE).matches,
    // The server cannot know the screen: what opens on a tap is closed until then, by which time the browser knows.
    () => false,
  );
}
