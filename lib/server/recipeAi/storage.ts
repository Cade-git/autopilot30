import { createClient } from "@supabase/supabase-js";
import { supabaseKey, supabaseUrl } from "../env";

/** Held videos while recipes could be imported from them. Nothing in the app adds files here any more. */
const IMPORT_BUCKET = "recipe-imports";

/** With the secret key and a longer time limit than other database calls. */
function bucket() {
  const url = supabaseUrl();
  const key = supabaseKey();
  if (!url || !key) throw new Error("Supabase is not set up");
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: (input, init) => fetch(input, { ...init, cache: "no-store", signal: AbortSignal.timeout(60_000) }) },
  }).storage.from(IMPORT_BUCKET);
}

/** Deletes files older than `maxAgeMs`, folder by folder. */
export async function deleteOldUploads(maxAgeMs: number, now = Date.now()): Promise<number> {
  const store = bucket();
  const page = 100;
  const listAll = async (folder: string) => {
    const all = [];
    for (let offset = 0; ; offset += page) {
      const { data, error } = await store.list(folder, { limit: page, offset, sortBy: { column: "name", order: "asc" } });
      if (error) throw new Error(`Storage could not list uploads: ${error.message}`);
      all.push(...data);
      if (data.length < page) return all;
    }
  };
  let deleted = 0;
  for (const folder of await listAll("")) {
    const old = (await listAll(folder.name))
      .filter((file) => file.created_at && now - Date.parse(file.created_at) > maxAgeMs)
      .map((file) => `${folder.name}/${file.name}`);
    for (let i = 0; i < old.length; i += page) {
      const { error } = await store.remove(old.slice(i, i + page));
      if (error) throw new Error(`Storage could not delete uploads: ${error.message}`);
      deleted += Math.min(page, old.length - i);
    }
  }
  return deleted;
}
