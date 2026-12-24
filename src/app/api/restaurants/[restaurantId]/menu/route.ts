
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

    const rawFilters = {
      restaurantId,
      diet: searchParams.get("diet") || undefined,
      allergens: searchParams.getAll("allergen"),
      maxPrice: searchParams.has("maxPrice")
        ? Number(searchParams.get("maxPrice"))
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
    const message =
      error instanceof Error ? error.message : "MENU_LOOKUP_FAILED";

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
