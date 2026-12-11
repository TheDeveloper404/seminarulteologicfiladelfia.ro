"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Ellipsis, LogOut } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { splitBottomNav } from "./bottom-nav-split";

export type NavItem = {
  href: string;
  label: string;
  icon: React.ReactNode;
};

export function isActiveHref(pathname: string, href: string, rootHref: string) {
  if (href === rootHref) return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

const tab =
  "flex min-w-0 flex-1 flex-col items-center gap-0.5 py-1 text-[11px] font-medium leading-tight transition-colors";
const pill = "rounded-full px-4 py-1 transition-colors [&>svg]:size-5 [&>svg]:shrink-0";

// Navigarea de pe telefon: bara fixa jos. Daca sunt mai multe sectiuni decat incap,
// ultimul tab devine „Mai mult" si deschide un panou de jos cu restul + Delogare.
export function AppShellBottomNav({
  items,
  rootHref,
  logoutAction,
}: {
  items: NavItem[];
  rootHref: string;
  logoutAction: () => Promise<void>;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const { tabs, overflow } = splitBottomNav(items);
  const overflowActive = overflow.some((item) => isActiveHref(pathname, item.href, rootHref));

  return (
    <nav
      aria-label="Meniu principal"
      className="fixed inset-x-0 bottom-0 z-20 flex border-t bg-card px-1 pt-1.5 pb-3 md:hidden"
    >
      {tabs.map((item) => {
        const isActive = isActiveHref(pathname, item.href, rootHref);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={isActive ? "page" : undefined}
            className={cn(tab, isActive ? "font-semibold text-primary" : "text-muted-foreground")}
          >
            <span className={cn(pill, isActive && "bg-primary/10")}>{item.icon}</span>
            <span className="max-w-full truncate">{item.label}</span>
          </Link>
        );
      })}

      {overflow.length > 0 && (
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetTrigger
            className={cn(
              tab,
              overflowActive || open ? "font-semibold text-primary" : "text-muted-foreground"
            )}
          >
            <span className={cn(pill, (overflowActive || open) && "bg-primary/10")}>
              <Ellipsis aria-hidden="true" />
            </span>
            <span>Mai mult</span>
          </SheetTrigger>
          <SheetContent side="bottom" className="gap-0 rounded-t-2xl pb-6">
            <SheetHeader>
              <SheetTitle>Mai mult</SheetTitle>
            </SheetHeader>
            <div className="flex flex-col gap-1 px-3">
              {overflow.map((item) => {
                const isActive = isActiveHref(pathname, item.href, rootHref);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setOpen(false)}
                    aria-current={isActive ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-3 rounded-lg px-3 py-3 text-sm font-medium transition-colors",
                      isActive
                        ? "bg-primary text-primary-foreground"
                        : "text-foreground hover:bg-muted"
                    )}
                  >
                    <span className="[&>svg]:size-5 [&>svg]:shrink-0">{item.icon}</span>
                    {item.label}
                  </Link>
                );
              })}
              <form action={logoutAction} className="mt-2 border-t pt-2">
                <button
                  type="submit"
                  className="flex w-full items-center gap-3 rounded-lg px-3 py-3 text-sm font-medium text-destructive transition-colors hover:bg-muted"
                >
                  <LogOut className="size-5 shrink-0" aria-hidden="true" />
                  Delogare
                </button>
              </form>
            </div>
          </SheetContent>
        </Sheet>
      )}
    </nav>
  );
}
