"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import {
  CheckCircle2,
  ChevronRight,
  KeyRound,
  Loader2,
  Lock,
} from "lucide-react";
import { Toast, cn } from "@/components/ui";
import { ApiError, formatUserError } from "@/lib/errors";
import { AuthField } from "./AuthField";

export function ResetPasswordScreen() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const callbackError = searchParams.get("error");

  const [checkingSession, setCheckingSession] = useState(!callbackError);
  const [sessionValid, setSessionValid] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(
    callbackError
      ? "This password reset link is invalid or has expired. Please request a new reset link."
      : ""
  );
  const [notice, setNotice] = useState("");
  const [completed, setCompleted] = useState(false);
  const [desktopBgFailed, setDesktopBgFailed] = useState(false);
  const [mobileBgFailed, setMobileBgFailed] = useState(false);

  useEffect(() => {
    if (callbackError) {
      return;
    }

    let cancelled = false;

    async function verifySession() {
      try {
        const res = await fetch("/api/auth/reset-password", {
          credentials: "same-origin",
        });
        if (cancelled) return;
        if (!res.ok) {
          setSessionValid(false);
          setError(
            "Your password reset session is missing or has expired. Please request a new reset link."
          );
          return;
        }
        setSessionValid(true);
      } catch {
        if (cancelled) return;
        setSessionValid(false);
        setError(
          "Could not verify your reset link right now. Please check your connection and try again."
        );
      } finally {
        if (!cancelled) {
          setCheckingSession(false);
        }
      }
    }

    void verifySession();

    return () => {
      cancelled = true;
    };
  }, [callbackError]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !sessionValid) return;

    setError("");
    setNotice("");

    if (password.length < 8) {
      setError("Password must be at least 8 characters long.");
      return;
    }

    if (password !== confirmPassword) {
      setError("New password and confirm password must match.");
      return;
    }

    setBusy(true);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password, confirmPassword }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        error?: string;
        message?: string;
      };

      if (!res.ok) {
        if (res.status === 401) {
          setSessionValid(false);
        }
        throw new ApiError(
          data.error || `Request failed (${res.status})`,
          res.status
        );
      }

      setCompleted(true);
      setPassword("");
      setConfirmPassword("");
      setNotice(
        data.message ||
          "Your password has been updated. Please sign in with your new password."
      );
    } catch (err) {
      setError(
        formatUserError(
          err,
          "Could not update your password right now. Please try again."
        )
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="relative isolate min-h-dvh overflow-x-hidden bg-auth-canvas">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 hidden lg:block"
      >
        {!desktopBgFailed ? (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src="/images/auth/auth-bg-desktop.webp"
            alt=""
            width={1344}
            height={756}
            fetchPriority="high"
            decoding="async"
            onError={() => setDesktopBgFailed(true)}
            className="absolute bottom-0 left-0 h-auto w-full max-w-none select-none"
          />
        ) : null}
        <div className="absolute inset-y-0 right-0 w-[44%] bg-linear-to-r from-auth-canvas/0 via-auth-canvas/80 to-auth-canvas" />
      </div>

      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 lg:hidden"
      >
        {!mobileBgFailed ? (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src="/images/auth/auth-bg-mobile.webp"
            alt=""
            width={1248}
            height={832}
            fetchPriority="high"
            decoding="async"
            onError={() => setMobileBgFailed(true)}
            className="h-[250px] w-full select-none object-cover object-center sm:h-[400px] md:h-[480px]"
          />
        ) : (
          <div className="h-[250px] w-full bg-forest sm:h-[400px] md:h-[480px]" />
        )}
      </div>

      <main className="relative mx-auto flex min-h-dvh w-full max-w-[1600px] flex-col px-4 pb-[calc(2.5rem+env(safe-area-inset-bottom))] pt-[218px] sm:px-6 sm:pt-[364px] md:pt-[444px] lg:items-center lg:justify-center lg:px-10 lg:py-10 xl:px-14 2xl:px-16">
        <div className="mx-auto w-full max-w-[460px] lg:mx-0 lg:ml-auto lg:max-w-[400px] xl:max-w-[460px] 2xl:max-w-[520px]">
          <section aria-labelledby="reset-password-heading" className="relative">
            <div className="relative rounded-[28px] border border-surface/80 bg-surface px-5 pb-5 pt-14 shadow-auth-card sm:px-8 sm:pb-7 sm:pt-16 lg:px-8 xl:px-10 2xl:px-11 2xl:pt-[4.5rem]">
              <div
                aria-hidden="true"
                className="absolute inset-x-0 top-[1.35rem] flex items-center justify-center gap-3"
              >
                <span className="h-[3px] w-16 rounded-full bg-lime sm:w-20" />
                <span className="w-16 shrink-0 sm:w-[4.5rem]" />
                <span className="h-[3px] w-16 rounded-full bg-lime sm:w-20" />
              </div>

              <div
                aria-hidden="true"
                className="absolute left-1/2 top-0 flex h-16 w-16 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-lime-soft text-forest shadow-auth-badge ring-4 ring-surface sm:h-[72px] sm:w-[72px]"
              >
                {completed ? (
                  <CheckCircle2 className="h-7 w-7 sm:h-8 sm:w-8" strokeWidth={2.2} />
                ) : (
                  <KeyRound className="h-7 w-7 sm:h-8 sm:w-8" strokeWidth={2.2} />
                )}
              </div>

              <header className="text-center">
                <h1
                  id="reset-password-heading"
                  className="text-balance font-heading text-[1.7rem] font-extrabold leading-tight tracking-[-0.025em] text-charcoal sm:text-[2rem]"
                >
                  {completed ? "Password Updated" : "Set a New Password"}
                </h1>
                <p className="mx-auto mt-2 text-sm leading-relaxed text-secondary">
                  {completed
                    ? "Your password has been saved securely."
                    : "Choose a strong password for your Twiggy Genie account."}
                </p>
              </header>

              {error ? (
                <div className="mt-5">
                  <Toast
                    tone="error"
                    message={error}
                    onDismiss={() => setError("")}
                  />
                </div>
              ) : null}

              {notice ? (
                <div className="mt-5">
                  <Toast tone="success" message={notice} />
                </div>
              ) : null}

              {checkingSession ? (
                <div
                  role="status"
                  aria-live="polite"
                  className="mt-6 flex items-center justify-center gap-2.5 rounded-[14px] border border-border-subtle bg-subtle px-4 py-5 text-sm font-medium text-secondary"
                >
                  <Loader2 className="h-4 w-4 animate-spin text-forest" aria-hidden="true" />
                  <span>Verifying your recovery link…</span>
                </div>
              ) : completed ? (
                <div className="relative mt-6">
                  <button
                    type="button"
                    onClick={() => router.push("/")}
                    className="inline-flex h-[52px] w-full items-center justify-center gap-2 rounded-[14px] bg-forest px-5 font-heading text-base font-bold text-surface shadow-[0_16px_30px_-18px_rgba(16,61,44,0.85)] transition hover:bg-forest-deep sm:h-[56px]"
                  >
                    Back to Sign In
                  </button>
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-8 -bottom-1 h-1.5 rounded-full bg-lime"
                  />
                </div>
              ) : sessionValid ? (
                <form
                  onSubmit={handleSubmit}
                  className="mt-5 flex flex-col gap-3 sm:mt-6"
                >
                  <AuthField
                    id="new-password"
                    name="password"
                    type="password"
                    label="New Password"
                    placeholder="At least 8 characters"
                    icon={Lock}
                    autoComplete="new-password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    minLength={8}
                    maxLength={72}
                    disabled={busy}
                    required
                    showPassword={showPassword}
                    onTogglePassword={() => setShowPassword((v) => !v)}
                  />

                  <AuthField
                    id="confirm-password"
                    name="confirmPassword"
                    type="password"
                    label="Confirm Password"
                    placeholder="Re-enter your new password"
                    icon={Lock}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    minLength={8}
                    maxLength={72}
                    disabled={busy}
                    required
                    showPassword={showConfirmPassword}
                    onTogglePassword={() => setShowConfirmPassword((v) => !v)}
                  />

                  <div className="relative mt-2">
                    <button
                      type="submit"
                      disabled={busy}
                      className="inline-flex h-[52px] w-full items-center justify-center gap-2.5 rounded-[14px] bg-forest px-5 font-heading text-base font-bold tracking-[-0.01em] text-surface shadow-[0_16px_30px_-18px_rgba(16,61,44,0.85)] transition duration-200 hover:-translate-y-px hover:bg-forest-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest focus-visible:ring-offset-2 focus-visible:ring-offset-surface active:translate-y-0 disabled:cursor-not-allowed disabled:bg-disabled-bg disabled:text-disabled-fg disabled:shadow-none sm:h-[56px]"
                    >
                      <KeyRound className="h-5 w-5" aria-hidden="true" strokeWidth={2.2} />
                      {busy ? "Updating..." : "Update Password"}
                    </button>
                    {!busy ? (
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-8 -bottom-1 h-1.5 rounded-full bg-lime"
                      />
                    ) : null}
                  </div>
                </form>
              ) : (
                <div className="relative mt-6">
                  <Link
                    href="/?auth=forgot"
                    className="inline-flex h-[52px] w-full items-center justify-center gap-2 rounded-[14px] bg-forest px-5 font-heading text-base font-bold text-surface shadow-[0_16px_30px_-18px_rgba(16,61,44,0.85)] transition hover:bg-forest-deep sm:h-[56px]"
                  >
                    Request a New Reset Link
                  </Link>
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-8 -bottom-1 h-1.5 rounded-full bg-lime"
                  />
                </div>
              )}

              <p className="mt-6 flex items-center justify-center gap-1 text-center text-sm text-charcoal">
                <Link
                  href="/"
                  className={cn(
                    "group inline-flex min-h-11 items-center gap-0.5 rounded-[8px] px-1 font-heading text-sm font-bold text-forest transition-colors hover:text-forest-deep",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
                  )}
                >
                  Back to Sign In
                  <ChevronRight
                    aria-hidden="true"
                    className="h-[18px] w-[18px] transition-transform duration-200 group-hover:translate-x-0.5"
                    strokeWidth={2.4}
                  />
                </Link>
              </p>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
