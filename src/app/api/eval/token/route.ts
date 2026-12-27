import { randomBytes, randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import {
  consumeEvalTokenRateLimit,
  EvalTokenRateLimitUnavailableError,
  extractClientKey,
} from "@/lib/domain/eval-token-rate-limit";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { allergenSchema, citySchema } from "@/lib/validation/schemas";

const MAX_EVAL_BUDGET_INR = 100_000;

const evalDietSchema = z.enum(["veg", "jain", "eggetarian", "nonveg"]);

const evalProfileSchema = z.strictObject({
  diet: evalDietSchema,
  allergens: z.array(allergenSchema).max(7).default([]),
  city: z.string().trim().min(1).max(60).pipe(citySchema),
  budget: z.number().finite().positive().max(MAX_EVAL_BUDGET_INR).nullable().optional(),
});

const evalTokenRequestSchema = z.union([
  z.strictObject({ profile: evalProfileSchema }),
  evalProfileSchema,
]);

const EVAL_CITY_ADDRESSES: Record<
  z.infer<typeof citySchema>,
  { state: string; postal_code: string; latitude: number; longitude: number }
> = {
  Bengaluru: { state: "Karnataka", postal_code: "560001", latitude: 12.9716, longitude: 77.5946 },
  Mumbai: { state: "Maharashtra", postal_code: "400001", latitude: 19.076, longitude: 72.8777 },
  Delhi: { state: "Delhi", postal_code: "110001", latitude: 28.6139, longitude: 77.209 },
  Hyderabad: { state: "Telangana", postal_code: "500001", latitude: 17.385, longitude: 78.4867 },
  Chennai: { state: "Tamil Nadu", postal_code: "600001", latitude: 13.0827, longitude: 80.2707 },
  Pune: { state: "Maharashtra", postal_code: "411001", latitude: 18.5204, longitude: 73.8567 },
};

function errorResponse(code: string, status: number, extraHeaders?: HeadersInit) {
  return NextResponse.json(
    { success: false, error: code },
    {
      status,
      headers: {
        "Cache-Control": "no-store",
        ...(extraHeaders ?? {}),
      },
    }
  );
}

/**
 * Mints a fresh, isolated evaluation user with the requested profile and returns
 * a standard short-lived Supabase Auth access JWT compatible with `/mcp`
 * Bearer authentication (`getSupabaseAdmin().auth.getUser(token)`).
 */
export async function POST(request: Request) {
  let rateLimit;
  try {
    rateLimit = await consumeEvalTokenRateLimit(extractClientKey(request));
  } catch (err) {
    if (err instanceof EvalTokenRateLimitUnavailableError) {
      return errorResponse("EVAL_TOKEN_RATE_LIMIT_UNAVAILABLE", 503);
    }
    return errorResponse("EVAL_TOKEN_RATE_LIMIT_UNAVAILABLE", 503);
  }
  if (!rateLimit.allowed) {
    return errorResponse("EVAL_TOKEN_RATE_LIMITED", 429, {
      "Retry-After": String(rateLimit.retryAfterSeconds),
    });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse("INVALID_REQUEST", 400);
  }

  const parsed = evalTokenRequestSchema.safeParse(body);
  if (!parsed.success) {
    return errorResponse("INVALID_REQUEST", 400);
  }

  const supabaseUrl =
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ||
    process.env.SUPABASE_URL?.trim();
  const publishableKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();

  if (!supabaseUrl || !publishableKey) {
    return errorResponse("EVAL_TOKEN_NOT_CONFIGURED", 503);
  }

  const profile =
    "profile" in parsed.data ? parsed.data.profile : parsed.data;
  const uniqueAllergens = Array.from(new Set(profile.allergens));
  const evalEmail = `eval-${randomUUID()}@eval.twiggy-genie.local`;
  const evalPassword = randomBytes(24).toString("base64url");

  const admin = getSupabaseAdmin();
  let createdUserId: string | null = null;

  const cleanupCreatedUser = async () => {
    if (!createdUserId) return;
    await admin.auth.admin.deleteUser(createdUserId).catch(() => {});
    createdUserId = null;
  };

  try {
    // 1. Create a fresh, unique evaluation identity in Supabase Auth.
    const { data: userData, error: createError } =
      await admin.auth.admin.createUser({
        email: evalEmail,
        password: evalPassword,
        email_confirm: true,
        user_metadata: {
          is_eval_user: true,
        },
      });

    if (createError || !userData?.user?.id) {
      return errorResponse("EVAL_USER_CREATION_FAILED", 500);
    }

    createdUserId = userData.user.id;

    // 2. Persist the freshly minted user's profile idempotently.
    //    Strict insert runs first; if an `on_auth_user_created` trigger already
    //    created the blank row for this brand-new UUID (23505), update strictly
    //    that newly created row without ever touching any pre-existing user.
    const profilePayload = {
      diet: profile.diet,
      allergens: uniqueAllergens,
      default_budget: profile.budget ?? null,
      preferred_city: profile.city,
      updated_at: new Date().toISOString(),
    };

    const { error: insertError } = await admin.from("profiles").insert({
      id: createdUserId,
      ...profilePayload,
    });

    if (insertError) {
      if (insertError.code === "23505") {
        const { error: updateError } = await admin
          .from("profiles")
          .update(profilePayload)
          .eq("id", createdUserId);
        if (updateError) {
          await cleanupCreatedUser();
          return errorResponse("EVAL_PROFILE_CREATION_FAILED", 500);
        }
      } else {
        await cleanupCreatedUser();
        return errorResponse("EVAL_PROFILE_CREATION_FAILED", 500);
      }
    }

    // 2b. Seed one clearly labeled synthetic default delivery address so
    //     external MCP clients can call preview_order immediately without a
    //     browser step (never represents a real deliverable address).
    const cityMeta = EVAL_CITY_ADDRESSES[profile.city];
    const { error: addressError } = await admin.from("addresses").insert({
      user_id: createdUserId,
      label: "Eval Test Address",
      address_line: `Synthetic Eval Test Location (Not for real delivery), ${profile.city}`,
      city: profile.city,
      state: cityMeta.state,
      postal_code: cityMeta.postal_code,
      latitude: cityMeta.latitude,
      longitude: cityMeta.longitude,
      is_default: true,
    });

    if (addressError) {
      await cleanupCreatedUser();
      return errorResponse("EVAL_ADDRESS_CREATION_FAILED", 500);
    }

    // 3. Exchange credentials via a stateless anon/publishable client so Supabase
    //    issues a genuine short-lived user JWT (~1 hour expiry) with zero cookie side effects.
    const authClient = createClient(supabaseUrl, publishableKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
        detectSessionInUrl: false,
      },
    });

    const { data: sessionData, error: signInError } =
      await authClient.auth.signInWithPassword({
        email: evalEmail,
        password: evalPassword,
      });

    const accessToken = sessionData?.session?.access_token;
    if (signInError || !accessToken || typeof accessToken !== "string") {
      await cleanupCreatedUser();
      return errorResponse("EVAL_TOKEN_GENERATION_FAILED", 500);
    }

    return NextResponse.json(
      { token: accessToken },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch {
    await cleanupCreatedUser();
    return errorResponse("EVAL_TOKEN_GENERATION_FAILED", 500);
  }
}
