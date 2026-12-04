"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SortableHeader } from "@/components/app-shell/sortable-header";
import { DeleteStudentButton } from "./delete-student-button";

type StudentRow = {
  id: number;
  publicId: string;
  matricolNumber: number | null;
  fullName: string;
  phone: string | null;
  email: string | null;
  enrollmentYear: number;
  studyYear: number;
  graduated: boolean;
};

type SortField = "matricolNumber" | "fullName" | "enrollmentYear" | "studyYear";

export function StudentsTable({ students }: { students: StudentRow[] }) {
  const [query, setQuery] = useState("");
  const [sortField, setSortField] = useState<SortField>("fullName");
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("asc");

  function handleSort(field: SortField) {
    if (field === sortField) {
      setSortDirection((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortDirection("asc");
    }
  }

  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    const base = normalized
      ? students.filter((s) => s.fullName.toLowerCase().includes(normalized))
      : students;

    const sorted = [...base].sort((a, b) => {
      let comparison = 0;
      if (sortField === "fullName") {
        comparison = a.fullName.localeCompare(b.fullName, "ro");
      } else if (sortField === "matricolNumber") {
        if (a.matricolNumber === null) return b.matricolNumber === null ? 0 : 1;
        if (b.matricolNumber === null) return -1;
        comparison = a.matricolNumber - b.matricolNumber;
      } else {
        comparison = a[sortField] - b[sortField];
      }
      return sortDirection === "asc" ? comparison : -comparison;
    });

    return sorted;
  }, [students, query, sortField, sortDirection]);

  return (
    <div>
      <div className="mt-6 flex flex-wrap items-end gap-6">
        <div className="relative w-full max-w-sm">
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

      </div>

      {filtered.length === 0 ? (
        <p className="mt-6 text-sm text-muted-foreground">
          Niciun student nu corespunde căutării „{query}”.
        </p>
      ) : (
        <div className="mt-4 overflow-x-auto rounded-lg border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left">
              <tr>
                <th className="px-3 py-2.5 font-medium whitespace-nowrap">ID</th>
                <th className="px-3 py-2.5 font-medium whitespace-nowrap">
                  <SortableHeader
                    label="Nr. mat."
                    field="matricolNumber"
                    activeField={sortField}
                    direction={sortDirection}
                    onSort={handleSort}
                  />
                </th>
                <th className="w-full px-3 py-2.5 font-medium">
                  <SortableHeader
                    label="Nume"
                    field="fullName"
                    activeField={sortField}
                    direction={sortDirection}
                    onSort={handleSort}
                  />
                </th>
                <th className="px-3 py-2.5 font-medium whitespace-nowrap">Contact</th>
                <th className="px-3 py-2.5 font-medium whitespace-nowrap">
                  <SortableHeader
                    label="Înscris"
                    field="enrollmentYear"
                    activeField={sortField}
                    direction={sortDirection}
                    onSort={handleSort}
                  />
                </th>
                <th className="px-3 py-2.5 font-medium whitespace-nowrap">
                  <SortableHeader
                    label="An"
                    field="studyYear"
                    activeField={sortField}
                    direction={sortDirection}
                    onSort={handleSort}
                  />
                </th>
                <th className="px-3 py-2.5" />
              </tr>
            </thead>
            <tbody>
              {filtered.map((student) => (
                <tr key={student.id} className="border-t">
                  <td className="px-3 py-2.5 font-mono whitespace-nowrap">{student.publicId}</td>
                  <td className="px-3 py-2.5 whitespace-nowrap">{student.matricolNumber ?? "—"}</td>
                  <td className="px-3 py-2.5">{student.fullName}</td>
                  <td className="px-3 py-2.5 whitespace-nowrap text-muted-foreground">
                    {student.phone || student.email || "—"}
                  </td>
                  <td className="px-3 py-2.5 whitespace-nowrap">{student.enrollmentYear}</td>
                  <td className="px-3 py-2.5 whitespace-nowrap">
                    {student.studyYear === 2 ? "Anul II" : "Anul I"}
                  </td>
                  <td className="px-3 py-2.5 text-right whitespace-nowrap">
                    <div className="flex justify-end gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        render={<Link href={`/admin/studenti/${student.id}/note`} />}
                        nativeButton={false}
                      >
                        Note
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        render={<Link href={`/admin/studenti/${student.id}`} />}
                        nativeButton={false}
                      >
                        Editează
                      </Button>
                      <DeleteStudentButton studentId={student.id} studentName={student.fullName} />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
