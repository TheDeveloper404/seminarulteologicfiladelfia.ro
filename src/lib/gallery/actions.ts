"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { galleryAlbums, galleryPhotos } from "@/db/schema";
import { requireAdmin } from "@/lib/auth/require-admin";
import { recordAdminChange } from "@/lib/audit/admin-audit";
import { deleteGalleryPhoto, isAllowedImageExtension, saveGalleryPhoto } from "./storage";
import { slugify } from "./slugify";

export type AlbumFormState = { error: string } | null;
export type PhotoUploadState = { error: string } | null;

const MAX_FILE_SIZE_BYTES = 20 * 1024 * 1024; // 20MB — poze de telefon/aparat foto

export async function createAlbum(
  _prevState: AlbumFormState,
  formData: FormData
): Promise<AlbumFormState> {
  const session = await requireAdmin();

  const title = String(formData.get("title") ?? "").trim();
  const year = Number(formData.get("year"));

  if (!title) {
    return { error: "Titlul este obligatoriu." };
  }
  if (!Number.isInteger(year) || year < 1990 || year > 2100) {
    return { error: "Anul nu este valid." };
  }

  const baseSlug = slugify(title, year);
  let slug = baseSlug;
  let attempt = 1;
  while (true) {
    const [existing] = await db
      .select({ id: galleryAlbums.id })
      .from(galleryAlbums)
      .where(eq(galleryAlbums.slug, slug))
      .limit(1);
    if (!existing) break;
    attempt += 1;
    slug = `${baseSlug}-${attempt}`;
  }

  await db.transaction(async (tx) => {
    const [created] = await tx.insert(galleryAlbums).values({ title, year, slug })
      .returning({ id: galleryAlbums.id });
    await recordAdminChange(tx, session, {
      action: "gallery.album_create",
      summary: `Album creat: „${title}" (${year})`,
      details: { albumId: created.id, title, year },
    });
  });

  revalidatePath("/admin/galerie");
  revalidatePath("/arhiva");
  redirect("/admin/galerie");
}

export async function deleteAlbum(albumId: number): Promise<void> {
  const session = await requireAdmin();

  // Albumul se blocheaza (FOR UPDATE) inainte de a citi pozele: o incarcare concurenta in acelasi album
  // asteapta, deci lista de poze (fisierele de sters + numarul din istoric) e exact ce sterge cascada.
  const result = await db.transaction(async (tx) => {
    const [album] = await tx
      .select()
      .from(galleryAlbums)
      .where(eq(galleryAlbums.id, albumId))
      .limit(1)
      .for("update");
    if (!album) return null;
    const photos = await tx
      .select({ fileName: galleryPhotos.fileName })
      .from(galleryPhotos)
      .where(eq(galleryPhotos.albumId, albumId));

    await tx.delete(galleryAlbums).where(eq(galleryAlbums.id, albumId));
    await recordAdminChange(tx, session, {
      action: "gallery.album_delete",
      summary: `Album sters: „${album.title}" (${album.year}), cu ${photos.length} poze`,
      details: { albumId, title: album.title, year: album.year, photoCount: photos.length },
    });
    return { album, photos };
  });

  // Fisierele se sterg doar dupa ce randurile au disparut din DB: daca tranzactia pica, albumul
  // public ramane intreg, nu cu poze lipsa.
  if (result) {
    // Albumul e deja sters din DB: un fisier care nu se poate sterge nu transforma stergerea in eroare.
    await Promise.all(
      result.photos.map((p) => deleteGalleryPhoto(result.album.year, p.fileName).catch(() => undefined))
    );
  }

  revalidatePath("/admin/galerie");
  revalidatePath("/arhiva");
  redirect("/admin/galerie");
}

export async function uploadGalleryPhoto(
  albumId: number,
  _prevState: PhotoUploadState,
  formData: FormData
): Promise<PhotoUploadState> {
  const session = await requireAdmin();

  const [album] = await db
    .select()
    .from(galleryAlbums)
    .where(eq(galleryAlbums.id, albumId))
    .limit(1);
  if (!album) {
    return { error: "Albumul nu a fost găsit." };
  }

  const files = formData.getAll("photos").filter((f): f is File => f instanceof File && f.size > 0);
  if (files.length === 0) {
    return { error: "Selectează cel puțin o poză." };
  }
  for (const file of files) {
    if (file.size > MAX_FILE_SIZE_BYTES) {
      return { error: `„${file.name}" e prea mare (limită 20MB).` };
    }
    if (!isAllowedImageExtension(file.name)) {
      return { error: `„${file.name}" nu e un format de imagine acceptat (jpg, png, webp).` };
    }
  }

  // Tot lotul intr-o singura tranzactie, cu o singura intrare in istoric („N poze adaugate"); daca
  // ceva pica, fisierele scrise deja se sterg, ca sa nu ramana pe disc fara rand in DB.
  const fileNames: string[] = [];
  try {
    for (const file of files) {
      fileNames.push(await saveGalleryPhoto(album.year, file));
    }
    await db.transaction(async (tx) => {
      await tx.insert(galleryPhotos).values(fileNames.map((fileName) => ({ albumId, fileName })));
      await recordAdminChange(tx, session, {
        action: "gallery.photo_upload",
        summary: `${fileNames.length === 1 ? "1 poza adaugata" : `${fileNames.length} poze adaugate`} in albumul „${album.title}" (${album.year})`,
        details: { albumId, fileNames },
      });
    });
  } catch (error) {
    await Promise.all(fileNames.map((fileName) => deleteGalleryPhoto(album.year, fileName).catch(() => undefined)));
    throw error;
  }

  revalidatePath(`/admin/galerie/${albumId}`);
  revalidatePath(`/arhiva/${album.slug}`);
  return null;
}

export async function deletePhoto(photoId: number): Promise<void> {
  const session = await requireAdmin();

  const [photo] = await db
    .select()
    .from(galleryPhotos)
    .where(eq(galleryPhotos.id, photoId))
    .limit(1);
  if (!photo) return;

  const [album] = await db
    .select()
    .from(galleryAlbums)
    .where(eq(galleryAlbums.id, photo.albumId))
    .limit(1);

  const deleted = await db.transaction(async (tx) => {
    // Doua stergeri concurente: doar cea care chiar sterge randul scrie in istoric.
    const rows = await tx.delete(galleryPhotos).where(eq(galleryPhotos.id, photoId))
      .returning({ id: galleryPhotos.id });
    if (rows.length === 0) return false;
    await recordAdminChange(tx, session, {
      action: "gallery.photo_delete",
      summary: album
        ? `Poza stearsa din albumul „${album.title}" (${album.year})`
        : "Poza stearsa",
      details: { albumId: photo.albumId, fileName: photo.fileName },
    });
    return true;
  });

  if (album && deleted) {
    await deleteGalleryPhoto(album.year, photo.fileName);
    revalidatePath(`/admin/galerie/${album.id}`);
    revalidatePath(`/arhiva/${album.slug}`);
  }
}
