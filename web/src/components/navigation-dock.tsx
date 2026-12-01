import { BookOpenText, type Icon, Table } from "@phosphor-icons/react";
import { Link, useLocation } from "@tanstack/react-router";
import {
  NavigationMenu,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
} from "@/components/ui/navigation-menu";

// Signals joins the dock when its dashboard is built (#60).
const PAGES: { to: "/data" | "/sources"; label: string; icon: Icon }[] = [
  { to: "/data", label: "Data", icon: Table },
  { to: "/sources", label: "Sources", icon: BookOpenText },
];

export function NavigationDock() {
  const { pathname } = useLocation();
  return (
    <NavigationMenu
      aria-label="Main"
      className="fixed bottom-6 left-1/2 z-50 h-15 -translate-x-1/2 rounded-full bg-card px-2.5 shadow-overlay max-sm:w-[calc(100%-2rem)] max-sm:justify-between"
    >
      <Link
        to="/data"
        className="px-3 font-display text-[24px] leading-none font-semibold tracking-[-0.02em] text-foreground outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        Spock
      </Link>
      <span aria-hidden="true" className="mx-1.5 h-6 w-px bg-hairline max-sm:hidden" />
      <NavigationMenuList>
        {PAGES.map(({ to, label, icon: PageIcon }) => {
          const current = pathname === to || pathname.startsWith(`${to}/`);
          return (
            <NavigationMenuItem key={to}>
              <NavigationMenuLink asChild active={current}>
                <Link to={to} aria-label={label} aria-current={current ? "page" : undefined}>
                  <PageIcon size={20} aria-hidden="true" />
                  <span className="max-sm:hidden">{label}</span>
                </Link>
              </NavigationMenuLink>
            </NavigationMenuItem>
          );
        })}
      </NavigationMenuList>
    </NavigationMenu>
  );
}
