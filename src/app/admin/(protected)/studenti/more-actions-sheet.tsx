"use client";

import { useState } from "react";
import Link from "next/link";
import { Download, Ellipsis, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

const row =
  "flex items-center gap-3 rounded-lg px-3 py-3 text-sm font-medium text-foreground transition-colors hover:bg-muted";

// Doar pe telefon: importul si exportul (folosite rar acolo) stau intr-un panou de jos,
// ca „Adauga student" sa ramana singurul buton vizibil.
export function MoreActionsSheet() {
  const [open, setOpen] = useState(false);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger render={<Button variant="outline" size="icon" aria-label="Alte acțiuni" />}>
        <Ellipsis aria-hidden="true" />
      </SheetTrigger>
      <SheetContent side="bottom" className="gap-0 rounded-t-2xl pb-6">
        <SheetHeader>
          <SheetTitle>Alte acțiuni</SheetTitle>
        </SheetHeader>
        <div className="flex flex-col gap-1 px-3">
          <Link href="/admin/studenti/import" onClick={() => setOpen(false)} className={row}>
            <Upload className="size-5 shrink-0" aria-hidden="true" />
            Importă din registru
          </Link>
          <a href="/api/studenti/export" onClick={() => setOpen(false)} className={row}>
            <Download className="size-5 shrink-0" aria-hidden="true" />
            Exportă Excel
          </a>
        </div>
      </SheetContent>
    </Sheet>
  );
}
