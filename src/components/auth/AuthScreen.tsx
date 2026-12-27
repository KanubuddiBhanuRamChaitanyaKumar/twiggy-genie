"use client";

import { useState, type FormEvent } from "react";
import {
  ChevronRight,
  Lock,
  LogIn,
  Mail,
  UserPlus,
  UserRound,
} from "lucide-react";
import { cn, Toast } from "@/components/ui";
import { AuthField } from "./AuthField";

export type AuthMode = "login" | "signup" | "forgot";

export interface AuthScreenProps {
  authMode: AuthMode;
  onAuthModeChange: (mode: AuthMode) => void;
  email: string;
  onEmailChange: (value: string) => void;
  password: string;
  onPasswordChange: (value: string) => void;
  fullName: string;
  onFullNameChange: (value: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  busy: boolean;
  error: string;
  notice: string;
  onDismissError?: () => void;
  onDismissNotice?: () => void;
}

const COPY = {
  login: {
    heading: "Welcome Back!",
    subtitle: "Log in to Twiggy Genie and discover delicious food.",
    submitLabel: "Sign In",
    footerPrompt: "New to Twiggy Genie?",
    footerLinkLabel: "Create account",
  },
  signup: {
    heading: "Create your account",
    subtitle: "Join Twiggy Genie and discover delicious food.",
    submitLabel: "Sign Up",
    footerPrompt: "Already have an account?",
    footerLinkLabel: "Login",
  },
  forgot: {
    heading: "Reset your password",
    subtitle: "Enter your registered email and we'll send you a reset link.",
    submitLabel: "Send Reset Link",
    footerPrompt: "Remembered your password?",
    footerLinkLabel: "Back to Sign In",
  },
} as const;

export function AuthScreen({
  authMode,
  onAuthModeChange,
  email,
  onEmailChange,
  password,
  onPasswordChange,
  fullName,
  onFullNameChange,
  onSubmit,
  busy,
  error,
  notice,
  onDismissError,
  onDismissNotice,
}: AuthScreenProps) {
  const [showPassword, setShowPassword] = useState(false);
  const [desktopBgFailed, setDesktopBgFailed] = useState(false);
  const [mobileBgFailed, setMobileBgFailed] = useState(false);

  const isSignup = authMode === "signup";
  const isForgot = authMode === "forgot";
  const copy = COPY[authMode];
  const SubmitIcon = isSignup ? UserPlus : isForgot ? Mail : LogIn;

  return (
    <div className="relative isolate min-h-dvh overflow-x-hidden bg-auth-canvas">
      {/* Desktop original artwork: bottom-anchored so its open cream column aligns under the card */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 hidden lg:block"
      >
        {!desktopBgFailed ? (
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

      {/* Mobile & tablet original banner artwork: card overlaps cleanly onto the bottom edge */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 lg:hidden"
      >
        {!mobileBgFailed ? (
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
        <p className="sr-only">
          Twiggy Genie — Good Food, Good Mood. Your favourite food, just a few
          clicks away.
        </p>

        <div className="mx-auto w-full max-w-[460px] lg:mx-0 lg:ml-auto lg:max-w-[400px] xl:max-w-[460px] 2xl:max-w-[520px]">
          <section aria-labelledby="auth-heading" className="relative">
            <div className="relative rounded-[28px] border border-surface/80 bg-surface px-5 pb-5 pt-14 shadow-auth-card sm:px-8 sm:pb-7 sm:pt-16 lg:px-8 xl:px-10 2xl:px-11 2xl:pt-[4.5rem]">
              {/* Twin lime accent bars flanking the floating badge */}
              <div
                aria-hidden="true"
                className="absolute inset-x-0 top-[1.35rem] flex items-center justify-center gap-3"
              >
                <span className="h-[3px] w-16 rounded-full bg-lime sm:w-20" />
                <span className="w-16 shrink-0 sm:w-[4.5rem]" />
                <span className="h-[3px] w-16 rounded-full bg-lime sm:w-20" />
              </div>

              {/* Floating circular user badge */}
              <div
                aria-hidden="true"
                className="absolute left-1/2 top-0 flex h-16 w-16 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-lime-soft text-forest shadow-auth-badge ring-4 ring-surface sm:h-[72px] sm:w-[72px]"
              >
                <UserRound className="h-7 w-7 sm:h-8 sm:w-8" strokeWidth={2.2} />
              </div>

              <header className="text-center">
                <h1
                  id="auth-heading"
                  className="text-balance font-heading text-[1.7rem] font-extrabold leading-tight tracking-[-0.025em] text-charcoal sm:text-[2rem]"
                >
                  {copy.heading}
                </h1>
                <p className="mx-auto mt-2 text-sm leading-relaxed text-secondary">
                  {copy.subtitle}
                </p>
              </header>

              {error ? (
                <div className="mt-5">
                  <Toast
                    tone="error"
                    message={error}
                    onDismiss={onDismissError}
                  />
                </div>
              ) : null}

              {notice ? (
                <div className="mt-5">
                  <Toast
                    tone="success"
                    message={notice}
                    onDismiss={onDismissNotice}
                  />
                </div>
              ) : null}

              <form
                onSubmit={(event) => {
                  if (busy) {
                    event.preventDefault();
                    return;
                  }
                  onSubmit(event);
                }}
                className="mt-5 flex flex-col gap-3 sm:mt-6"
              >
                {isSignup ? (
                  <AuthField
                    id="signup-full-name"
                    name="fullName"
                    label="Full Name"
                    placeholder="Full Name"
                    icon={UserRound}
                    autoComplete="name"
                    value={fullName}
                    onChange={(event) => onFullNameChange(event.target.value)}
                    minLength={2}
                    disabled={busy}
                    required
                  />
                ) : null}

                <AuthField
                  id={`${authMode}-email`}
                  name="email"
                  type="email"
                  label="Email Address"
                  placeholder="Email Address"
                  icon={Mail}
                  autoComplete="email"
                  inputMode="email"
                  value={email}
                  onChange={(event) => onEmailChange(event.target.value)}
                  disabled={busy}
                  required
                />

                {!isForgot ? (
                  <AuthField
                    id={`${authMode}-password`}
                    name="password"
                    type="password"
                    label="Password"
                    placeholder="At least 8 characters"
                    icon={Lock}
                    autoComplete={isSignup ? "new-password" : "current-password"}
                    value={password}
                    onChange={(event) => onPasswordChange(event.target.value)}
                    minLength={8}
                    disabled={busy}
                    required
                    showPassword={showPassword}
                    onTogglePassword={() =>
                      setShowPassword((current) => !current)
                    }
                  />
                ) : null}

                {!isSignup && !isForgot ? (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setShowPassword(false);
                        onAuthModeChange("forgot");
                      }}
                      className="inline-flex min-h-9 items-center rounded-[8px] px-1.5 text-xs font-semibold text-forest transition-colors hover:text-forest-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest focus-visible:ring-offset-2 focus-visible:ring-offset-surface disabled:opacity-60"
                    >
                      Forgot password?
                    </button>
                  </div>
                ) : null}

                <div className="relative mt-2">
                  <button
                    type="submit"
                    disabled={busy}
                    className="inline-flex h-[52px] w-full items-center justify-center gap-2.5 rounded-[14px] bg-forest px-5 font-heading text-base font-bold tracking-[-0.01em] text-surface shadow-[0_16px_30px_-18px_rgba(16,61,44,0.85)] transition duration-200 hover:-translate-y-px hover:bg-forest-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest focus-visible:ring-offset-2 focus-visible:ring-offset-surface active:translate-y-0 disabled:cursor-not-allowed disabled:bg-disabled-bg disabled:text-disabled-fg disabled:shadow-none disabled:hover:translate-y-0 sm:h-[56px]"
                  >
                    <SubmitIcon
                      aria-hidden="true"
                      className="h-5 w-5"
                      strokeWidth={2.2}
                    />
                    {busy ? "Please wait..." : copy.submitLabel}
                  </button>
                  {!busy ? (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-8 -bottom-1 h-1.5 rounded-full bg-lime"
                    />
                  ) : null}
                </div>
              </form>

              <p className="mt-6 flex flex-wrap items-center justify-center gap-x-1.5 text-center text-sm text-charcoal sm:mt-7">
                <span>{copy.footerPrompt}</span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setShowPassword(false);
                    onAuthModeChange(isSignup || isForgot ? "login" : "signup");
                  }}
                  className={cn(
                    "group inline-flex min-h-11 items-center gap-0.5 rounded-[8px] px-1 font-heading text-sm font-bold text-forest transition-colors hover:text-forest-deep",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest focus-visible:ring-offset-2 focus-visible:ring-offset-surface disabled:opacity-60"
                  )}
                >
                  {copy.footerLinkLabel}
                  <ChevronRight
                    aria-hidden="true"
                    className="h-[18px] w-[18px] transition-transform duration-200 group-hover:translate-x-0.5"
                    strokeWidth={2.4}
                  />
                </button>
              </p>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
