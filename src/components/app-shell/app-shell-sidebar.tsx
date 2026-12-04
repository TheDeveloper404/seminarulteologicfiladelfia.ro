"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Tooltip } from "@base-ui/react/tooltip";
import { GraduationCap, LogOut, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { cn } from "@/lib/utils";
import { isActiveHref, type NavItem } from "./app-shell-nav";
import { SIDEBAR_COOKIE } from "./sidebar-cookie";

// Tooltip cu numele, doar cand meniul e restrans (atunci se vad doar iconitele).
function SidebarTooltip({
  label,
  enabled,
  trigger,
}: {
  label: string;
  enabled: boolean;
  trigger: React.ReactElement;
}) {
  return (
    <Tooltip.Root disabled={!enabled}>
      <Tooltip.Trigger render={trigger} />
      <Tooltip.Portal>
        <Tooltip.Positioner side="right" sideOffset={10} className="z-50">
          <Tooltip.Popup className="rounded-lg bg-foreground px-3 py-1.5 text-sm font-medium text-background shadow-lg transition-opacity duration-150 data-ending-style:opacity-0 data-starting-style:opacity-0">
            {label}
          </Tooltip.Popup>
        </Tooltip.Positioner>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}

export function AppShellSidebar({
  brand,
  brandHref,
  navItems,
  logoutAction,
  initialCollapsed,
}: {
  brand: string;
  brandHref: string;
  navItems: NavItem[];
  logoutAction: () => Promise<void>;
  initialCollapsed: boolean;
}) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(initialCollapsed);

  function toggle() {
    const next = !collapsed;
    setCollapsed(next);
    // Citit pe server la urmatoarea incarcare (app-shell.tsx), ca pagina sa vina direct in starea aleasa.
    document.cookie = `${SIDEBAR_COOKIE}=${next ? "collapsed" : "expanded"}; path=/; max-age=31536000; samesite=lax`;
  }

  const ToggleIcon = collapsed ? PanelLeftOpen : PanelLeftClose;
  const toggleLabel = collapsed ? "Extinde meniul" : "Restrânge meniul";

  // Geometrie fixa in ambele stari: iconitele raman pe loc (centrate la 64px), doar latimea meniului
  // si opacitatea etichetelor se anima — fara elemente care apar/dispar brusc.
  const row = "flex w-full items-center gap-3 overflow-hidden whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition-colors";
  const label = cn("transition-opacity duration-300", collapsed && "opacity-0");

  return (
    <aside
      className={cn(
        "sticky top-0 hidden h-svh shrink-0 flex-col overflow-hidden border-r bg-card transition-[width] duration-300 ease-in-out md:flex",
        collapsed ? "w-16" : "w-56"
      )}
    >
      <Tooltip.Provider delay={80} closeDelay={0}>
        <div className="px-2.5 py-4">
          <SidebarTooltip
            label={brand}
            enabled={collapsed}
            trigger={
              <Link
                href={brandHref}
                aria-label={collapsed ? brand : undefined}
                className={cn(row, "font-heading font-semibold")}
              >
                <GraduationCap className="size-5 shrink-0 text-primary" aria-hidden="true" />
                <span className={label}>{brand}</span>
              </Link>
            }
          />
        </div>

        <nav className="flex flex-1 flex-col gap-1 overflow-y-auto overflow-x-hidden px-2.5">
          {navItems.map((item) => {
            const isActive = isActiveHref(pathname, item.href, brandHref);
            return (
              <SidebarTooltip
                key={item.href}
                label={item.label}
                enabled={collapsed}
                trigger={
                  <Link
                    href={item.href}
                    aria-current={isActive ? "page" : undefined}
                    aria-label={collapsed ? item.label : undefined}
                    className={cn(
                      row,
                      isActive
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground"
                    )}
                  >
                    <span className="[&>svg]:size-5 [&>svg]:shrink-0">{item.icon}</span>
                    <span className={label}>{item.label}</span>
                  </Link>
                }
              />
            );
          })}

          <div className="mt-2 border-t pt-2">
            <SidebarTooltip
              label={toggleLabel}
              enabled={collapsed}
              trigger={
                <button
                  type="button"
                  onClick={toggle}
                  aria-label={toggleLabel}
                  aria-expanded={!collapsed}
                  className={cn(
                    row,
                    "border border-primary/30 bg-primary/10 text-primary hover:bg-primary hover:text-primary-foreground focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none"
                  )}
                >
                  <ToggleIcon className="size-5 shrink-0" aria-hidden="true" />
                  <span className={label}>Restrânge meniul</span>
                </button>
              }
            />
          </div>
        </nav>

        <form action={logoutAction} className="border-t px-2.5 py-3">
          <SidebarTooltip
            label="Delogare"
            enabled={collapsed}
            trigger={
              <button
                type="submit"
                aria-label={collapsed ? "Delogare" : undefined}
                className={cn(row, "hover:bg-muted")}
              >
                <LogOut className="size-5 shrink-0" aria-hidden="true" />
                <span className={label}>Delogare</span>
              </button>
            }
          />
        </form>
      </Tooltip.Provider>
    </aside>
  );
}
