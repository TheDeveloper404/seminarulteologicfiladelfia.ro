"use client";

import { useMemo, useState } from "react";
import { Download } from "lucide-react";
import { SortableHeader } from "@/components/app-shell/sortable-header";
import { DeleteMaterialButton } from "./delete-material-button";
import { EditMaterialDialog } from "./edit-material-dialog";
import { PublishToggleButton } from "./publish-toggle-button";
import type { courseMaterials } from "@/db/schema";

type Material = typeof courseMaterials.$inferSelect;

type SortField = "title" | "originalFileName";

export function MaterialsTable({ materials }: { materials: Material[] }) {
  const [sortField, setSortField] = useState<SortField>("title");
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("asc");

  function handleSort(field: SortField) {
    if (field === sortField) {
      setSortDirection((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortDirection("asc");
    }
  }

  const sorted = useMemo(() => {
    return [...materials].sort((a, b) => {
      const comparison = a[sortField].localeCompare(b[sortField], "ro");
      return sortDirection === "asc" ? comparison : -comparison;
    });
  }, [materials, sortField, sortDirection]);

  return (
    <>
      {/* Telefon: carduri (tabelul ar cere scroll lateral). */}
      <ul className="flex flex-col gap-3 sm:hidden">
        {sorted.map((material) => (
          <li key={material.id} className="rounded-lg border bg-card p-3">
            <p className="font-semibold">{material.title}</p>
            <a
              href={`/api/materiale/${material.id}`}
              className="mt-1 flex items-center gap-1.5 text-xs text-primary underline"
            >
              <Download className="size-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{material.originalFileName}</span>
            </a>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Încărcat la {new Date(material.uploadedAt).toLocaleDateString("ro-RO", { timeZone: "Europe/Bucharest" })}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <PublishToggleButton materialId={material.id} published={material.published} />
              <EditMaterialDialog
                materialId={material.id}
                title={material.title}
                description={material.description}
              />
              <DeleteMaterialButton materialId={material.id} materialTitle={material.title} />
            </div>
          </li>
        ))}
      </ul>

      <div className="hidden h-fit overflow-x-auto rounded-lg border sm:block">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left">
            <tr>
              <th className="w-full min-w-64 px-4 py-2.5 font-medium">
                <SortableHeader
                  label="Titlu"
                  field="title"
                  activeField={sortField}
                  direction={sortDirection}
                  onSort={handleSort}
                />
              </th>
              <th className="px-4 py-2.5 font-medium whitespace-nowrap">
                <SortableHeader
                  label="Fișier"
                  field="originalFileName"
                  activeField={sortField}
                  direction={sortDirection}
                  onSort={handleSort}
                />
              </th>
              <th className="px-4 py-2.5 font-medium whitespace-nowrap">Încărcat la</th>
              <th className="px-4 py-2.5" />
            </tr>
          </thead>
          <tbody>
            {sorted.map((material) => (
              <tr key={material.id} className="border-t">
                <td className="px-4 py-2.5 font-medium">{material.title}</td>
                <td className="px-4 py-2.5 whitespace-nowrap">
                  <a href={`/api/materiale/${material.id}`} className="text-primary underline">
                    {material.originalFileName}
                  </a>
                </td>
                <td className="px-4 py-2.5 whitespace-nowrap text-muted-foreground">
                  {new Date(material.uploadedAt).toLocaleDateString("ro-RO", { timeZone: "Europe/Bucharest" })}
                </td>
                <td className="px-4 py-2.5 text-right whitespace-nowrap">
                  <div className="flex justify-end gap-2">
                    <PublishToggleButton
                      materialId={material.id}
                      published={material.published}
                    />
                    <EditMaterialDialog
                      materialId={material.id}
                      title={material.title}
                      description={material.description}
                    />
                    <DeleteMaterialButton
                      materialId={material.id}
                      materialTitle={material.title}
                    />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
