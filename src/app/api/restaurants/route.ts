
import { NextResponse } from "next/server";
import { ZodError } from "zod";

import { searchRestaurants } from "@/lib/domain/restaurant.service";
import { searchRestaurantsSchema } from "@/lib/validation/schemas";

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
      limit: parseOptionalNumberParam(searchParams, "limit"),
      offset: parseOptionalNumberParam(searchParams, "offset"),
    };

    const filters = searchRestaurantsSchema.parse(rawFilters);
    const result = await searchRestaurants(filters);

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

    return NextResponse.json(
      {
        success: false,
        error: "RESTAURANT_SEARCH_FAILED",
      },
      { status: 500 }
    );
  }
}
