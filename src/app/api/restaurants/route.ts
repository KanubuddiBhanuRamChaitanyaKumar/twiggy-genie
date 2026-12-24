
import { NextResponse } from "next/server";
import { ZodError } from "zod";

import { searchRestaurants } from "@/lib/domain/restaurant.service";
import { searchRestaurantsSchema } from "@/lib/validation/schemas";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);

    const rawFilters = {
      city: searchParams.get("city") || undefined,
      cuisine: searchParams.get("cuisine") || undefined,
      maxPriceBand: searchParams.has("maxPriceBand")
        ? Number(searchParams.get("maxPriceBand"))
        : undefined,
      minRating: searchParams.has("minRating")
        ? Number(searchParams.get("minRating"))
        : undefined,
      openNow: searchParams.has("openNow")
        ? searchParams.get("openNow") === "true"
        : undefined,
      diet: searchParams.get("diet") || undefined,
      limit: searchParams.has("limit")
        ? Number(searchParams.get("limit"))
        : undefined,
      offset: searchParams.has("offset")
        ? Number(searchParams.get("offset"))
        : undefined,
    };

    const filters = searchRestaurantsSchema.parse(rawFilters);
    const result = await searchRestaurants(filters);

    return NextResponse.json({
      success: true,
      ...result,
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "RESTAURANT_SEARCH_FAILED";

    const status =
      error instanceof ZodError ? 400 : 500;

    return NextResponse.json(
      {
        success: false,
        error: message,
      },
      { status }
    );
  }
}
