"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DatePicker } from "@/components/ui/date-picker";
import { Label } from "@/components/ui/label";
import { addGrade, type GradeFormState } from "@/lib/grades/actions";

export function GradeForm({ studentId }: { studentId: number }) {
  const action = addGrade.bind(null, studentId);
  const [state, formAction, isPending] = useActionState<GradeFormState, FormData>(action, null);

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="subject" className="text-sm">
          Disciplină
        </Label>
        <Input id="subject" name="subject" className="h-9 md:text-sm" required />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="grade" className="text-sm">
          Notă (1-10)
        </Label>
        <Input
          id="grade"
          name="grade"
          type="number"
          min="1"
          max="10"
          step="0.01"
          className="h-9 md:text-sm"
          required
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="gradedAt" className="text-sm">
          Data
        </Label>
        <DatePicker
          id="gradedAt"
          name="gradedAt"
          defaultValue={new Date().toISOString().slice(0, 10)}
          className="h-9 md:text-sm"
          required
        />
      </div>
      {state?.error && (
        <p className="text-sm text-destructive" role="alert">
          {state.error}
        </p>
      )}
      <Button type="submit" size="lg" className="text-sm" disabled={isPending}>
        {isPending ? "Se salvează..." : "Adaugă notă"}
      </Button>
    </form>
  );
}
