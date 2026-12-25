
import { NextResponse } from "next/server";
import { ZodError } from "zod";

import { getMenu } from "@/lib/domain/menu.service";
import { getMenuSchema } from "@/lib/validation/schemas";

interface RouteContext {
  params: Promise<{ restaurantId: string }>;
}

export async function GET(
  request: Request,
  context: RouteContext
) {
  try {
    const { restaurantId } = await context.params;
    const { searchParams } = new URL(request.url);
    const maxPriceRaw = searchParams.get("maxPrice");

    const rawFilters = {
      restaurantId,
      diet: searchParams.get("diet") || undefined,
      allergens: searchParams.getAll("allergen"),
      maxPrice:
        maxPriceRaw !== null && maxPriceRaw.trim() !== ""
          ? Number(maxPriceRaw)
          : undefined,
      jainFriendlyOnly:
        searchParams.get("jainFriendlyOnly") === "true",
    };

    const filters = getMenuSchema.parse(rawFilters);
    const result = await getMenu(filters);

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

    const message =
      error instanceof Error ? error.message : "MENU_LOOKUP_FAILED";

    if (message === "RESTAURANT_NOT_FOUND") {
      return NextResponse.json(
        {
          success: false,
          error: "RESTAURANT_NOT_FOUND",
        },
        { status: 404 }
      );
    }

    return NextResponse.json(
      {
        success: false,
        error: "MENU_LOOKUP_FAILED",
      },
      { status: 500 }
    );
  }
}
