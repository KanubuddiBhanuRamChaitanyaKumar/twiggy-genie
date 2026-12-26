import "server-only";
import { createClient } from "@/lib/supabase/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

export async function signUp(
  email: string,
  password: string,
  fullName: string,
  emailRedirectTo: string
) {
  const supabase = await createClient();

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { full_name: fullName },
      emailRedirectTo,
    },
  });

  if (error) throw new Error(`SIGNUP_FAILED: ${error.message}`);

  return {
    user: data.user,
    session: data.session,
    emailConfirmationRequired: !data.session,
  };
}

export async function signIn(email: string, password: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error) throw new Error(`LOGIN_FAILED: ${error.message}`);

  return { user: data.user, session: data.session };
}

export async function signOut() {
  const supabase = await createClient();
  const { error } = await supabase.auth.signOut();

  if (error) throw new Error(`LOGOUT_FAILED: ${error.message}`);

  return { success: true };
}

export async function getCurrentUser() {
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) return null;
  return user;
}

export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) throw new Error("AUTHENTICATION_REQUIRED");
  return user;
}

/**
 * Authenticates a request using EITHER an explicit Supabase Bearer access JWT
 * (verified independently via Supabase Auth, failing closed if invalid) OR the
 * existing cookie-based web session when no Authorization header is sent.
 */
export async function requireUserFromRequest(request: Request) {
  const authHeader = request.headers.get("authorization");
  if (authHeader !== null) {
    const trimmed = authHeader.trim();
    if (!trimmed.toLowerCase().startsWith("bearer ")) {
      throw new Error("AUTHENTICATION_REQUIRED");
    }
    const token = trimmed.slice(7).trim();
    if (!token) {
      throw new Error("AUTHENTICATION_REQUIRED");
    }
    const {
      data: { user },
      error,
    } = await getSupabaseAdmin().auth.getUser(token);
    if (error || !user) {
      throw new Error("AUTHENTICATION_REQUIRED");
    }
    return user;
  }

  return requireUser();
}
