import Link from "next/link";
import { cookies } from "next/headers";
import { GraduationCap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AppShellBottomNav, type NavItem } from "./app-shell-nav";
import { AppShellSidebar } from "./app-shell-sidebar";
import { SIDEBAR_COOKIE } from "./sidebar-cookie";
import { splitBottomNav } from "./bottom-nav-split";

export async function AppShell({
  brand,
  brandHref,
  navItems,
  logoutAction,
  children,
}: {
  brand: string;
  brandHref: string;
  navItems: NavItem[];
  logoutAction: () => Promise<void>;
  children: React.ReactNode;
}) {
  // Starea meniului (restrans/extins) vine din cookie, ca pagina sa fie randata direct corect.
  const sidebarCollapsed = (await cookies()).get(SIDEBAR_COOKIE)?.value === "collapsed";
  // Pe telefon, Delogare sta in panoul „Mai mult" cand acesta exista; altfel ramane in header.
  const logoutInMoreSheet = splitBottomNav(navItems).overflow.length > 0;

  return (
    <div className="flex min-h-svh bg-muted/30">
      <AppShellSidebar
        brand={brand}
        brandHref={brandHref}
        navItems={navItems}
        logoutAction={logoutAction}
        initialCollapsed={sidebarCollapsed}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b bg-card px-4 py-3 md:hidden">
          <Link
            href={brandHref}
            className="flex items-center gap-2 font-heading text-sm font-semibold"
          >
            <GraduationCap className="size-5 text-primary" aria-hidden="true" />
            {brand}
          </Link>
          {!logoutInMoreSheet && (
            <form action={logoutAction}>
              <Button type="submit" variant="outline" size="sm">
                Delogare
              </Button>
            </form>
          )}
        </header>

        {/* pb-24 pe telefon: loc pentru bara de navigare fixa de jos. */}
        <main className="mx-auto w-full max-w-[1600px] flex-1 min-w-0 px-4 pt-6 pb-24 text-sm sm:px-8 md:pb-6">
          {children}
        </main>

        <AppShellBottomNav items={navItems} rootHref={brandHref} logoutAction={logoutAction} />
      </div>
    </div>
  );
}
