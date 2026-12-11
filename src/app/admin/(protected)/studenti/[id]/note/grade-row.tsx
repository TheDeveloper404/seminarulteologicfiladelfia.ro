"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Pencil, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DatePicker } from "@/components/ui/date-picker";
import { ConfirmDeleteDialog } from "@/components/confirm-delete-dialog";
import { updateGrade, deleteGrade, type GradeFormState } from "@/lib/grades/actions";

type Grade = {
  id: number;
  subject: string;
  grade: string;
  gradedAt: string;
};

// `variant="row"`: rand de tabel (desktop). `variant="item"`: element de lista compacta (telefon).
export function GradeRow({
  studentId,
  grade,
  variant = "row",
}: {
  studentId: number;
  grade: Grade;
  variant?: "row" | "item";
}) {
  const [editing, setEditing] = useState(false);
  const action = updateGrade.bind(null, grade.id, studentId);
  const [state, formAction, isPending] = useActionState<GradeFormState, FormData>(action, null);
  const wasPending = useRef(false);

  // Închide formularul de editare automat după un salvare reușită (tranziția pending -> not
  // pending, fără eroare) — altfel `editing` rămâne `true` peste revalidarea din server, iar
  // adminul vede formularul deschis chiar dacă nota s-a salvat deja.
  useEffect(() => {
    if (wasPending.current && !isPending && !state?.error) {
      setEditing(false);
    }
    wasPending.current = isPending;
  }, [isPending, state]);

  if (editing) {
    const editForm = (
      <>
        <form action={formAction} className="flex flex-wrap items-end gap-3">
          <div className="flex flex-col gap-1.5">
            <label htmlFor={`subject-${variant}-${grade.id}`} className="text-sm font-medium">
              Disciplină
            </label>
            <Input
              id={`subject-${variant}-${grade.id}`}
              name="subject"
              defaultValue={grade.subject}
              className="h-9"
              required
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor={`grade-${variant}-${grade.id}`} className="text-sm font-medium">
              Notă
            </label>
            <Input
              id={`grade-${variant}-${grade.id}`}
              name="grade"
              type="number"
              min="1"
              max="10"
              step="0.01"
              defaultValue={grade.grade}
              className="h-9 w-24"
              required
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor={`gradedAt-${variant}-${grade.id}`} className="text-sm font-medium">
              Data
            </label>
            <DatePicker
              id={`gradedAt-${variant}-${grade.id}`}
              name="gradedAt"
              defaultValue={grade.gradedAt}
              className="h-9"
              required
            />
          </div>
          <Button type="submit" size="sm" disabled={isPending}>
            {isPending ? "Se salvează..." : "Salvează"}
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={() => setEditing(false)}>
            <X className="size-4" aria-hidden="true" />
            Anulează
          </Button>
        </form>
        {state?.error && (
          <p className="mt-2 text-sm text-destructive" role="alert">
            {state.error}
          </p>
        )}
      </>
    );

    if (variant === "item") return <li className="px-3 py-2.5">{editForm}</li>;
    return (
      <tr className="border-t">
        <td colSpan={4} className="px-4 py-2.5">
          {editForm}
        </td>
      </tr>
    );
  }

  const deleteDescription = `Ștergi definitiv nota la „${grade.subject}” (${grade.grade}). Nu se poate anula.`;

  if (variant === "item") {
    return (
      <li className="flex items-center gap-3 py-2.5 pr-2.5 pl-3">
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{grade.subject}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">{grade.gradedAt}</p>
        </div>
        <span className="text-lg font-semibold tabular-nums">{grade.grade}</span>
        <div className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            size="icon-lg"
            aria-label={`Editează nota la ${grade.subject}`}
            onClick={() => setEditing(true)}
          >
            <Pencil className="size-4" aria-hidden="true" />
          </Button>
          <ConfirmDeleteDialog
            title="Ștergi această notă?"
            description={deleteDescription}
            onConfirm={() => deleteGrade(grade.id, studentId)}
            trigger={
              <Button
                type="button"
                variant="outline"
                size="icon-lg"
                aria-label={`Șterge nota la ${grade.subject}`}
                className="text-destructive hover:bg-destructive/10"
              />
            }
            triggerContent={<Trash2 className="size-4" aria-hidden="true" />}
          />
        </div>
      </li>
    );
  }

  return (
    <tr className="border-t">
      <td className="px-4 py-2.5">{grade.subject}</td>
      <td className="px-4 py-2.5 whitespace-nowrap">{grade.grade}</td>
      <td className="px-4 py-2.5 whitespace-nowrap">{grade.gradedAt}</td>
      <td className="px-4 py-2.5 whitespace-nowrap">
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setEditing(true)}
          >
            <Pencil className="size-4" aria-hidden="true" />
            Editează
          </Button>
          <ConfirmDeleteDialog
            title="Ștergi această notă?"
            description={deleteDescription}
            onConfirm={() => deleteGrade(grade.id, studentId)}
          />
        </div>
      </td>
    </tr>
  );
}
