
import { NextResponse } from "next/server";
import { ZodError } from "zod";

import { requireUser } from "@/lib/domain/auth.service";
import { searchRestaurants } from "@/lib/domain/restaurant.service";
import { searchRestaurantsSchema } from "@/lib/validation/schemas";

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
    // filtering by delivery ETA against the user's saved address.
    const userId =
      filters.maxEtaMinutes !== undefined ? (await requireUser()).id : undefined;
    const result = userId
      ? await searchRestaurants(filters, { userId })
      : await searchRestaurants(filters);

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
