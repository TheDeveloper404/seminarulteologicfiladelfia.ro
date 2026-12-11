import { requireAdmin } from "@/lib/auth/require-admin";
import type { Metadata } from "next";
import { PageHeader } from "@/components/app-shell/page-header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { DatePicker } from "@/components/ui/date-picker";
import { todaySessionDate } from "@/lib/attendance/session-date";
import { getAdminTuition } from "@/lib/tuition/queries";
import { TuitionMonthForm, TuitionPaymentForm, TuitionPaymentToggle } from "./tuition-forms";

export const metadata: Metadata = { title: "Taxe de școlarizare", robots: { index: false, follow: false } };

export default async function TuitionPage({ searchParams }: {
  searchParams: Promise<{ luna?: string }>;
}) {
  await requireAdmin();
  const { luna } = await searchParams;
  const valid = luna === undefined || /^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(luna);
  const month = valid && luna ? luna : todaySessionDate().slice(0, 7);
  const { month: selectedMonth, rows } = await getAdminTuition(month);

  return (
    <div>
      <PageHeader title="Taxe de școlarizare" description="Evidență lunară — 60 lei/student. Adaugă doar lunile pentru care se percepe taxa." />
      <form action="/admin/taxe" method="get" className="mt-6 flex flex-wrap items-end gap-3">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="tuition-month" className="text-sm font-medium">Luna și anul</label>
          <DatePicker id="tuition-month" mode="month" name="luna" defaultValue={month} key={month}
            min="1000-01" max="9999-12" required
            className="h-9 rounded-lg border border-input bg-background px-3 text-sm" />
        </div>
        <Button type="submit" variant="outline">Afișează</Button>
      </form>
      {!valid && <p role="alert" className="mt-3 text-sm text-destructive">Lună invalidă. Este afișată luna curentă.</p>}
      {!selectedMonth ? <TuitionMonthForm key={month} month={month} /> : rows.length === 0 ? (
        <p className="mt-6 text-sm text-muted-foreground">Luna este adăugată, fără studenți înregistrați la momentul creării.</p>
      ) : (
        <>
          {/* Telefon: lista compacta, statusul e butonul (tabelul ar cere scroll lateral). */}
          <ul className="mt-6 divide-y rounded-lg border bg-card sm:hidden">
            {rows.map((row) => (
              <li key={row.id} className="flex items-center gap-3 py-2.5 pr-2.5 pl-3">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{row.fullName}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {selectedMonth.amount} lei · înscris {row.createdAt.toLocaleDateString("ro-RO", { timeZone: "Europe/Bucharest" })}
                  </p>
                </div>
                <TuitionPaymentToggle key={`${row.id}-${row.paid}`} feeId={row.id} paid={row.paid} />
              </li>
            ))}
          </ul>
          <div className="mt-6 hidden overflow-x-auto rounded-lg border sm:block">
            <table className="w-full text-sm">
              <caption className="sr-only">Taxe pentru {month}</caption>
              <thead className="bg-muted/50 text-left">
                <tr>
                  <th className="px-4 py-2.5 font-medium whitespace-nowrap">Nr. crt.</th>
                  <th className="w-full px-4 py-2.5 font-medium">Student</th>
                  <th className="px-4 py-2.5 text-right font-medium">Taxă</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                  <th className="px-4 py-2.5 font-medium">Acțiune</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row, index) => (
                  <tr key={row.id} className="border-t">
                    <td className="px-4 py-2.5 text-right">{index + 1}</td>
                    <td className="px-4 py-2.5">
                      {row.fullName}
                      <span className="block text-sm text-muted-foreground">
                        Înscris în portal: {row.createdAt.toLocaleDateString("ro-RO", { timeZone: "Europe/Bucharest" })}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap">{selectedMonth.amount} lei</td>
                    <td className="px-4 py-2.5"><Badge variant={row.paid ? "default" : "secondary"}>{row.paid ? "Plătit" : "Neplătit"}</Badge></td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <TuitionPaymentForm key={`${row.id}-${row.paid}`} feeId={row.id} paid={row.paid} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
