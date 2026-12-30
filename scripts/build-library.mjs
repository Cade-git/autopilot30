// Turns the researcher's files in docs/food into what the app uses:
//   lib/server/librarySeed.json              the copy our server falls back on while the database can't answer
//   lib/data/sampleLibrary.json              a few meals and orders for the signed-out pages
//   supabase/migrations/110_meal_library.sql the tables and their rows
//   supabase/migrations/113_meal_servings.sql how many servings each recipe makes
//   supabase/migrations/114_vegetarian_meals.sql the meals in vegetarian-additions.json
//   supabase/migrations/117_dairy_free_meals.sql the meals in dairy-free-additions.json
// 110 and 113 are live and hold recipe-library.json only. New meals go in a file and a migration of their own.
// Run it with `node scripts/build-library.mjs` after changing docs/food. tests/meal-library.test.ts fails when they drift apart.
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const read = (file) => JSON.parse(fs.readFileSync(path.join(root, file), "utf8"));
const round = (n, places = 0) => Math.round((n + 1e-9) * 10 ** places) / 10 ** places;
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/** Lunches and dinners under this need a bigger plate to feel like a meal. */
export const LIGHT_KCAL = 300;
/** One slice, straight from the library's own USDA numbers. */
const BREAD = { name: "whole-wheat bread", unit: "slice", aisle: "pantry_frozen" };

/** Comfort food people ask for. A plan holds only so many a week. */
const TREATS = new Set([
  "Beef Bourguignon", "General Tso Chicken", "Classic Hamburgers", "Cheeseburger Sliders", "Philly Cheesesteak Sandwiches", "Classic Beef Lasagna",
  "Chicken Parmesan", "Baked Mac and Cheese with Broccoli", "Cheesy Beef Macaroni Casserole", "Beef Quesadillas", "Chicken Quesadillas",
  "Black Bean Quesadillas", "Black Bean Enchiladas", "Air Fryer Chicken Tenders", "Creamy Garlic Shrimp",
]);

const EMOJI = [
  [/smoothie/i, "🥤"], [/taco|quesadilla/i, "🌮"], [/burrito|enchilada|fajita/i, "🌯"], [/slider|burger/i, "🍔"], [/salad|lettuce/i, "🥗"],
  [/soup|stew|chili|tagine|bourguignon/i, "🍲"], [/curry|masala|butter chicken/i, "🍛"], [/spaghetti|lasagna|pasta|mac|noodle|stroganoff|scampi/i, "🍝"],
  [/pancake/i, "🥞"], [/waffle/i, "🧇"], [/egg.*bite/i, "🥚"], [/bagel|bite/i, "🥯"], [/sandwich|cheesesteak|sloppy|roll-up/i, "🥪"], [/oat|granola/i, "🥣"], [/yogurt|parfait/i, "🥣"],
  [/shrimp/i, "🍤"], [/salmon|tilapia|cod|fish|tuna/i, "🐟"], [/pie|quiche/i, "🥧"], [/egg|omelet|frittata/i, "🍳"], [/kabob|satay|shawarma/i, "🍢"],
  [/steak|roast|barbacoa|jerky|beef/i, "🥩"], [/chicken/i, "🍗"], [/bowl|rice/i, "🍚"], [/apple/i, "🍎"], [/hummus|dip/i, "🥕"], [/potato/i, "🥔"],
  [/masala|\bdal\b/i, "🍛"], [/shakshuka/i, "🍳"], [/\bpitas?\b/i, "🥙"], [/tofu|tempeh/i, "🥦"],
];
const emojiFor = (name, slot) => EMOJI.find(([pattern]) => pattern.test(name))?.[1] ?? { breakfast: "🍳", snack: "🥜" }[slot] ?? "🍽️";

/** Amounts in units a kitchen has: ounces for meat, spoons for a splash. */
function measure(qty, unit) {
  if (unit === "lb") return [qty * 16, "oz"];
  if (unit === "medium") return [qty, "count"];
  if (unit === "cup" && qty < 0.2) return measure(qty * 16, "tbsp");
  if (unit === "tbsp" && qty < 0.5) return [qty * 3, "tsp"];
  return [qty, unit];
}

export function mealFromRecipe(recipe, bread) {
  const main = recipe.slot === "lunch" || recipe.slot === "dinner";
  const light = main && recipe.per_serving.kcal < LIGHT_KCAL;
  const plate = light ? 1.5 : 1;
  const withBread = light && /soup|chili|stew|minestrone|pie/i.test(recipe.name);
  const ingredients = recipe.ingredients.map((i) => {
    const share = plate / recipe.servings;
    const [qty, unit] = measure(i.amount * share, i.unit);
    return { name: cap(i.name.replace(/^(frozen .*), cooked$/, "$1")), qty: round(qty, 3), unit, aisle: i.aisle, grams: round(i.grams * share, 1) };
  });
  const total = (key) => recipe.per_serving[key] * plate + (withBread ? bread[key] : 0);
  if (withBread) ingredients.push({ name: cap(BREAD.name), qty: 1, unit: BREAD.unit, aisle: BREAD.aisle, grams: round(bread.grams, 1) });
  const tags = [];
  if (recipe.main_protein === "vegetarian") tags.push("vegetarian");
  if (recipe.contains_pork) tags.push("contains_pork");
  if (recipe.quick) tags.push("quick");
  if (recipe.microwave) tags.push("microwave_only");
  if (TREATS.has(recipe.name) || recipe.treat) tags.push("treat");
  if (total("protein") >= 30) tags.push("high_protein");
  return {
    id: recipe.id,
    name: recipe.name,
    slot: recipe.slot,
    // A good dinner is a good lunch, and the other way around.
    ...(main ? { alsoFits: [recipe.slot === "lunch" ? "dinner" : "lunch"] } : {}),
    protein: recipe.main_protein === "turkey" ? "chicken" : recipe.main_protein,
    recipeServings: recipe.servings,
    prepMinutes: recipe.prep_minutes,
    calories: round(total("kcal")),
    proteinG: round(total("protein")),
    carbs: round(total("carbs")),
    fat: round(total("fat")),
    fiber: round(total("fiber")),
    tags,
    ingredients,
    steps: [...recipe.steps, ...(withBread ? ["Serve with a slice of whole-wheat bread."] : [])],
    emoji: emojiFor(recipe.name, recipe.slot),
  };
}

const slug = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/['’.]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export function orderFromRow(row) {
  const vegetarian = row.contains_meat === "no" && row.contains_seafood === "no";
  const plain = /^(as served|none|n\/a|-)?$/i.test(row.customizations.trim());
  return {
    id: `ff-${slug(row.chain)}-${slug(row.menu_item)}`.slice(0, 60).replace(/-$/, ""),
    chain: row.chain,
    order: row.menu_item,
    ...(plain ? {} : { tip: row.customizations.trim() }),
    calories: round(row.kcal),
    proteinG: round(row.protein),
    carbs: round(row.carbs),
    fat: round(row.fat),
    fiber: Number.isFinite(row.fiber) ? round(row.fiber) : 0, // a few chains only say "less than 1"
    vegetarian,
    containsPork: row.contains_pork === "yes",
    containsSeafood: row.contains_seafood === "yes",
    protein: row.main_protein === "turkey" ? "chicken" : row.main_protein,
    breakfastOnly: row.breakfast_hours_only === "yes",
    checked: row.checked,
    source: row.source_url,
  };
}

export function buildLibrary() {
  const recipes = read("docs/food/recipe-library.json").meals;
  const added = read("docs/food/vegetarian-additions.json").meals;
  const without = read("docs/food/dairy-free-additions.json").meals;
  const slices = recipes.flatMap((r) => r.ingredients).filter((i) => i.name === BREAD.name && i.unit === BREAD.unit);
  const one = slices.sort((a, b) => b.amount - a.amount)[0];
  const bread = Object.fromEntries(["kcal", "protein", "carbs", "fat", "fiber", "grams"].map((k) => [k, one[k] / one.amount]));
  const first = recipes.map((r) => mealFromRecipe(r, bread));
  const vegetarian = added.map((r) => mealFromRecipe(r, bread));
  const dairyFree = without.map((r) => mealFromRecipe(r, bread));
  const meals = [...first, ...vegetarian, ...dairyFree];
  const fastFood = read("docs/food/fast-food.json").orders.map(orderFromRow);
  for (const list of [meals, fastFood]) if (new Set(list.map((x) => x.id)).size !== list.length) throw new Error("Two rows share an id");
  return { meals, first, vegetarian, dairyFree, fastFood };
}

const text = (v) => (v == null ? "null" : `'${String(v).replaceAll("'", "''")}'`);
const json = (v) => `${text(JSON.stringify(v))}::jsonb`;
const list = (v) => `array[${v.map(text).join(", ")}]::text[]`;

const mealValues = (m) => [
  text(m.id), text(m.name), text(m.slot), list(m.alsoFits ?? []), text(m.protein), m.prepMinutes, m.calories, m.proteinG, m.carbs, m.fat, m.fiber,
  list(m.tags), json(m.ingredients), json(m.steps), text(m.emoji),
];

export function buildSql({ meals, fastFood }) {
  const mealRows = meals.map((m, i) => `  (${[...mealValues(m), i + 1].join(", ")})`);
  const orderRows = fastFood.map((o, i) => `  (${[
    text(o.id), text(o.chain), text(o.order), text(o.tip), o.calories, o.proteinG, o.carbs, o.fat, o.fiber, o.vegetarian, o.containsPork, o.containsSeafood,
    text(o.protein), o.breakfastOnly, text(o.source), text(o.checked), i + 1,
  ].join(", ")})`);
  return `-- The meal library and the fast food orders. Made by scripts/build-library.mjs from docs/food: change those files, not this one.
-- Adds two tables and changes nothing that exists. Safe to run twice. Production code that doesn't know them is unaffected.
--
-- To add a meal later, insert a row: no code change or release is needed. To take one away, set active = false. Never
-- delete a row: plans people have already followed still name it.

create table if not exists public.meals (
  id text primary key check (id ~ '^[a-z0-9-]{2,60}$'),
  name text not null check (length(name) between 1 and 80),
  slot text not null check (slot in ('breakfast', 'lunch', 'dinner', 'snack')),
  also_fits text[] not null default '{}' check (also_fits <@ array['breakfast', 'lunch', 'dinner', 'snack']),
  protein text not null check (protein in ('beef', 'chicken', 'seafood', 'pork', 'vegetarian')),
  prep_minutes integer not null check (prep_minutes between 0 and 600),
  -- One plate, as the app plans it.
  calories integer not null check (calories between 1 and 2000),
  protein_g integer not null check (protein_g between 0 and 300),
  carbs_g integer not null check (carbs_g between 0 and 500),
  fat_g integer not null check (fat_g between 0 and 300),
  fiber_g integer not null check (fiber_g between 0 and 100),
  tags text[] not null default '{}' check (tags <@ array['vegetarian', 'contains_pork', 'quick', 'microwave_only', 'no_cook', 'high_protein', 'treat']),
  ingredients jsonb not null check (jsonb_typeof(ingredients) = 'array'), -- for one plate: [{"name", "qty", "unit", "aisle", "grams"}]
  steps jsonb not null check (jsonb_typeof(steps) = 'array'),
  emoji text,
  photo text check (photo ~ '^/[a-z0-9/_.-]+$'), -- a file of ours. Empty shows the emoji.
  sort integer not null default 1000,
  active boolean not null default true,
  updated_at timestamptz not null default now()
);

create table if not exists public.fast_food_orders (
  id text primary key check (id ~ '^[a-z0-9-]{2,60}$'),
  chain text not null check (length(chain) between 1 and 60),
  item text not null check (length(item) between 1 and 160),
  customizations text,
  calories integer not null check (calories between 1 and 2000),
  protein_g integer not null check (protein_g between 0 and 300),
  carbs_g integer not null default 0,
  fat_g integer not null default 0,
  fiber_g integer not null default 0,
  vegetarian boolean not null,
  contains_pork boolean not null,
  contains_seafood boolean not null default false,
  protein text not null check (protein in ('beef', 'chicken', 'seafood', 'pork', 'vegetarian')),
  breakfast_only boolean not null default false,
  source_url text,
  checked_on date,
  sort integer not null default 1000,
  active boolean not null default true,
  updated_at timestamptz not null default now()
);

-- Everybody may read them. Nobody but our server and the dashboard may change them.
alter table public.meals enable row level security;
alter table public.fast_food_orders enable row level security;
drop policy if exists "meals are public" on public.meals;
create policy "meals are public" on public.meals for select to anon, authenticated using (true);
drop policy if exists "fast food is public" on public.fast_food_orders;
create policy "fast food is public" on public.fast_food_orders for select to anon, authenticated using (true);
revoke all on public.meals, public.fast_food_orders from public, anon, authenticated;
grant select on public.meals, public.fast_food_orders to anon, authenticated;
grant all on public.meals, public.fast_food_orders to service_role;

insert into public.meals
  (id, name, slot, also_fits, protein, prep_minutes, calories, protein_g, carbs_g, fat_g, fiber_g, tags, ingredients, steps, emoji, sort)
values
${mealRows.join(",\n")}
on conflict (id) do nothing;

insert into public.fast_food_orders
  (id, chain, item, customizations, calories, protein_g, carbs_g, fat_g, fiber_g, vegetarian, contains_pork, contains_seafood, protein, breakfast_only, source_url, checked_on, sort)
values
${orderRows.join(",\n")}
on conflict (id) do nothing;
`;
}

/** Enough for the landing page's own previews, which must not download the whole library. */
export function buildSample({ meals, fastFood }) {
  const few = (slot, protein, n) => meals.filter((m) => m.slot === slot && (!protein || m.protein === protein)).slice(0, n);
  const chains = new Set();
  return {
    meals: [
      ...few("breakfast", "vegetarian", 30).filter((m) => m.calories > 300).slice(0, 7), ...few("lunch", "beef", 3), ...few("lunch", "chicken", 3), ...few("lunch", "vegetarian", 4),
      ...few("dinner", "beef", 4), ...few("dinner", "chicken", 4), ...few("dinner", "seafood", 3), ...few("dinner", "vegetarian", 5), ...few("snack", "vegetarian", 9),
    ],
    fastFood: fastFood.filter((o) => o.calories <= 600 && !chains.has(o.chain) && chains.add(o.chain)).slice(0, 9),
  };
}

/** Added after 110 was already live, so it only adds. Safe to run twice. */
export function buildServingsSql(library) {
  return `-- How many servings each library recipe makes, so the app can say how to split a full batch.
-- Made by scripts/build-library.mjs from docs/food/recipe-library.json. Only adds, and is safe to run again.

alter table public.meals add column if not exists recipe_servings integer not null default 1 check (recipe_servings between 1 and 24);

${library.meals.map((m) => `update public.meals set recipe_servings = ${m.recipeServings} where id = '${m.id}';`).join("\n")}
`;
}

/** Meals added after 110 and 113 were live, servings included. A row that is already there keeps its dashboard edits. */
const addedSql = (title, file, meals, before) => `-- ${title} Made by scripts/build-library.mjs from docs/food/${file}.
-- Needs 110_meal_library.sql and 113_meal_servings.sql. Only adds rows, and is safe to run again.

insert into public.meals
  (id, name, slot, also_fits, protein, prep_minutes, calories, protein_g, carbs_g, fat_g, fiber_g, tags, ingredients, steps, emoji, sort, recipe_servings)
values
${meals.map((m, i) => `  (${[...mealValues(m), before + i + 1, m.recipeServings].join(", ")})`).join(",\n")}
on conflict (id) do nothing;
`;

export const buildVegetarianSql = ({ first, vegetarian }) => addedSql("More vegetarian lunches and dinners, with more protein.", "vegetarian-additions.json", vegetarian, first.length);
export const buildDairyFreeSql = ({ first, vegetarian, dairyFree }) => addedSql("Dairy-free vegetarian meals with more protein.", "dairy-free-additions.json", dairyFree, first.length + vegetarian.length);

if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) {
  const library = buildLibrary();
  const write = (file, body) => fs.writeFileSync(path.join(root, file), body);
  write("lib/server/librarySeed.json", `${JSON.stringify({ meals: library.meals, fastFood: library.fastFood })}\n`);
  write("lib/data/sampleLibrary.json", `${JSON.stringify(buildSample(library))}\n`);
  // 110 and 113 are applied and never change. A later edit to one of their meals is a migration of its own, like 116.
  write("supabase/migrations/114_vegetarian_meals.sql", buildVegetarianSql(library));
  write("supabase/migrations/117_dairy_free_meals.sql", buildDairyFreeSql(library));
  console.log(`${library.meals.length} meals, ${library.fastFood.length} fast food orders`);
}
