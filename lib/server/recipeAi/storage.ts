import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { supabaseKey, supabaseUrl } from "../env";

export const IMPORT_BUCKET = "recipe-imports";
export const VIDEO_TYPES: Record<string, string> = { "video/mp4": "mp4", "video/quicktime": "mov", "video/webm": "webm" };

/** With the secret key and a longer time limit than other database calls: a video can be 100 MB. */
function bucket() {
  const url = supabaseUrl();
  const key = supabaseKey();
  if (!url || !key) throw new Error("Supabase is not set up");
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: (input, init) => fetch(input, { ...init, cache: "no-store", signal: AbortSignal.timeout(60_000) }) },
  }).storage.from(IMPORT_BUCKET);
}

/** A one-time address for one new file in this person's own folder. The browser never chooses the name. */
export async function newUpload(userId: string, mimeType: string): Promise<{ path: string; uploadUrl: string }> {
  const path = `${userId}/${randomUUID()}.${VIDEO_TYPES[mimeType]}`;
  const { data, error } = await bucket().createSignedUploadUrl(path);
  if (error) throw new Error(`Storage refused an upload address: ${error.message}`);
  return { path, uploadUrl: data.signedUrl };
}

const FILE = /^([0-9a-f-]{36})\/[0-9a-f-]{36}\.(mp4|mov|webm)$/;
/** Only a file name we made, in this person's folder. */
export const ownsUpload = (userId: string, path: string) => FILE.exec(path)?.[1] === userId;
export const typeOfUpload = (path: string) => Object.keys(VIDEO_TYPES).find((type) => path.endsWith(`.${VIDEO_TYPES[type]}`)) ?? "video/mp4";

/** Null when there is no such file. */
export async function uploadSize(path: string): Promise<number | null> {
  const { data, error } = await bucket().info(path);
  return error || typeof data.size !== "number" ? null : data.size;
}

export async function readUpload(path: string): Promise<Blob> {
  const { data, error } = await bucket().download(path);
  if (error) throw new Error(`Storage could not read an upload: ${error.message}`);
  return data;
}

/** Tries twice. The daily clean-up removes anything that is still there. */
export async function deleteUpload(path: string): Promise<void> {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const { error } = await bucket().remove([path]);
      if (!error) return;
    } catch {
      // Tried again below.
    }
  }
  console.error("A recipe upload could not be deleted and is left for the daily clean-up");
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
