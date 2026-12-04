"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { courseMaterials } from "@/db/schema";
import { requireAdmin } from "@/lib/auth/require-admin";
import { recordAdminChange } from "@/lib/audit/admin-audit";
import { deleteCourseMaterialFile, isAllowedExtension, saveCourseMaterialFile } from "./storage";

export type MaterialFormState = { error: string } | null;
export type EditMaterialState = { error: string } | { ok: true } | null;

const MAX_FILE_SIZE_BYTES = 50 * 1024 * 1024; // 50MB, aliniat la bodySizeLimit din next.config.ts

export async function uploadCourseMaterial(
  _prevState: MaterialFormState,
  formData: FormData
): Promise<MaterialFormState> {
  const session = await requireAdmin();

  const title = String(formData.get("title") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const file = formData.get("file");

  if (!title) {
    return { error: "Titlul este obligatoriu." };
  }
  if (title.length > 255) {
    return { error: "Titlul este prea lung (maxim 255 de caractere)." };
  }
  if (!(file instanceof File) || file.size === 0) {
    return { error: "Selectează un fișier." };
  }
  if (file.size > MAX_FILE_SIZE_BYTES) {
    return { error: "Fișierul este prea mare (limită 50MB)." };
  }
  if (!isAllowedExtension(file.name)) {
    return { error: "Tip de fișier nepermis. Acceptat: PDF, Word, PowerPoint, Excel, audio, video, ZIP." };
  }

  const diskFileName = await saveCourseMaterialFile(file);

  try {
    await db.transaction(async (tx) => {
      const [created] = await tx.insert(courseMaterials).values({
        title,
        description: description || null,
        filePath: diskFileName,
        originalFileName: file.name,
        // Intenționat nepublicat: adminul pregătește cursurile în avans și le face vizibile manual,
        // când ajunge la ora respectivă (cerință client 2026-07-28).
        published: false,
      }).returning({ id: courseMaterials.id });
      await recordAdminChange(tx, session, {
        action: "material.upload",
        summary: `Material incarcat (nepublicat): „${title}" (${file.name})`,
        details: { materialId: created.id, title, fileName: file.name },
      });
    });
  } catch (error) {
    // Randul (si intrarea din istoric) s-a anulat: fisierul scris deja nu mai are cine sa-l foloseasca.
    await deleteCourseMaterialFile(diskFileName).catch(() => undefined);
    throw error;
  }

  revalidatePath("/admin/materiale");
  return null;
}

export async function setMaterialPublished(
  materialId: number,
  published: boolean
): Promise<void> {
  const session = await requireAdmin();

  // Argumentele unui Server Action vin de la client — validate ca în updateCourseMaterial.
  if (!Number.isInteger(materialId)) return;

  await db.transaction(async (tx) => {
    const [previous] = await tx
      .select({ title: courseMaterials.title, published: courseMaterials.published })
      .from(courseMaterials)
      .where(eq(courseMaterials.id, materialId))
      .limit(1)
      .for("update");
    if (!previous) return;

    await tx
      .update(courseMaterials)
      .set({ published })
      .where(eq(courseMaterials.id, materialId));

    if (previous.published === published) return;
    await recordAdminChange(tx, session, {
      action: published ? "material.publish" : "material.unpublish",
      summary: `Material ${published ? "publicat" : "ascuns studentilor"}: „${previous.title}"`,
      details: { materialId, from: previous.published, to: published },
    });
  });

  revalidatePath("/admin/materiale");
  revalidatePath("/portal/materiale");
}

export async function updateCourseMaterial(
  _prevState: EditMaterialState,
  formData: FormData
): Promise<EditMaterialState> {
  const session = await requireAdmin();

  const materialId = Number(formData.get("materialId"));
  const title = String(formData.get("title") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();

  if (!Number.isInteger(materialId)) {
    return { error: "Material inexistent." };
  }
  if (!title) {
    return { error: "Titlul este obligatoriu." };
  }
  if (title.length > 255) {
    return { error: "Titlul este prea lung (maxim 255 de caractere)." };
  }

  await db.transaction(async (tx) => {
    const [previous] = await tx
      .select({ title: courseMaterials.title, description: courseMaterials.description })
      .from(courseMaterials)
      .where(eq(courseMaterials.id, materialId))
      .limit(1)
      .for("update");
    if (!previous) return;

    await tx
      .update(courseMaterials)
      .set({ title, description: description || null })
      .where(eq(courseMaterials.id, materialId));

    const titleChanged = previous.title !== title;
    const descriptionChanged = (previous.description ?? "") !== description;
    if (!titleChanged && !descriptionChanged) return;
    await recordAdminChange(tx, session, {
      action: "material.update",
      summary: titleChanged
        ? `Material redenumit: „${previous.title}" → „${title}"${descriptionChanged ? " (si descrierea)" : ""}`
        : `Material: descriere modificata la „${title}"`,
      details: {
        materialId,
        title: titleChanged ? { from: previous.title, to: title } : undefined,
        description: descriptionChanged ? { from: previous.description, to: description || null } : undefined,
      },
    });
  });

  revalidatePath("/admin/materiale");
  revalidatePath("/portal/materiale");
  return { ok: true };
}

export async function deleteCourseMaterial(materialId: number): Promise<void> {
  const session = await requireAdmin();

  const [material] = await db
    .select({ filePath: courseMaterials.filePath, title: courseMaterials.title, originalFileName: courseMaterials.originalFileName })
    .from(courseMaterials)
    .where(eq(courseMaterials.id, materialId))
    .limit(1);

  if (!material) return;

  const deleted = await db.transaction(async (tx) => {
    // Doua stergeri concurente: doar cea care chiar sterge randul scrie in istoric.
    const rows = await tx.delete(courseMaterials).where(eq(courseMaterials.id, materialId))
      .returning({ id: courseMaterials.id });
    if (rows.length === 0) return false;
    await recordAdminChange(tx, session, {
      action: "material.delete",
      summary: `Material sters: „${material.title}" (${material.originalFileName})`,
      details: { materialId, title: material.title, fileName: material.originalFileName },
    });
    return true;
  });
  if (deleted) await deleteCourseMaterialFile(material.filePath);

  revalidatePath("/admin/materiale");
  revalidatePath("/portal/materiale");
}
