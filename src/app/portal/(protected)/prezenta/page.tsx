import { requireStudent } from "@/lib/auth/require-student";
import type { Metadata } from "next";
import { desc, eq } from "drizzle-orm";
import { CalendarCheck, CalendarDays, Percent } from "lucide-react";
import { db } from "@/db";
import { attendance } from "@/db/schema";
import { attendanceRate } from "@/lib/attendance/stats";
import { PageHeader } from "@/components/app-shell/page-header";
import { EmptyState } from "@/components/app-shell/empty-state";
import { StatCard } from "@/components/app-shell/stat-card";
import { Badge } from "@/components/ui/badge";

export const metadata: Metadata = {
  title: "Prezența mea",
  robots: { index: false, follow: false },
};

export default async function StudentAttendancePage() {
  const session = await requireStudent();
  const records = session
    ? await db
        .select()
        .from(attendance)
        .where(eq(attendance.studentId, session.studentId!))
        .orderBy(desc(attendance.sessionDate))
    : [];

  const { present: presentCount, percent: rate } = attendanceRate(records);

  return (
    <div className="space-y-8">
      <PageHeader
        title="Prezența mea"
        description="Toate sesiunile înregistrate, cele mai noi primele."
      />

      {records.length === 0 ? (
        <EmptyState
          icon={CalendarCheck}
          title="Nicio sesiune înregistrată încă"
          description="Prezența marcată la fiecare sesiune va apărea aici."
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <StatCard
              icon={Percent}
              label="Rata de prezență"
              value={rate !== null ? `${rate}%` : "—"}
            />
            <StatCard
              icon={CalendarCheck}
              label="Sesiuni prezent"
              value={`${presentCount} din ${records.length}`}
            />
            <StatCard
              icon={CalendarDays}
              label="Ultima sesiune"
              value={new Date(records[0].sessionDate).toLocaleDateString("ro-RO")}
              hint={records[0].present ? "Prezent" : "Absent"}
            />
          </div>

          <div className="overflow-x-auto rounded-lg border bg-card">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-left">
                <tr>
                  <th className="w-full px-4 py-2.5 font-medium">Sesiune</th>
                  <th className="px-4 py-2.5 font-medium whitespace-nowrap">Prezent</th>
                </tr>
              </thead>
              <tbody>
                {records.map((record) => (
                  <tr key={record.id} className="border-t">
                    <td className="px-4 py-2.5">
                      {new Date(record.sessionDate).toLocaleDateString("ro-RO")}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <Badge variant={record.present ? "default" : "secondary"}>
                        {record.present ? "Prezent" : "Absent"}
                      </Badge>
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
