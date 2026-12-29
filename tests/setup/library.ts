import { setLibrary } from "@/lib/data/library";
import { bundledLibrary } from "@/lib/server/library";

/** Every test starts with the same meals the database is seeded with. */
setLibrary(bundledLibrary());
