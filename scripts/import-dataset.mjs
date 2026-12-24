
import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });
import { createClient } from "@supabase/supabase-js";
import fs from "node:fs";
import path from "node:path";

const supabaseUrl = process.env.SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !serviceKey) {
  throw new Error("Missing Supabase credentials in .env.local");
}

const supabase = createClient(supabaseUrl, serviceKey, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
  },
});

const DATA_DIR = path.resolve(
  "dataset/extracted/twiggy_genie_v1"
);

function readJson(filename) {
  const file = path.join(DATA_DIR, filename);

  if (!fs.existsSync(file)) {
    throw new Error(`File not found: ${file}`);
  }

  return JSON.parse(fs.readFileSync(file, "utf8"));
}

function normalizeRestaurant(r) {
  return {
    id: r.id,
    name: r.name,
    city: r.city,
    cuisine: r.cuisine,
    description: r.description ?? "",
    latitude: Number(r.lat ?? r.latitude),
    longitude: Number(r.lng ?? r.longitude),
    rating: Number(r.rating),
    open_hours: r.open_hours,
    is_open: r.is_open,
    price_band: Number(r.price_band),
  };
}

function normalizeDish(d) {
  const allergens = Array.isArray(d.allergens)
    ? d.allergens
    : typeof d.allergens === "string"
      ? d.allergens.split(";").map(x => x.trim()).filter(Boolean)
      : [];

  return {
    id: d.id,
    restaurant_id: d.restaurant_id,
    name: d.name,
    veg_type: d.veg_type,
    jain_friendly: d.jain_friendly,
    spice_level: Number(d.spice_level),
    allergens,
    price: Number(d.price),
    prep_minutes: Number(d.prep_minutes),
    rating: Number(d.rating),
  };
}

async function upsertBatches(table, rows) {
  const batchSize = 200;

  for (let i = 0; i < rows.length; i += batchSize) {
    const batch = rows.slice(i, i + batchSize);

    const { error } = await supabase
      .from(table)
      .upsert(batch, { onConflict: "id" });

    if (error) {
      throw new Error(
        `${table} batch ${i + 1}: ${error.message}`
      );
    }

    console.log(`${table}: ${Math.min(i + batch.length, rows.length)}/${rows.length}`);
  }
}

async function main() {
  console.log("Reading dataset...");

  const restaurants = readJson("restaurants.json").map(normalizeRestaurant);
  const dishes = readJson("dishes.json").map(normalizeDish);

  if (restaurants.length !== 120 || dishes.length !== 3000) {
    throw new Error(
      `Unexpected counts: ${restaurants.length} restaurants, ${dishes.length} dishes`
    );
  }

  const restaurantIds = new Set(restaurants.map(r => r.id));

  for (const dish of dishes) {
    if (!restaurantIds.has(dish.restaurant_id)) {
      throw new Error(`Unknown restaurant for dish ${dish.id}`);
    }
  }

  console.log("Dataset validation passed.");

  console.log("Importing restaurants...");
  await upsertBatches("restaurants", restaurants);

  console.log("Importing dishes...");
  await upsertBatches("dishes", dishes);

  console.log("Verifying counts...");

  const { count: restaurantCount, error: rError } =
    await supabase.from("restaurants")
      .select("*", { count: "exact", head: true });

  if (rError) throw rError;

  const { count: dishCount, error: dError } =
    await supabase.from("dishes")
      .select("*", { count: "exact", head: true });

  if (dError) throw dError;

  console.log({
    restaurants: restaurantCount,
    dishes: dishCount,
  });

  if (restaurantCount !== 120 || dishCount !== 3000) {
    throw new Error("Final count verification failed.");
  }

  console.log("Dataset import successful!");
}

main().catch(error => {
  console.error("IMPORT FAILED:", error.message);
  process.exitCode = 1;
});
