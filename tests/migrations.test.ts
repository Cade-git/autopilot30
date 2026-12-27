import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { FakeSupabase } from "./fakeSupabase";

const DIR = "supabase/migrations";
const files = readdirSync(DIR).sort();

describe("migrations", () => {
  it("are numbered one after the other, each number once", () => {
    expect(files.map((f) => Number(f.slice(0, 3)))).toEqual(files.map((_, i) => i + 1));
  });

  it("from 008 on can be run a second time without changing anything", async () => {
    const { pg } = await FakeSupabase.start();
    const shape = async () => JSON.stringify([
      (await pg.query("select table_name, column_name, data_type, column_default, is_nullable from information_schema.columns where table_schema = 'public' order by 1, 2")).rows,
      (await pg.query("select conrelid::regclass::text t, conname, pg_get_constraintdef(oid) d from pg_constraint where connamespace = 'public'::regnamespace order by 1, 2")).rows,
      (await pg.query("select tablename, policyname, permissive, cmd, qual, with_check from pg_policies where schemaname = 'public' order by 1, 2")).rows,
      (await pg.query("select indexdef from pg_indexes where schemaname = 'public' order by 1")).rows,
      (await pg.query("select proname, prosrc, proacl::text from pg_proc where pronamespace = 'public'::regnamespace order by 1, 2")).rows,
      (await pg.query("select relname, relacl::text, relrowsecurity from pg_class where relnamespace = 'public'::regnamespace order by 1")).rows,
    ]);
    const before = await shape();
    for (const f of files.slice(7)) await pg.exec(readFileSync(`${DIR}/${f}`, "utf8"));
    expect(await shape()).toBe(before);
  });
});
