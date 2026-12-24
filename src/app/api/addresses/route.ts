
import { NextResponse } from "next/server";
import { ZodError } from "zod";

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
      { success: false, error: message },
      { status }
    );
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const body = await request.json();

    const address = await createAddress(user.id, body);

    return NextResponse.json(
      {
        success: true,
        address,
      },
      { status: 201 }
    );
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "ADDRESS_CREATE_FAILED";

    const status =
      message === "AUTHENTICATION_REQUIRED"
        ? 401
        : error instanceof ZodError
          ? 400
          : 500;

    return NextResponse.json(
      { success: false, error: message },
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
          : 500;

    return NextResponse.json(
      {
        success: false,
        error: message,
      },
      { status }
    );
  }
}
