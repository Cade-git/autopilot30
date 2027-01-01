import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { FakeSupabase } from "./fakeSupabase";

const ID = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

/** The plan Postgres picks for a question one signed-in person asks. */
async function plan(supabase: FakeSupabase, sql: string, user = ID(7)): Promise<string> {
  return supabase.pg.transaction(async (tx) => {
    await tx.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: user })]);
    await tx.exec("set local role authenticated");
    return (await tx.query<{ "QUERY PLAN": string }>(`explain ${sql}`)).rows.map((row) => row["QUERY PLAN"]).join("\n");
  });
}

describe("indexes for one person's rows", () => {
  let supabase: FakeSupabase;
  beforeAll(async () => {
    supabase = await FakeSupabase.start();
    await supabase.pg.exec(`
      insert into auth.users select ('00000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid from generate_series(1, 1000) n;
      insert into public.custom_recipes (id, user_id, title, slot, calories, protein_g, carbs, fat)
        select 'r' || n, ('00000000-0000-4000-8000-' || lpad((n % 1000 + 1)::text, 12, '0'))::uuid, 'Soup', 'lunch', 400, 30, 30, 10 from generate_series(1, 5000) n;
      insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
        select ('00000000-0000-4000-8000-' || lpad((n % 1000 + 1)::text, 12, '0'))::uuid, 'https://push.example/' || n, 'k', 'a' from generate_series(1, 2000) n;
      analyze public.custom_recipes; analyze public.push_subscriptions;`);
  }, 60_000);

  it("finds my recipes without reading everybody's", async () => {
    const seen = await plan(supabase, "select * from public.custom_recipes order by updated_at desc");
    expect(seen).toContain("custom_recipes_user_updated_idx");
    expect(seen).not.toContain("Seq Scan");
  });

  it("finds my phones without reading everybody's", async () => {
    const seen = await plan(supabase, "select endpoint, p256dh, auth from public.push_subscriptions");
    expect(seen).toContain("push_subscriptions_user_idx");
    expect(seen).not.toContain("Seq Scan");
  });

  it("can be run twice", async () => {
    await supabase.pg.exec(readFileSync("supabase/migrations/124_user_indexes.sql", "utf8"));
  });
});
