import type { Metadata } from "next";
import Link from "next/link";
import { History } from "lucide-react";
import { requireAdmin } from "@/lib/auth/require-admin";
import {
  auditCategoryLabel,
  formatAuditTimestamp,
  getAuditPage,
  parseAuditPage,
} from "@/lib/audit/queries";
import { PageHeader } from "@/components/app-shell/page-header";
import { EmptyState } from "@/components/app-shell/empty-state";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "Istoric modificări",
  robots: { index: false, follow: false },
};

export default async function AdminAuditPage({
  searchParams,
}: {
  searchParams: Promise<{ pagina?: string }>;
}) {
  await requireAdmin();
  const { pagina } = await searchParams;
  const { rows, total, page, pageCount } = await getAuditPage(parseAuditPage(pagina));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Istoric modificări"
        description="Tot ce s-a schimbat din panoul de admin: note, prezență, taxe, studenți, materiale, documente, galerie."
      />

      {total === 0 ? (
        <EmptyState
          icon={History}
          title="Nicio modificare înregistrată încă"
          description="De acum, fiecare modificare făcută din admin apare aici, cu data și ora."
        />
      ) : (
        <>
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-left">
                <tr>
                  <th className="px-4 py-2.5 font-medium whitespace-nowrap">Data și ora</th>
                  <th className="px-4 py-2.5 font-medium whitespace-nowrap">Secțiune</th>
                  <th className="px-4 py-2.5 font-medium whitespace-nowrap">Student</th>
                  <th className="w-full px-4 py-2.5 font-medium">Modificare</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id} className="border-t align-top">
                    <td className="px-4 py-2.5 whitespace-nowrap tabular-nums">
                      {formatAuditTimestamp(row.createdAt)}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">{auditCategoryLabel(row.action)}</td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      {row.studentId === null ? (
                        <span className="text-muted-foreground">—</span>
                      ) : row.studentName ? (
                        <Link
                          href={`/admin/studenti/${row.studentId}`}
                          className="underline-offset-4 hover:underline"
                        >
                          {row.studentName}
                        </Link>
                      ) : (
                        <span className="text-muted-foreground">student șters</span>
                      )}
                    </td>
                    <td className="px-4 py-2.5">{row.summary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {pageCount > 1 ? (
            <nav aria-label="Paginare istoric" className="flex items-center justify-between gap-4">
              <p className="text-sm text-muted-foreground">
                Pagina {page} din {pageCount} · {total} modificări
              </p>
              <div className="flex gap-2">
                {page > 1 ? (
                  <Button
                    variant="outline"
                    render={<Link href={`/admin/istoric?pagina=${page - 1}`} />}
                    nativeButton={false}
                  >
                    Mai noi
                  </Button>
                ) : null}
                {page < pageCount ? (
                  <Button
                    variant="outline"
                    render={<Link href={`/admin/istoric?pagina=${page + 1}`} />}
                    nativeButton={false}
                  >
                    Mai vechi
                  </Button>
                ) : null}
              </div>
            </nav>
          ) : null}
        </>
      )}
    </div>
  );
}
