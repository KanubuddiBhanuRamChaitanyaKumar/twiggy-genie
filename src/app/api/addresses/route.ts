
import { NextResponse } from "next/server";
import { z, ZodError } from "zod";

import {
  createAddress,
  listAddresses,
  deleteAddress,
  getDefaultAddress,
} from "@/lib/domain/profile.service";

import { requireUser } from "@/lib/domain/auth.service";

export async function GET(request: Request) {
  try {
    const user = await requireUser();
    const { searchParams } = new URL(request.url);

    if (searchParams.get("default") === "true") {
      const address = await getDefaultAddress(user.id);

      return NextResponse.json({
        success: true,
        address,
      });
    }

    const addresses = await listAddresses(user.id);

    return NextResponse.json({
      success: true,
      addresses,
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "ADDRESS_LOOKUP_FAILED";

    const status =
      message === "AUTHENTICATION_REQUIRED" ? 401 : 500;

    return NextResponse.json(
      {
        success: false,
        error: status === 401 ? "AUTHENTICATION_REQUIRED" : "ADDRESS_LOOKUP_FAILED",
      },
      { status }
    );
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const body = await request.json().catch(() => null);

    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { success: false, error: "INVALID_REQUEST" },
        { status: 400 }
      );
    }

    const address = await createAddress(user.id, body as Parameters<typeof createAddress>[1]);

    return NextResponse.json(
      {
        success: true,
        address,
      },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json(
        { success: false, error: "INVALID_REQUEST" },
        { status: 400 }
      );
    }

    const message =
      error instanceof Error
        ? error.message
        : "ADDRESS_CREATE_FAILED";

    const status =
      message === "AUTHENTICATION_REQUIRED" ? 401 : 500;

    return NextResponse.json(
      {
        success: false,
        error: status === 401 ? "AUTHENTICATION_REQUIRED" : "ADDRESS_CREATE_FAILED",
      },
      { status }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const user = await requireUser();
    const { searchParams } = new URL(request.url);
    const addressId = searchParams.get("id");

    if (!addressId) {
      return NextResponse.json(
        {
          success: false,
          error: "ADDRESS_ID_REQUIRED",
        },
        { status: 400 }
      );
    }

    if (!z.string().uuid().safeParse(addressId).success) {
      return NextResponse.json(
        {
          success: false,
          error: "INVALID_ADDRESS_ID",
        },
        { status: 400 }
      );
    }

    const result = await deleteAddress(user.id, addressId);

    return NextResponse.json({
      success: true,
      addressId: result.addressId,
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "ADDRESS_DELETE_FAILED";

    const status =
      message === "AUTHENTICATION_REQUIRED"
        ? 401
        : message === "ADDRESS_NOT_FOUND"
          ? 404
          : message === "INVALID_ADDRESS_ID"
            ? 400
            : 500;

    const safeError =
      status === 401 || status === 404 || status === 400
        ? message
        : "ADDRESS_DELETE_FAILED";

    return NextResponse.json(
      {
        success: false,
        error: safeError,
      },
      { status }
    );
  }
}
