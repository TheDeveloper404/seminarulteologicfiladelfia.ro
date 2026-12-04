import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { readFile } from "node:fs/promises";
import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";

const state = vi.hoisted(() => ({ db: null as ReturnType<typeof drizzle> | null }));
vi.mock("@/db", () => ({ get db() { return state.db; } }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/auth/require-admin", () => ({ requireAdmin: async () => ({ adminId: 1 }) }));

import { addGrade, deleteGrade } from "@/lib/grades/actions";
import { setTuitionPaid } from "@/lib/tuition/actions";

const connectionString = process.env.AUDIT_TEST_DATABASE_URL;
const schema = `audit_test_${process.pid}_${Date.now()}`;
let pool: Pool;
let setupPool: Pool;

function gradeForm(grade: string) {
  const data = new FormData();
  data.set("subject", "Ermeneutica");
  data.set("grade", grade);
  data.set("gradedAt", "2026-12-01");
  return data;
}

// Acelasi model ca la prezenta/taxe: opt-in, doar seminar_staging, schema izolata stearsa la final.
describe.skipIf(!connectionString)("admin audit log PostgreSQL integration", () => {
  beforeAll(async () => {
    if (new URL(connectionString!).pathname !== "/seminar_staging") {
      throw new Error("Audit integration requires seminar_staging.");
    }
    setupPool = new Pool({ connectionString });
    await setupPool.query(`CREATE SCHEMA "${schema}"`);
    pool = new Pool({ connectionString, options: `-c search_path=${schema}`, max: 4 });
    state.db = drizzle(pool);
  });

  beforeEach(async () => {
    await pool.query("DROP TABLE IF EXISTS admin_audit_log, student_tuition, tuition_months, grades, students, admins CASCADE");
    await pool.query("CREATE TABLE admins (id integer PRIMARY KEY)");
    await pool.query("INSERT INTO admins (id) VALUES (1)");
    await pool.query("CREATE TABLE students (id integer PRIMARY KEY)");
    await pool.query("INSERT INTO students (id) VALUES (7)");
    await pool.query(`CREATE TABLE grades (
      id serial PRIMARY KEY,
      student_id integer NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      subject varchar(255) NOT NULL,
      grade numeric(4, 2) NOT NULL,
      graded_at date NOT NULL,
      created_at timestamp NOT NULL DEFAULT now()
    )`);
    await pool.query("CREATE TABLE tuition_months (id serial PRIMARY KEY, month date NOT NULL UNIQUE, amount integer NOT NULL)");
    await pool.query(`CREATE TABLE student_tuition (
      id serial PRIMARY KEY,
      month_id integer NOT NULL REFERENCES tuition_months(id) ON DELETE CASCADE,
      student_id integer NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      paid boolean NOT NULL DEFAULT false
    )`);
    // Migrarea reala; FK-ul spre admins indica schema de test in loc de "public".
    const migration = await readFile("drizzle/0012_admin_audit_log.sql", "utf8");
    await pool.query(migration.replaceAll('"public".', ""));
  });

  afterAll(async () => {
    await pool?.end();
    if (setupPool) {
      await setupPool.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
      await setupPool.end();
    }
  });

  it("scrie modificarea si intrarea din istoric impreuna, cu adminul si ora", async () => {
    await addGrade(7, null, gradeForm("9"));

    expect((await pool.query("SELECT grade FROM grades")).rows).toEqual([{ grade: "9.00" }]);
    const log = (await pool.query("SELECT admin_id, action, student_id, summary, created_at FROM admin_audit_log")).rows;
    expect(log).toEqual([{
      admin_id: 1, action: "grade.add", student_id: 7,
      summary: "Nota adaugata: Ermeneutica — 9 (01.12.2026)", created_at: expect.any(Date),
    }]);
  });

  // Ori ambele, ori niciuna: daca intrarea din istoric nu se poate scrie, nota nu se salveaza.
  it("anuleaza nota daca intrarea din istoric nu se poate scrie", async () => {
    await pool.query("ALTER TABLE admin_audit_log ADD CONSTRAINT reject_all CHECK (false) NOT VALID");

    await expect(addGrade(7, null, gradeForm("9"))).rejects.toThrow();

    expect((await pool.query("SELECT count(*)::integer AS n FROM grades")).rows[0].n).toBe(0);
  });

  it("anuleaza schimbarea platii daca intrarea din istoric nu se poate scrie", async () => {
    await pool.query("INSERT INTO tuition_months (id, month, amount) VALUES (1, '2026-10-01', 60)");
    await pool.query("INSERT INTO student_tuition (id, month_id, student_id, paid) VALUES (31, 1, 7, false)");
    await pool.query("ALTER TABLE admin_audit_log ADD CONSTRAINT reject_all CHECK (false) NOT VALID");

    expect(await setTuitionPaid(31, true, null, new FormData())).toEqual({ error: "Plata nu a putut fi actualizată. Încearcă din nou." });

    expect((await pool.query("SELECT paid FROM student_tuition WHERE id = 31")).rows).toEqual([{ paid: false }]);
  });

  it("pastreaza istoricul dupa stergerea studentului si a adminului", async () => {
    await addGrade(7, null, gradeForm("9"));
    const [{ id }] = (await pool.query("SELECT id FROM grades")).rows;
    await deleteGrade(id, 7);

    await pool.query("DELETE FROM students WHERE id = 7");
    await pool.query("DELETE FROM admins WHERE id = 1");

    const log = (await pool.query("SELECT action, student_id, admin_id FROM admin_audit_log ORDER BY id")).rows;
    expect(log).toEqual([
      { action: "grade.add", student_id: 7, admin_id: null },
      { action: "grade.delete", student_id: 7, admin_id: null },
    ]);
  });
});
