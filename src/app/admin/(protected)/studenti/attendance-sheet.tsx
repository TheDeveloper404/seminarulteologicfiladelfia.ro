"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { DatePicker } from "@/components/ui/date-picker";
import { setAttendance } from "@/lib/attendance/actions";
import { isValidSessionDate, todaySessionDate } from "@/lib/attendance/session-date";
import type { AttendanceRate } from "@/lib/attendance/stats";
import { cn } from "@/lib/utils";
import { AttendanceFormStrip } from "./attendance-form-strip";

type AttendanceStudent = {
  id: number;
  fullName: string;
  studyYear: number;
  // Ziua adăugării în portal (YYYY-MM-DD, fusul orar al seminarului).
  enrolledOn: string;
  recentAttendance: { sessionDate: string; present: boolean }[];
  attendanceRate: AttendanceRate;
};

// `undefined` = nemarcat (nu există rând în DB) — diferit de „absent”, care e o alegere explicită.
type Marks = Record<number, boolean | undefined>;

const dateFormatter = new Intl.DateTimeFormat("ro-RO", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

function formatLongDate(sessionDate: string): string {
  return dateFormatter.format(new Date(`${sessionDate}T00:00:00Z`));
}

function formatShortDate(value: string): string {
  return new Date(`${value}T00:00:00Z`).toLocaleDateString("ro-RO", { timeZone: "UTC" });
}

export function AttendanceSheet({
  students,
  sessionDate,
  presentByStudentId,
}: {
  students: AttendanceStudent[];
  sessionDate: string;
  presentByStudentId: Record<number, boolean>;
}) {
  const router = useRouter();
  const [isNavigating, startNavigation] = useTransition();

  const [query, setQuery] = useState("");
  const [marks, setMarks] = useState<Marks>(presentByStudentId);
  const [pickedDate, setPickedDate] = useState(sessionDate);
  const [savingIds, setSavingIds] = useState<ReadonlySet<number>>(new Set());
  const [error, setError] = useState<string | null>(null);

  // La schimbarea sesiunii (navigare, back-button) pornim de la datele noii sesiuni.
  const [shownSession, setShownSession] = useState(sessionDate);
  if (shownSession !== sessionDate) {
    setShownSession(sessionDate);
    setPickedDate(sessionDate);
    setMarks(presentByStudentId);
    setError(null);
  }

  const hasPendingWrites = savingIds.size > 0;

  function goToDate(next: string) {
    setPickedDate(next);
    if (!isValidSessionDate(next) || next === sessionDate) return;
    setError(null);
    startNavigation(() => {
      router.push(`/admin/studenti?vedere=prezenta&data=${next}`);
    });
  }

  async function saveMark(student: AttendanceStudent, present: boolean) {
    if (marks[student.id] === present || savingIds.has(student.id)) return;

    const previous = marks[student.id];
    setError(null);
    setMarks((m) => ({ ...m, [student.id]: present }));
    setSavingIds((ids) => new Set(ids).add(student.id));

    try {
      await setAttendance(student.id, sessionDate, present);
    } catch {
      setMarks((m) => ({ ...m, [student.id]: previous }));
      setError(`Nu s-a putut salva prezența pentru ${student.fullName}. Încearcă din nou.`);
    } finally {
      setSavingIds((ids) => {
        const next = new Set(ids);
        next.delete(student.id);
        return next;
      });
    }
  }

  const counts = useMemo(() => {
    let present = 0;
    let absent = 0;
    for (const student of students) {
      const mark = marks[student.id];
      if (mark === true) present++;
      else if (mark === false) absent++;
    }
    return { present, absent, unmarked: students.length - present - absent };
  }, [students, marks]);

  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    const base = normalized
      ? students.filter((s) => s.fullName.toLowerCase().includes(normalized))
      : students;
    return [...base].sort((a, b) => a.fullName.localeCompare(b.fullName, "ro"));
  }, [students, query]);

  const today = todaySessionDate();
  const dateLocked = hasPendingWrites || isNavigating;

  return (
    <div className="mt-6">
      <div className="flex flex-wrap items-end gap-4 rounded-lg border bg-muted/30 p-3">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="data-sesiune" className="text-sm font-medium">
            Data sesiunii
          </label>
          <div className="flex gap-2">
            <DatePicker
              id="data-sesiune"
              value={pickedDate}
              disabled={dateLocked}
              onValueChange={goToDate}
              className="h-9 rounded-lg border border-input bg-background px-3 text-sm disabled:opacity-60"
            />
            <button
              type="button"
              disabled={dateLocked || sessionDate === today}
              onClick={() => goToDate(today)}
              className="h-9 rounded-lg border border-input bg-background px-4 text-sm font-medium hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50"
            >
              Azi
            </button>
          </div>
        </div>

        <div className="min-w-60 flex-1">
          <p className="text-base font-semibold first-letter:uppercase">
            {formatLongDate(sessionDate)}
          </p>
          <p className="mt-1 text-sm text-muted-foreground" aria-live="polite">
            {hasPendingWrites
              ? "Se salvează..."
              : `Prezenți ${counts.present} · Absenți ${counts.absent} · Nemarcați ${counts.unmarked} (din ${students.length})`}
          </p>
        </div>
      </div>

      {error ? (
        <p role="alert" className="mt-3 text-sm text-destructive">
          {error}
        </p>
      ) : null}

      <div className="relative mt-4 w-full max-w-sm">
        <Search
          className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Caută după nume..."
          className="h-9 pl-10 text-sm md:text-sm"
          aria-label="Caută student după nume"
        />
      </div>

      {filtered.length === 0 ? (
        <p className="mt-6 text-sm text-muted-foreground">
          Niciun student nu corespunde căutării „{query}”.
        </p>
      ) : (
        <>
          {/* Telefon: lista compacta cu ✓ / ✗ pe fiecare rand (tabelul ar cere scroll lateral). */}
          <ul
            className={cn(
              "mt-4 divide-y rounded-lg border bg-card transition-opacity sm:hidden",
              isNavigating && "opacity-50"
            )}
          >
            {filtered.map((student) => {
              const mark = marks[student.id];
              const saving = savingIds.has(student.id);
              return (
                <li key={student.id} className="flex items-center gap-3 py-2.5 pr-2.5 pl-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{student.fullName}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {student.studyYear === 2 ? "Anul II" : "Anul I"} ·{" "}
                      {student.attendanceRate.percent === null
                        ? "fără prezențe"
                        : `${student.attendanceRate.percent}% (${student.attendanceRate.present} din ${student.attendanceRate.total})`}
                      {sessionDate < student.enrolledOn ? " · înscris ulterior acestei date" : null}
                    </p>
                    {student.recentAttendance.length > 0 ? (
                      <div className="mt-1.5">
                        <AttendanceFormStrip records={student.recentAttendance} />
                      </div>
                    ) : null}
                  </div>
                  <div role="group" aria-label={`Prezență ${student.fullName}`} className="flex gap-2">
                    <button
                      type="button"
                      aria-pressed={mark === true}
                      aria-label="Prezent"
                      disabled={saving}
                      onClick={() => saveMark(student, true)}
                      className={cn(
                        "grid size-10 place-items-center rounded-lg border transition-colors disabled:cursor-wait",
                        mark === true
                          ? "border-emerald-600 bg-emerald-600 text-white"
                          : "border-input bg-background text-emerald-600"
                      )}
                    >
                      <Check className="size-5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      aria-pressed={mark === false}
                      aria-label="Absent"
                      disabled={saving}
                      onClick={() => saveMark(student, false)}
                      className={cn(
                        "grid size-10 place-items-center rounded-lg border transition-colors disabled:cursor-wait",
                        mark === false
                          ? "border-destructive bg-destructive text-white"
                          : "border-input bg-background text-destructive"
                      )}
                    >
                      <X className="size-5" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>

          <div
            className={cn(
              "mt-4 hidden overflow-x-auto rounded-lg border transition-opacity sm:block",
              isNavigating && "opacity-50"
            )}
          >
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-left">
                <tr>
                  <th className="px-3 py-2.5 font-medium whitespace-nowrap">Nr.</th>
                  <th className="w-full px-3 py-2.5 font-medium">Student</th>
                  <th className="px-3 py-2.5 font-medium whitespace-nowrap">An</th>
                  <th className="px-3 py-2.5 font-medium">Prezență la această dată</th>
                  <th className="px-3 py-2.5 font-medium">Istoric (ultimele 10)</th>
                  <th className="px-3 py-2.5 font-medium">Prezență totală</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((student, index) => {
                  const mark = marks[student.id];
                  const saving = savingIds.has(student.id);
                  return (
                    <tr key={student.id} className="border-t">
                      <td className="px-3 py-2.5 text-right">{index + 1}</td>
                      <td className="px-3 py-2.5">
                        {student.fullName}
                        <span className="block text-sm text-muted-foreground">
                          Înscris în portal: {formatShortDate(student.enrolledOn)}
                          {sessionDate < student.enrolledOn ? " · înscris ulterior acestei date" : null}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap text-muted-foreground">
                        {student.studyYear === 2 ? "Anul II" : "Anul I"}
                      </td>
                      <td className="px-3 py-2.5">
                        <div
                          role="group"
                          aria-label={`Prezență ${student.fullName}`}
                          className="flex gap-2"
                        >
                          <button
                            type="button"
                            aria-pressed={mark === true}
                            disabled={saving}
                            onClick={() => saveMark(student, true)}
                            className={cn(
                              "h-9 min-w-24 rounded-lg border px-4 text-sm font-medium transition-colors disabled:cursor-wait",
                              mark === true
                                ? "border-emerald-600 bg-emerald-600 text-white"
                                : "border-input bg-background hover:bg-muted"
                            )}
                          >
                            Prezent
                          </button>
                          <button
                            type="button"
                            aria-pressed={mark === false}
                            disabled={saving}
                            onClick={() => saveMark(student, false)}
                            className={cn(
                              "h-9 min-w-24 rounded-lg border px-4 text-sm font-medium transition-colors disabled:cursor-wait",
                              mark === false
                                ? "border-destructive bg-destructive text-white"
                                : "border-input bg-background hover:bg-muted"
                            )}
                          >
                            Absent
                          </button>
                        </div>
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <AttendanceFormStrip records={student.recentAttendance} />
                      </td>
                      <td className="px-3 py-2.5 tabular-nums">
                        {student.attendanceRate.percent === null ? (
                          "—"
                        ) : (
                          <>
                            <span className="font-medium">{student.attendanceRate.percent}%</span>
                            <span className="block text-sm whitespace-nowrap text-muted-foreground">
                              {student.attendanceRate.present} din {student.attendanceRate.total}
                            </span>
                          </>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
