
import "server-only";

import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import {
  profileSchema,
  addressSchema,
  type UserProfileInput,
  type AddressInput,
} from "@/lib/validation/schemas";

export async function getProfile(userId: string) {
  if (!userId) throw new Error("AUTHENTICATION_REQUIRED");

  const supabase = getSupabaseAdmin();

  const { data, error } = await supabase
    .from("profiles")
    .select(
      "id, full_name, phone, diet, allergens, default_budget, preferred_city, created_at, updated_at"
    )
    .eq("id", userId)
    .maybeSingle();

  if (error) throw new Error("PROFILE_LOOKUP_FAILED");

  return data;
}

export async function updateProfile(
  userId: string,
  input: UserProfileInput
) {
  if (!userId) throw new Error("AUTHENTICATION_REQUIRED");

  const parsed = profileSchema.parse(input);
  const supabase = getSupabaseAdmin();

  const { data, error } = await supabase
    .from("profiles")
    .upsert(
      {
        id: userId,
        full_name: parsed.fullName,
        phone: parsed.phone,
        diet: parsed.diet,
        allergens: parsed.allergens,
        default_budget: parsed.defaultBudget,
        preferred_city: parsed.preferredCity,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "id" }
    )
    .select()
    .single();

  if (error) throw new Error("PROFILE_UPDATE_FAILED");

  return data;
}

export async function createAddress(
  userId: string,
  input: AddressInput
) {
  if (!userId) throw new Error("AUTHENTICATION_REQUIRED");

  const parsed = addressSchema.parse(input);
  const supabase = getSupabaseAdmin();

  // Insert first so a failed insert never strips is_default from the existing default address.
  const { data, error } = await supabase
    .from("addresses")
    .insert({
      user_id: userId,
      label: parsed.label,
      address_line: parsed.addressLine,
      city: parsed.city,
      state: parsed.state,
      postal_code: parsed.postalCode,
      latitude: parsed.latitude,
      longitude: parsed.longitude,
      is_default: parsed.isDefault ?? false,
    })
    .select()
    .single();

  if (error) throw new Error("ADDRESS_CREATE_FAILED");

  if (parsed.isDefault && data?.id) {
    const { error: resetError } = await supabase
      .from("addresses")
      .update({ is_default: false })
      .eq("user_id", userId)
      .neq("id", data.id);

    if (resetError) {
      throw new Error("ADDRESS_CREATE_FAILED");
    }
  }

  return data;
}

export async function listAddresses(userId: string) {
  if (!userId) throw new Error("AUTHENTICATION_REQUIRED");

  const supabase = getSupabaseAdmin();

  const { data, error } = await supabase
    .from("addresses")
    .select(
      "id, label, address_line, city, state, postal_code, latitude, longitude, is_default, created_at"
    )
    .eq("user_id", userId)
    .order("is_default", { ascending: false })
    .order("created_at", { ascending: false });

  if (error) throw new Error("ADDRESS_LOOKUP_FAILED");

  return data ?? [];
}

export async function deleteAddress(
  userId: string,
  addressId: string
) {
  if (!userId) throw new Error("AUTHENTICATION_REQUIRED");

  const parsedId = z.string().uuid().safeParse(addressId);
  if (!parsedId.success) throw new Error("INVALID_ADDRESS_ID");

  const supabase = getSupabaseAdmin();

  const { data, error } = await supabase
    .from("addresses")
    .delete()
    .eq("id", parsedId.data)
    .eq("user_id", userId)
    .select("id")
    .maybeSingle();

  if (error) throw new Error("ADDRESS_DELETE_FAILED");

  if (!data) throw new Error("ADDRESS_NOT_FOUND");

  return { success: true, addressId: parsedId.data };
}

export async function getDefaultAddress(userId: string) {
  if (!userId) throw new Error("AUTHENTICATION_REQUIRED");

  const supabase = getSupabaseAdmin();

  const { data, error } = await supabase
    .from("addresses")
    .select(
      "id, label, address_line, city, state, postal_code, latitude, longitude, is_default"
    )
    .eq("user_id", userId)
    .eq("is_default", true)
    .maybeSingle();

  if (error) throw new Error("ADDRESS_LOOKUP_FAILED");

  return data;
}
