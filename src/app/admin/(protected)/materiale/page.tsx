import { requireAdmin } from "@/lib/auth/require-admin";
import type { Metadata } from "next";
import { desc } from "drizzle-orm";
import { EyeOff, FileText } from "lucide-react";
import { db } from "@/db";
import { courseMaterials } from "@/db/schema";
import { UploadForm } from "./upload-form";
import { MaterialsTable } from "./materials-table";
import { PageHeader } from "@/components/app-shell/page-header";
import { EmptyState } from "@/components/app-shell/empty-state";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Materiale de curs",
  robots: { index: false, follow: false },
};

export default async function CourseMaterialsPage() {
  await requireAdmin();
  const materials = await db
    .select()
    .from(courseMaterials)
    .orderBy(desc(courseMaterials.uploadedAt));

  const drafts = materials.filter((material) => !material.published);
  const published = materials.filter((material) => material.published);

  return (
    <div>
      <PageHeader
        title="Materiale de curs"
        description="Materialele încărcate rămân ascunse studenților până le publici tu, cu butonul „Publică”."
      />

      {/* O singura coloana: formularul de adaugare sus, pe toata latimea, listele dedesubt. */}
      <div className="mt-6 flex flex-col gap-8">
        <Card>
          <CardHeader>
            <CardTitle>Adaugă material</CardTitle>
          </CardHeader>
          <CardContent>
            <UploadForm />
          </CardContent>
        </Card>

        {materials.length === 0 ? (
          <EmptyState
            icon={FileText}
            title="Niciun material încărcat încă"
            description="Alege un fișier de mai sus ca să-l adaugi."
            className="mt-0"
          />
        ) : (
          <div className="flex flex-col gap-8">
            <section>
              <h2 className="text-base font-medium">
                Pregătite — nevizibile studenților{" "}
                <span className="text-muted-foreground">({drafts.length})</span>
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Le încarci din timp; studenții nu le văd până apeși „Publică”.
              </p>
              {drafts.length === 0 ? (
                <EmptyState
                  icon={EyeOff}
                  title="Nimic în așteptare"
                  description="Toate materialele încărcate sunt deja publicate."
                  className="mt-4"
                />
              ) : (
                <div className="mt-4">
                  <MaterialsTable materials={drafts} />
                </div>
              )}
            </section>

            <section>
              <h2 className="text-base font-medium">
                Vizibile studenților{" "}
                <span className="text-muted-foreground">({published.length})</span>
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Apar în portalul studenților, gata de descărcat. „Ascunde” le retrage imediat.
              </p>
              {published.length === 0 ? (
                <EmptyState
                  icon={FileText}
                  title="Niciun material publicat"
                  description="Publică un material de mai sus ca să apară în portalul studenților."
                  className="mt-4"
                />
              ) : (
                <div className="mt-4">
                  <MaterialsTable materials={published} />
                </div>
              )}
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
