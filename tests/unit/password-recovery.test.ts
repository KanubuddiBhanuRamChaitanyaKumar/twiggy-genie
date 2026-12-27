import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const authMocks = vi.hoisted(() => ({
  resetPasswordForEmail: vi.fn(),
  exchangeCodeForSession: vi.fn(),
  getSession: vi.fn(),
  getUser: vi.fn(),
  updateUser: vi.fn(),
  signOut: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: {
      resetPasswordForEmail: authMocks.resetPasswordForEmail,
      exchangeCodeForSession: authMocks.exchangeCodeForSession,
      getSession: authMocks.getSession,
      getUser: authMocks.getUser,
      updateUser: authMocks.updateUser,
      signOut: authMocks.signOut,
    },
  }),
}));

import { POST as forgotPOST } from "@/app/api/auth/forgot-password/route";
import { GET as callbackGET } from "@/app/auth/callback/route";
import { GET as resetGET, POST as resetPOST } from "@/app/api/auth/reset-password/route";
import { hasFreshRecoveryAmr } from "@/lib/auth/recovery";

function makeJwt(payload: Record<string, unknown>): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${header}.${body}.synthetic-signature`;
}

function nowSeconds(): number {
  return Math.floor(Date.now() / 1000);
}

describe("Forgot password & AMR-bound password reset security flow", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    delete process.env.NEXT_PUBLIC_SITE_URL;
  });

  it("forgot-password sends reset email with trusted redirect and returns generic 200 to prevent enumeration", async () => {
    authMocks.resetPasswordForEmail.mockResolvedValueOnce({ error: null });
    const req = new NextRequest("https://twiggy-genie-six-gamma.vercel.app/api/auth/forgot-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "  USER@Example.com ",
        redirectTo: "https://evil.example/steal",
      }),
    });

    const res = await forgotPOST(req);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { success: boolean; message: string };
    expect(body.success).toBe(true);
    expect(body.message).toMatch(/If an account exists/i);
    expect(authMocks.resetPasswordForEmail).toHaveBeenCalledWith(
      "user@example.com",
      { redirectTo: "https://twiggy-genie-six-gamma.vercel.app/auth/callback?next=/reset-password" }
    );

    authMocks.resetPasswordForEmail.mockResolvedValueOnce({
      error: { message: "User not found", status: 400 },
    });
    const res2 = await forgotPOST(
      new NextRequest("https://twiggy-genie-six-gamma.vercel.app/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "missing@example.com" }),
      })
    );
    expect(res2.status).toBe(200);
    expect((await res2.json()).message).toBe(body.message);
  });

  it("forgot-password maps rate limit and SMTP failures gracefully without leaking secrets", async () => {
    authMocks.resetPasswordForEmail.mockResolvedValueOnce({
      error: { message: "Email rate limit exceeded", code: "over_email_send_rate_limit", status: 429 },
    });
    const rlRes = await forgotPOST(
      new NextRequest("https://twiggy-genie-six-gamma.vercel.app/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "user@example.com" }),
      })
    );
    expect(rlRes.status).toBe(429);
    expect((await rlRes.json()).error).toBe("PASSWORD_RESET_RATE_LIMITED");

    authMocks.resetPasswordForEmail.mockResolvedValueOnce({
      error: { message: "Error sending recovery email (SMTP failed)", status: 500 },
    });
    const smtpRes = await forgotPOST(
      new NextRequest("https://twiggy-genie-six-gamma.vercel.app/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "user@example.com" }),
      })
    );
    expect(smtpRes.status).toBe(503);
    expect((await smtpRes.json()).error).toBe("PASSWORD_RESET_EMAIL_UNAVAILABLE");
  });

  it("callback rejects ordinary auth callback with ?next=/reset-password and accepts genuine recovery AMR", async () => {
    const now = nowSeconds();

    // Ordinary signup/password callback masquerading with ?next=/reset-password -> REJECTED & signed out
    const ordinaryJwt = makeJwt({
      sub: "u-1",
      exp: now + 3600,
      amr: [{ method: "signup", timestamp: now }],
    });
    authMocks.exchangeCodeForSession.mockResolvedValueOnce({
      data: { session: { access_token: ordinaryJwt } },
      error: null,
    });
    authMocks.getUser.mockResolvedValueOnce({ data: { user: { id: "u-1" } }, error: null });
    authMocks.signOut.mockResolvedValueOnce({ error: null });

    const spoofedRes = await callbackGET(
      new NextRequest("https://twiggy-genie-six-gamma.vercel.app/auth/callback?code=ordinary&next=/reset-password")
    );
    expect(spoofedRes.status).toBe(307);
    expect(spoofedRes.headers.get("location")).toBe(
      "https://twiggy-genie-six-gamma.vercel.app/reset-password?error=invalid_or_expired"
    );
    expect(authMocks.signOut).toHaveBeenCalledTimes(1);

    // Genuine recovery callback with fresh AMR method="recovery" -> ALLOWED
    const recoveryJwt = makeJwt({
      sub: "u-1",
      exp: now + 3600,
      amr: [{ method: "recovery", timestamp: now }],
    });
    authMocks.exchangeCodeForSession.mockResolvedValueOnce({
      data: { session: { access_token: recoveryJwt } },
      error: null,
    });
    authMocks.getUser.mockResolvedValueOnce({ data: { user: { id: "u-1" } }, error: null });

    const validRes = await callbackGET(
      new NextRequest("https://twiggy-genie-six-gamma.vercel.app/auth/callback?code=rec123&next=/reset-password")
    );
    expect(validRes.status).toBe(307);
    expect(validRes.headers.get("location")).toBe(
      "https://twiggy-genie-six-gamma.vercel.app/reset-password"
    );

    // Open redirect attempt falls back to "/"
    authMocks.exchangeCodeForSession.mockResolvedValueOnce({
      data: { session: { access_token: ordinaryJwt } },
      error: null,
    });
    authMocks.getUser.mockResolvedValueOnce({ data: { user: { id: "u-1" } }, error: null });
    const redirRes = await callbackGET(
      new NextRequest("https://twiggy-genie-six-gamma.vercel.app/auth/callback?code=ok&next=//evil.example")
    );
    expect(redirRes.headers.get("location")).toBe("https://twiggy-genie-six-gamma.vercel.app/");
  });

  it("reset-password rejects ordinary session, stale recovery AMR, sub mismatch, and mismatched passwords", async () => {
    const now = nowSeconds();

    // Ordinary password session (even if a forged cookie existed) -> 401
    const passwordJwt = makeJwt({
      sub: "u-1",
      exp: now + 3600,
      amr: [{ method: "password", timestamp: now }],
    });
    authMocks.getSession.mockResolvedValue({
      data: { session: { access_token: passwordJwt } },
      error: null,
    });
    authMocks.getUser.mockResolvedValue({ data: { user: { id: "u-1" } }, error: null });

    expect((await resetGET()).status).toBe(401);
    const ordPost = await resetPOST(
      new Request("https://twiggy-genie-six-gamma.vercel.app/api/auth/reset-password", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: "tg_recovery_pending=1",
        },
        body: JSON.stringify({ password: "new-password-123", confirmPassword: "new-password-123" }),
      })
    );
    expect(ordPost.status).toBe(401);
    expect(authMocks.updateUser).not.toHaveBeenCalled();

    // Expired recovery AMR (> 10 minutes old) -> 401
    const staleJwt = makeJwt({
      sub: "u-1",
      exp: now + 3600,
      amr: [{ method: "recovery", timestamp: now - 900 }],
    });
    expect(hasFreshRecoveryAmr(staleJwt, "u-1", { nowSeconds: now })).toBe(false);

    // Subject mismatch -> rejected
    const wrongSubJwt = makeJwt({
      sub: "u-other",
      exp: now + 3600,
      amr: [{ method: "recovery", timestamp: now }],
    });
    expect(hasFreshRecoveryAmr(wrongSubJwt, "u-1", { nowSeconds: now })).toBe(false);

    // Mismatched passwords -> 400
    const mismatch = await resetPOST(
      new Request("https://twiggy-genie-six-gamma.vercel.app/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: "new-password-123", confirmPassword: "different-password" }),
      })
    );
    expect(mismatch.status).toBe(400);
    expect((await mismatch.json()).error).toBe("PASSWORD_MISMATCH");
    expect(authMocks.updateUser).not.toHaveBeenCalled();
  });

  it("reset-password updates password and signs out on genuine fresh recovery session", async () => {
    const now = nowSeconds();
    const recoveryJwt = makeJwt({
      sub: "u-1",
      exp: now + 3600,
      amr: [{ method: "recovery", timestamp: now }],
    });

    authMocks.getSession.mockResolvedValue({
      data: { session: { access_token: recoveryJwt } },
      error: null,
    });
    authMocks.getUser.mockResolvedValue({ data: { user: { id: "u-1" } }, error: null });
    authMocks.updateUser.mockResolvedValueOnce({ error: null });
    authMocks.signOut.mockResolvedValueOnce({ error: null });

    expect((await resetGET()).status).toBe(200);

    const ok = await resetPOST(
      new Request("https://twiggy-genie-six-gamma.vercel.app/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: "new-strong-password", confirmPassword: "new-strong-password" }),
      })
    );
    expect(ok.status).toBe(200);
    expect(authMocks.updateUser).toHaveBeenCalledWith({ password: "new-strong-password" });
    expect(authMocks.signOut).toHaveBeenCalledTimes(1);
  });
});
