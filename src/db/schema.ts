import {
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  serial,
  text,
  timestamp,
  unique,
  varchar,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

export const admins = pgTable("admins", {
  id: serial("id").primaryKey(),
  email: varchar("email", { length: 255 }).notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// Setare unică (singleton) pentru parola comună de acces a studenților.
export const appSettings = pgTable("app_settings", {
  id: integer("id").primaryKey().default(1),
  sharedPasswordHash: text("shared_password_hash").notNull(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const students = pgTable("students", {
  id: serial("id").primaryKey(),
  // ID de login: generat aleator la creare, nu secvențial (vezi
  // docs/decizie-infrastructura-si-functionalitati-noi.md secțiunea 7).
  publicId: varchar("public_id", { length: 12 }).notNull().unique(),
  // Nr. matricol din registrul de înscriere (continuă numerotarea de pe hârtie: 689–712 la
  // 2024–2025). Se tipărește pe diplomă/certificat ca „Nr. …/dată”. Se atribuie automat la
  // creare (max + 1, vezi src/lib/students/matricol.ts). Null la rândurile istorice (registrele
  // 1–688 nu sunt digitalizate) și la cei fără intrare în registru, până se completează manual.
  matricolNumber: integer("matricol_number").unique(),
  fullName: varchar("full_name", { length: 255 }).notNull(),
  phone: varchar("phone", { length: 30 }),
  email: varchar("email", { length: 255 }),
  enrollmentYear: integer("enrollment_year").notNull(),
  // Anul curent de studiu (1 sau 2) — actualizat manual de admin, nu există calendar academic
  // din care platforma să-l deducă automat.
  studyYear: integer("study_year").notNull().default(1),
  graduated: boolean("graduated").notNull().default(false),
  graduatedAt: timestamp("graduated_at"),
  // Date personale necesare pentru generarea diplomei/certificatului — opționale, completate
  // pe măsură ce sunt disponibile (înscriere, apoi eventual actualizate până la absolvire).
  birthDate: date("birth_date"),
  birthLocality: varchar("birth_locality", { length: 255 }),
  birthCounty: varchar("birth_county", { length: 255 }),
  address: text("address"),
  baptismDate: date("baptism_date"),
  homeChurch: varchar("home_church", { length: 255 }),
  notes: text("notes"),
  // Rând istoric importat din arhiva pe hârtie (evidența absolvenților dinainte de portal) — nu
  // are cont funcțional de portal, doar apare informativ în lista de absolvenți. Nu poate primi
  // diplomă/certificat generat (nu are datele de naștere necesare, decizie explicită).
  isHistoricalImport: boolean("is_historical_import").notNull().default(false),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const courseMaterials = pgTable("course_materials", {
  id: serial("id").primaryKey(),
  title: varchar("title", { length: 255 }).notNull(),
  description: text("description"),
  // Nume de fișier pe disc (generat, ex. UUID+extensie) — nu vine din input-ul utilizatorului.
  filePath: text("file_path").notNull(),
  // Numele original al fișierului, doar pentru afișare/descărcare (Content-Disposition).
  originalFileName: varchar("original_file_name", { length: 255 }).notNull(),
  // Draft implicit la upload — admin îl face vizibil studenților manual, când decide (nu vrea ca
  // materialele să fie disponibile în avans, ca să nu scadă prezența la curs).
  published: boolean("published").notNull().default(false),
  uploadedAt: timestamp("uploaded_at").notNull().defaultNow(),
});

export const attendance = pgTable("attendance", {
  id: serial("id").primaryKey(),
  studentId: integer("student_id")
    .notNull()
    .references(() => students.id, { onDelete: "cascade" }),
  sessionDate: date("session_date").notNull(),
  present: boolean("present").notNull().default(false),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (table) => [
  unique("attendance_student_session_unique").on(table.studentId, table.sessionDate),
]);

// Sesiuni server-side pe cookie (fără JWT). `id` e hash-ul (sha256) al token-ului din cookie,
// niciodată token-ul brut — dacă baza de date e compromisă, token-urile din cookie-urile
// utilizatorilor rămân neexploatabile.
export const sessions = pgTable("sessions", {
  id: text("id").primaryKey(),
  role: varchar("role", { length: 10 }).notNull(), // "admin" | "student"
  adminId: integer("admin_id").references(() => admins.id, { onDelete: "cascade" }),
  studentId: integer("student_id").references(() => students.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const grades = pgTable("grades", {
  id: serial("id").primaryKey(),
  studentId: integer("student_id")
    .notNull()
    .references(() => students.id, { onDelete: "cascade" }),
  subject: varchar("subject", { length: 255 }).notNull(),
  grade: numeric("grade", { precision: 4, scale: 2 }).notNull(),
  gradedAt: date("graded_at").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const tuitionMonths = pgTable("tuition_months", {
  id: serial("id").primaryKey(),
  month: date("month").notNull().unique(),
  amount: integer("amount").notNull(),
}, (table) => [
  check("tuition_months_first_day", sql`extract(day from ${table.month}) = 1`),
  check("tuition_months_amount", sql`${table.amount} = 60`),
]);

export const studentTuition = pgTable("student_tuition", {
  id: serial("id").primaryKey(),
  monthId: integer("month_id").notNull().references(() => tuitionMonths.id, { onDelete: "cascade" }),
  studentId: integer("student_id").notNull().references(() => students.id, { onDelete: "cascade" }),
  paid: boolean("paid").notNull().default(false),
}, (table) => [
  unique("student_tuition_month_student_unique").on(table.monthId, table.studentId),
  index("student_tuition_student_idx").on(table.studentId),
]);

// Galerie foto publică — doar imagini, fără video (decizie explicită). Fișierele stau în
// `public/gallery/<year>/`, servite direct (public, fără autentificare), spre deosebire de
// materialele de curs care sunt protejate.
export const galleryAlbums = pgTable("gallery_albums", {
  id: serial("id").primaryKey(),
  slug: varchar("slug", { length: 255 }).notNull().unique(),
  title: varchar("title", { length: 255 }).notNull(),
  year: integer("year").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const galleryPhotos = pgTable("gallery_photos", {
  id: serial("id").primaryKey(),
  albumId: integer("album_id")
    .notNull()
    .references(() => galleryAlbums.id, { onDelete: "cascade" }),
  // Nume de fișier pe disc (generat, ex. UUID+extensie), relativ la `public/gallery/<year>/`.
  fileName: text("file_name").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const graduationDocumentType = pgEnum("graduation_document_type", [
  "diploma",
  "certificat",
]);

// Diplome/certificate generate — un rând per document emis. Persistat (nu regenerat la fiecare
// cerere), pentru că numărul de înregistrare e pus manual de administrație și trebuie să rămână
// fix la redescărcare, nu recalculat cu alte date.
export const graduationDocuments = pgTable("graduation_documents", {
  id: serial("id").primaryKey(),
  studentId: integer("student_id")
    .notNull()
    .references(() => students.id, { onDelete: "cascade" }),
  type: graduationDocumentType("type").notNull(),
  issueNumber: varchar("issue_number", { length: 50 }).notNull(),
  issueDate: date("issue_date").notNull(),
  // Nume de fișier pe disc (generat, ex. UUID+extensie), la fel ca `courseMaterials.filePath`.
  filePath: text("file_path").notNull(),
  generatedAt: timestamp("generated_at").notNull().defaultNow(),
});

// Rate limiting persistent (Postgres, nu in-memory) — supraviețuiește restart-urilor de deploy.
// `key` e namespaced per caz de utilizare (ex. `contact:1.2.3.4`, `admin-login:1.2.3.4`).
export const rateLimitAttempts = pgTable("rate_limit_attempts", {
  key: text("key").primaryKey(),
  count: integer("count").notNull().default(1),
  resetAt: timestamp("reset_at").notNull(),
});

// Istoric al modificarilor facute de admin (note, taxe, prezenta, studenti, materiale, documente,
// galerie). Scris in aceeasi tranzactie cu modificarea. `studentId` fara FK: intrarea ramane si
// dupa stergerea studentului. Numele studentului NU se copiaza aici (se afiseaza prin join), iar la
// fisa studentului se pastreaza doar ce campuri s-au schimbat, nu valorile (date personale).
export const adminAuditLog = pgTable("admin_audit_log", {
  id: serial("id").primaryKey(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  adminId: integer("admin_id").references(() => admins.id, { onDelete: "set null" }),
  action: varchar("action", { length: 64 }).notNull(),
  studentId: integer("student_id"),
  summary: text("summary").notNull(),
  details: jsonb("details"),
}, (table) => [
  index("admin_audit_log_created_at_idx").on(table.createdAt.desc()),
]);
