import { BookOpenText, type Icon, Lightbulb, Table } from "@phosphor-icons/react";
import { Link, useLocation } from "@tanstack/react-router";
import {
  NavigationMenu,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
} from "@/components/ui/navigation-menu";

const PAGES: { to: "/" | "/data" | "/sources"; label: string; icon: Icon }[] = [
  { to: "/", label: "Insights", icon: Lightbulb },
  { to: "/data", label: "Data", icon: Table },
  { to: "/sources", label: "Sources", icon: BookOpenText },
];

export function NavigationDock() {
  const { pathname } = useLocation();
  return (
    <NavigationMenu
      aria-label="Main"
      className="fixed bottom-6 left-1/2 z-50 h-15 -translate-x-1/2 rounded-full bg-card px-2.5 shadow-overlay"
    >
      <NavigationMenuList>
        {PAGES.map(({ to, label, icon: PageIcon }) => {
          // The pages below a Dashboard are its Large views; the Insights dashboard is "/", its Large views "/insights/w6".
          const current = pathname === to || pathname.startsWith(to === "/" ? "/insights/" : `${to}/`);
          return (
            <NavigationMenuItem key={to}>
              <NavigationMenuLink asChild active={current}>
                <Link to={to} aria-label={label} aria-current={current ? "page" : undefined}>
                  <PageIcon size={20} weight="bold" aria-hidden="true" />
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
