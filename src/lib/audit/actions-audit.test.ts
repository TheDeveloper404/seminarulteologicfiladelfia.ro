// Istoricul modificarilor din admin: fiecare actiune scrie o intrare cand chiar schimba ceva,
// nu scrie nimic la o actiune fara efect, si esueaza daca intrarea nu se poate scrie
// (intrarea e in aceeasi tranzactie cu modificarea).
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ results: [] as unknown[], audit: vi.fn() }));

// DB fals: orice lant de metode (select/from/where/limit/for, update/set, delete/returning...) e
// acceptat; fiecare `await` pe un lant consuma urmatorul rezultat din `state.results`.
vi.mock("@/db", () => {
  const chain = (): unknown =>
    new Proxy(() => undefined, {
      get(_target, prop) {
        if (prop === "then") {
          const result = state.results.shift();
          return (resolve: (v: unknown) => void, reject: (e: unknown) => void) =>
            result instanceof Error ? reject(result) : resolve(result);
        }
        if (prop === "transaction") return (callback: (tx: unknown) => unknown) => callback(chain());
        return () => chain();
      },
    });
  return { db: chain() };
});
vi.mock("@/lib/auth/require-admin", () => ({ requireAdmin: vi.fn().mockResolvedValue({ adminId: 1 }) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: () => { throw new Error("test redirect"); } }));
vi.mock("@/lib/audit/admin-audit", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./admin-audit")>()),
  recordAdminChange: (_tx: unknown, session: unknown, entry: unknown) => state.audit(session, entry),
}));
vi.mock("@/lib/documents/storage", () => ({ deleteGeneratedDocumentFile: vi.fn(), saveGeneratedDocument: vi.fn() }));
vi.mock("@/lib/course-materials/storage", () => ({
  deleteCourseMaterialFile: vi.fn(), saveCourseMaterialFile: vi.fn(), isAllowedExtension: () => true,
}));
vi.mock("@/lib/gallery/storage", () => ({
  deleteGalleryPhoto: vi.fn(), saveGalleryPhoto: vi.fn(), isAllowedImageExtension: () => true,
}));

const grades = await import("@/lib/grades/actions");
const studentsActions = await import("@/lib/students/actions");
const materials = await import("@/lib/course-materials/actions");
const documents = await import("@/lib/documents/actions");
const gallery = await import("@/lib/gallery/actions");

function form(fields: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
}

beforeEach(() => {
  state.results = [];
  state.audit.mockReset().mockResolvedValue(undefined);
});

describe("note", () => {
  it("adaugare: nota, disciplina si data", async () => {
    state.results = [undefined];
    await grades.addGrade(7, null, form({ subject: "Ermeneutica", grade: "9", gradedAt: "2026-12-01" }));
    expect(state.audit).toHaveBeenCalledExactlyOnceWith({ adminId: 1 }, {
      action: "grade.add",
      studentId: 7,
      summary: "Nota adaugata: Ermeneutica — 9 (01.12.2026)",
      details: { subject: "Ermeneutica", grade: "9", gradedAt: "2026-12-01" },
    });
  });

  it("modificare: valoarea veche → noua", async () => {
    state.results = [[{ subject: "Ermeneutica", grade: "7.00", gradedAt: "2026-12-01" }], undefined];
    await grades.updateGrade(3, 7, null, form({ subject: "Ermeneutica", grade: "8.5", gradedAt: "2026-12-01" }));
    expect(state.audit.mock.calls[0][1]).toMatchObject({
      action: "grade.update",
      summary: "Nota modificata: Ermeneutica 7 (01.12.2026) → Ermeneutica 8.5 (01.12.2026)",
    });
  });

  it("modificare fara schimbare reala (7 vs 7.00) nu scrie in istoric", async () => {
    state.results = [[{ subject: "Ermeneutica", grade: "7.00", gradedAt: "2026-12-01" }], undefined];
    await grades.updateGrade(3, 7, null, form({ subject: "Ermeneutica", grade: "7", gradedAt: "2026-12-01" }));
    expect(state.audit).not.toHaveBeenCalled();
  });

  it("nota altui student (id-uri nepotrivite) nu se modifica si nu apare in istoric", async () => {
    state.results = [[]];
    await grades.updateGrade(3, 99, null, form({ subject: "X", grade: "5", gradedAt: "2026-12-01" }));
    expect(state.audit).not.toHaveBeenCalled();
  });

  it("stergere: ce nota a fost stearsa", async () => {
    state.results = [[{ subject: "Omiletica", grade: "10.00", gradedAt: "2026-11-20" }]];
    await grades.deleteGrade(3, 7);
    expect(state.audit.mock.calls[0][1]).toMatchObject({
      action: "grade.delete", studentId: 7, summary: "Nota stearsa: Omiletica — 10 (20.11.2026)",
    });
  });

  it("daca istoricul nu se poate scrie, actiunea esueaza", async () => {
    state.results = [undefined];
    state.audit.mockRejectedValue(new Error("audit failure"));
    await expect(grades.addGrade(7, null, form({ subject: "X", grade: "9", gradedAt: "2026-12-01" })))
      .rejects.toThrow("audit failure");
  });
});

describe("studenti", () => {
  const previous = {
    matricolNumber: 712, fullName: "Popescu Ion", phone: null, email: null, enrollmentYear: 2025,
    studyYear: 1, graduated: false, graduatedAt: null, birthDate: null, birthLocality: null,
    birthCounty: null, address: null, baptismDate: null, homeChurch: null, notes: null,
  };
  const editForm = (extra: Record<string, string> = {}) =>
    form({ fullName: "Popescu Ion", enrollmentYear: "2025", matricolNumber: "712", ...extra });

  it("editare: an de studiu schimbat", async () => {
    state.results = [[previous], undefined];
    await expect(studentsActions.updateStudent(7, null, editForm({ studyYear: "2" }))).rejects.toThrow("test redirect");
    expect(state.audit.mock.calls[0][1]).toMatchObject({
      action: "student.update", studentId: 7, summary: "Fisa studentului: An de studiu: 1 → 2",
    });
  });

  it("editare fara nicio schimbare nu scrie in istoric", async () => {
    state.results = [[previous], undefined];
    await expect(studentsActions.updateStudent(7, null, editForm())).rejects.toThrow("test redirect");
    expect(state.audit).not.toHaveBeenCalled();
  });

  it("stergere: nr. matricol, fara nume", async () => {
    state.results = [[], [{ matricolNumber: 712, graduated: false }]];
    await expect(studentsActions.deleteStudent(7)).rejects.toThrow("test redirect");
    expect(state.audit.mock.calls[0][1]).toMatchObject({
      action: "student.delete", studentId: 7,
      summary: "Student sters (nr. matricol 712), cu notele, prezenta si taxele lui",
    });
    expect(JSON.stringify(state.audit.mock.calls)).not.toContain("Popescu");
  });
});

describe("materiale, documente, galerie", () => {
  it("publicare material", async () => {
    state.results = [[{ title: "Curs 1", published: false }], undefined];
    await materials.setMaterialPublished(5, true);
    expect(state.audit.mock.calls[0][1]).toMatchObject({ action: "material.publish", summary: "Material publicat: „Curs 1\"" });
  });

  it("publicare repetata (deja publicat) nu scrie in istoric", async () => {
    state.results = [[{ title: "Curs 1", published: true }], undefined];
    await materials.setMaterialPublished(5, true);
    expect(state.audit).not.toHaveBeenCalled();
  });

  it("stergere material", async () => {
    state.results = [[{ filePath: "x.pdf", title: "Curs 1", originalFileName: "curs1.pdf" }], [{ id: 5 }]];
    await materials.deleteCourseMaterial(5);
    expect(state.audit.mock.calls[0][1]).toMatchObject({ action: "material.delete", summary: "Material sters: „Curs 1\" (curs1.pdf)" });
  });

  it("stergere diploma", async () => {
    state.results = [[{ filePath: "d.pdf", studentId: 7, type: "diploma", issueNumber: "712", issueDate: "2026-06-30" }], [{ id: 4 }]];
    await documents.deleteGraduationDocument(4);
    expect(state.audit.mock.calls[0][1]).toMatchObject({
      action: "document.delete", studentId: 7, summary: "Diploma stearsa: nr. 712 din 30.06.2026",
    });
  });

  // Doua click-uri/taburi pe Sterge: a doua stergere nu mai gaseste randul si nu dubleaza intrarea.
  it.each([
    ["material", () => materials.deleteCourseMaterial(5), [{ filePath: "x.pdf", title: "Curs 1", originalFileName: "curs1.pdf" }]],
    ["document", () => documents.deleteGraduationDocument(4), [{ filePath: "d.pdf", studentId: 7, type: "diploma", issueNumber: "712", issueDate: "2026-06-30" }]],
    ["poza", () => gallery.deletePhoto(9), [{ albumId: 2, fileName: "a.jpg" }]],
  ])("stergere concurenta (%s deja sters) nu scrie in istoric si nu sterge fisierul", async (kind, run, found) => {
    const storage = kind === "material"
      ? (await import("@/lib/course-materials/storage")).deleteCourseMaterialFile
      : kind === "document"
        ? (await import("@/lib/documents/storage")).deleteGeneratedDocumentFile
        : (await import("@/lib/gallery/storage")).deleteGalleryPhoto;
    vi.mocked(storage).mockClear();
    state.results = kind === "poza" ? [found, [{ id: 2, title: "A", year: 2025, slug: "a" }], []] : [found, []];

    await (run as () => Promise<void>)();

    expect(state.audit).not.toHaveBeenCalled();
    expect(storage).not.toHaveBeenCalled();
  });

  it("stergere album: daca tranzactia pica, pozele raman pe disc", async () => {
    const { deleteGalleryPhoto } = await import("@/lib/gallery/storage");
    vi.mocked(deleteGalleryPhoto).mockClear();
    state.results = [[{ title: "Absolvire", year: 2025 }], [{ fileName: "a.jpg" }], undefined];
    state.audit.mockRejectedValue(new Error("audit failure"));

    await expect(gallery.deleteAlbum(2)).rejects.toThrow("audit failure");
    expect(deleteGalleryPhoto).not.toHaveBeenCalled();
  });

  it("stergere album: titlu, an si cate poze", async () => {
    const { deleteGalleryPhoto } = await import("@/lib/gallery/storage");
    vi.mocked(deleteGalleryPhoto).mockClear().mockResolvedValue(undefined);
    state.results = [[{ title: "Absolvire", year: 2025 }], [{ fileName: "a.jpg" }, { fileName: "b.jpg" }], undefined];
    await expect(gallery.deleteAlbum(2)).rejects.toThrow("test redirect");
    expect(state.audit.mock.calls[0][1]).toMatchObject({
      action: "gallery.album_delete", summary: "Album sters: „Absolvire\" (2025), cu 2 poze",
    });
    expect(deleteGalleryPhoto).toHaveBeenCalledTimes(2);
  });

  it("album inexistent (sters deja): nimic in istoric, niciun fisier sters", async () => {
    const { deleteGalleryPhoto } = await import("@/lib/gallery/storage");
    vi.mocked(deleteGalleryPhoto).mockClear();
    state.results = [[]];
    await expect(gallery.deleteAlbum(2)).rejects.toThrow("test redirect");
    expect(state.audit).not.toHaveBeenCalled();
    expect(deleteGalleryPhoto).not.toHaveBeenCalled();
  });

  it("incarcare de poze: o singura intrare pentru tot lotul", async () => {
    const { saveGalleryPhoto } = await import("@/lib/gallery/storage");
    vi.mocked(saveGalleryPhoto).mockResolvedValueOnce("a.jpg").mockResolvedValueOnce("b.jpg");
    state.results = [[{ id: 2, title: "Absolvire", year: 2025, slug: "absolvire" }], undefined];
    const data = new FormData();
    data.append("photos", new File(["x"], "a.jpg"));
    data.append("photos", new File(["y"], "b.jpg"));

    await gallery.uploadGalleryPhoto(2, null, data);

    expect(state.audit).toHaveBeenCalledExactlyOnceWith({ adminId: 1 }, {
      action: "gallery.photo_upload",
      summary: "2 poze adaugate in albumul „Absolvire\" (2025)",
      details: { albumId: 2, fileNames: ["a.jpg", "b.jpg"] },
    });
  });

  it.each([
    ["poze", "gallery"], ["material", "material"], ["document", "document"],
  ])("daca istoricul pica la incarcare (%s), fisierele scrise se sterg", async (_label, kind) => {
    state.audit.mockRejectedValue(new Error("audit failure"));
    if (kind === "gallery") {
      const storage = await import("@/lib/gallery/storage");
      vi.mocked(storage.saveGalleryPhoto).mockResolvedValueOnce("a.jpg");
      vi.mocked(storage.deleteGalleryPhoto).mockClear().mockResolvedValue(undefined);
      state.results = [[{ id: 2, title: "A", year: 2025, slug: "a" }], undefined];
      const data = new FormData();
      data.append("photos", new File(["x"], "a.jpg"));
      await expect(gallery.uploadGalleryPhoto(2, null, data)).rejects.toThrow("audit failure");
      expect(storage.deleteGalleryPhoto).toHaveBeenCalledExactlyOnceWith(2025, "a.jpg");
    } else if (kind === "material") {
      const storage = await import("@/lib/course-materials/storage");
      vi.mocked(storage.saveCourseMaterialFile).mockResolvedValueOnce("disk.pdf");
      vi.mocked(storage.deleteCourseMaterialFile).mockClear().mockResolvedValue(undefined);
      state.results = [[{ id: 5 }]];
      const data = form({ title: "Curs 1" });
      data.set("file", new File(["x"], "curs1.pdf"));
      await expect(materials.uploadCourseMaterial(null, data)).rejects.toThrow("audit failure");
      expect(storage.deleteCourseMaterialFile).toHaveBeenCalledExactlyOnceWith("disk.pdf");
    } else {
      const storage = await import("@/lib/documents/storage");
      vi.mocked(storage.saveGeneratedDocument).mockResolvedValueOnce("doc.pdf");
      vi.mocked(storage.deleteGeneratedDocumentFile).mockClear().mockResolvedValue(undefined);
      state.results = [[{ id: 7, isHistoricalImport: false, matricolNumber: 712 }], [{ id: 4 }]];
      await expect(documents.generateGraduationDocument(7, null, form({ type: "diploma", issueDate: "2026-06-30" })))
        .rejects.toThrow("audit failure");
      expect(storage.deleteGeneratedDocumentFile).toHaveBeenCalledExactlyOnceWith("doc.pdf");
    }
  });
});
