
import { NextResponse } from "next/server";
import { ZodError } from "zod";

import { requireUser } from "@/lib/domain/auth.service";
import { searchRestaurants } from "@/lib/domain/restaurant.service";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import {
  searchRestaurantsSchema,
  type Allergen,
  type Diet,
} from "@/lib/validation/schemas";

const DIET_STRICTNESS_RANK: Record<Diet, number> = {
  any: 0,
  nonveg: 0,
  eggetarian: 1,
  veg: 2,
  jain: 3,
};

function mergeEffectiveDiet(
  profileDiet: Diet,
  requestedDiet?: Diet
): Diet | undefined {
  if (profileDiet === "any" || profileDiet === "nonveg") {
    return requestedDiet;
  }
  if (!requestedDiet) return profileDiet;
  return DIET_STRICTNESS_RANK[requestedDiet] >= DIET_STRICTNESS_RANK[profileDiet]
    ? requestedDiet
    : profileDiet;
}

const ETA_CLIENT_ERRORS = new Set([
  "DELIVERY_ADDRESS_NOT_FOUND",
  "DELIVERY_CITY_MISMATCH",
]);

function parseOptionalNumberParam(
  searchParams: URLSearchParams,
  key: string
): number | undefined {
  const raw = searchParams.get(key);
  if (raw === null || raw.trim() === "") {
    return undefined;
  }
  return Number(raw);
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);

    const openNowParam = searchParams.get("openNow");
    const rawFilters = {
      city: searchParams.get("city") || undefined,
      cuisine: searchParams.get("cuisine") || undefined,
      maxPriceBand: parseOptionalNumberParam(searchParams, "maxPriceBand"),
      minRating: parseOptionalNumberParam(searchParams, "minRating"),
      openNow:
        openNowParam === "true"
          ? true
          : openNowParam === "false"
            ? false
            : undefined,
      diet: searchParams.get("diet") || undefined,
      maxEtaMinutes: parseOptionalNumberParam(searchParams, "maxEtaMinutes"),
      addressId: searchParams.get("addressId") || undefined,
      limit: parseOptionalNumberParam(searchParams, "limit"),
      offset: parseOptionalNumberParam(searchParams, "offset"),
    };

    const filters = searchRestaurantsSchema.parse(rawFilters);
    // Keep public catalog browsing unauthenticated; require auth ONLY when
    // filtering by delivery ETA against the user's saved address, and apply
    // the user's saved diet/allergen profile strictly (matching MCP).
    let result;
    if (filters.maxEtaMinutes !== undefined) {
      const user = await requireUser();
      let effectiveFilters = filters;
      let savedAllergens: Allergen[] | undefined;
      try {
        const { data: profile } = await getSupabaseAdmin()
          .from("profiles")
          .select("diet, allergens")
          .eq("id", user.id)
          .maybeSingle();
        if (profile) {
          effectiveFilters = {
            ...filters,
            diet: mergeEffectiveDiet(
              (profile.diet ?? "any") as Diet,
              filters.diet
            ),
          };
          if (Array.isArray(profile.allergens) && profile.allergens.length > 0) {
            savedAllergens = profile.allergens as Allergen[];
          }
        }
      } catch {
        // Keep requested filters if profile lookup is unavailable in mocked contexts.
      }
      result = await searchRestaurants(effectiveFilters, {
        userId: user.id,
        ...(savedAllergens ? { allergens: savedAllergens } : {}),
      });
    } else {
      result = await searchRestaurants(filters);
    }

    return NextResponse.json({
      success: true,
      ...result,
    });
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json(
        {
          success: false,
          error: "INVALID_REQUEST",
        },
        { status: 400 }
      );
    }

    const message = error instanceof Error ? error.message : "";
    if (message === "AUTHENTICATION_REQUIRED") {
      return NextResponse.json(
        { success: false, error: "AUTHENTICATION_REQUIRED" },
        { status: 401 }
      );
    }
    if (ETA_CLIENT_ERRORS.has(message)) {
      return NextResponse.json(
        { success: false, error: message },
        { status: 400 }
      );
    }

    return NextResponse.json(
      {
        success: false,
        error: "RESTAURANT_SEARCH_FAILED",
      },
      { status: 500 }
    );
  }
}
