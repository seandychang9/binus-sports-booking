"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CircleAlert, Clock3, Eye, EyeOff, Info, Lock, ShieldCheck, User, Users } from "lucide-react";
import { usePreferences } from "@/components/providers/PreferencesProvider";
import { usePageTransition } from "@/components/providers/PageTransitionProvider";
import { LanguageSwitch } from "@/components/shell/PreferenceControls";

const BINUS_EMAIL_REGEX = /^[^\s@]+@binus\.ac\.id$/i;

export function LoginClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { t, lang } = usePreferences();
  const { startTransition, isTransitioning, notifyLoginReady } = usePageTransition();

  useLayoutEffect(() => {
    notifyLoginReady();
  }, [notifyLoginReady]);
  const emailRef = useRef<HTMLInputElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const loginBrandRef = useRef<HTMLSpanElement>(null);

  const [panel, setPanel] = useState<"login" | "info">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [helperNotice, setHelperNotice] = useState<string | null>(null);
  const [emailInvalid, setEmailInvalid] = useState(false);
  const [loading, setLoading] = useState(false);
  const [isRedirecting, setIsRedirecting] = useState(false);

  // Warm the home route while the user types, so the post-login route change has no lag.
  useEffect(() => {
    router.prefetch("/home");
  }, [router]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setHelperNotice(null);

    const trimmedEmail = email.trim();
    if (!BINUS_EMAIL_REGEX.test(trimmedEmail)) {
      setEmailInvalid(true);
      setError(t("login.errEmail"));
      return;
    }
    setEmailInvalid(false);

    setLoading(true);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: trimmedEmail, password }),
      });
      const data = (await response.json()) as { error?: string; redirectTo?: string };

      if (!response.ok) {
        setError(data.error ?? t("login.errFailed"));
        return;
      }

      // Only follow same-site relative paths from ?next= to avoid open redirects.
      const next = searchParams.get("next");
      const safeNext = next && next.startsWith("/") && !next.startsWith("//") ? next : null;
      const target = safeNext ?? data.redirectTo ?? "/home";

      const cRect = cardRef.current?.getBoundingClientRect();
      const bRect = loginBrandRef.current?.getBoundingClientRect();

      setIsRedirecting(true);
      startTransition(target, {
        cardRect: cRect
          ? { top: cRect.top, left: cRect.left, width: cRect.width, height: cRect.height }
          : undefined,
        brandRect: bRect
          ? { top: bRect.top, left: bRect.left, width: bRect.width, height: bRect.height }
          : undefined,
      });
    } catch {
      setError(t("common.networkError"));
    } finally {
      setLoading(false);
    }
  }

  function handleBackToLogin() {
    setPanel("login");
    setTimeout(() => emailRef.current?.focus(), 600);
  }

  const isInfo = panel === "info";

  const rules = [
    { icon: Clock3, text: t("login.rule1") },
    { icon: Users, text: t("login.rule2") },
    { icon: ShieldCheck, text: t("login.rule3") },
  ];

  return (
    <div className="relative isolate flex min-h-dvh flex-col overflow-hidden text-white">
      {/* The court background and ticker are shared from the root layout (CourtStage). */}
      {/* Top minimal utility bar (no top-left BINUS SPORT logo) */}
      <header className="relative z-10 flex items-center justify-end px-5 py-4 sm:px-8">
        <LanguageSwitch />
      </header>

      {/* Centered Split-Panel Login Card */}
      <main className="relative z-10 flex flex-1 items-center justify-center px-4 py-4 sm:py-8">
        <div
          ref={cardRef}
          data-login-card
          className={`relative h-[650px] w-full max-w-[850px] overflow-hidden rounded-[30px] bg-white text-[#0F172A] shadow-[0_30px_80px_rgb(2_20_48/0.55)] transition-all duration-200 ease-out md:h-[550px] ${
            isRedirecting ? "pointer-events-none scale-[0.985] opacity-0" : "scale-100 opacity-100"
          }`}
        >
          {/* Sliding Curved Curtain Overlay (sweeps across card horizontally on desktop, vertically on mobile) */}
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute left-0 z-20 h-[300%] w-full rounded-[120px] bg-[linear-gradient(145deg,#0098DB_0%,#0066A4_58%,#003B73_100%)] shadow-[0_0_50px_rgb(2_43_89/0.35)] transition-all duration-[1400ms] ease-in-out md:top-0 md:h-full md:w-[300%] md:rounded-[150px] ${
              isInfo ? "top-[65%] md:left-1/2" : "-top-[265%] md:-left-[250%]"
            }`}
          />

          {/* Side Panel 1: Welcome + Login Submit Button (left on desktop, top on mobile) */}
          <div
            className={`absolute left-0 top-0 z-30 flex h-[35%] w-full flex-col items-center justify-center px-6 py-4 text-center text-white md:h-full md:w-1/2 md:p-10 ${
              isRedirecting
                ? "pointer-events-none opacity-0 transition-opacity duration-[120ms]"
                : isInfo
                  ? "pointer-events-none -translate-y-8 opacity-0 transition-all duration-700 ease-in-out md:-translate-x-16 md:translate-y-0"
                  : "translate-y-0 opacity-100 transition-all delay-500 duration-700 ease-in-out md:translate-x-0"
            }`}
          >
            <div className="flex h-4 items-center justify-center">
              <span
                ref={loginBrandRef}
                data-login-brand
                className={`inline-flex items-center gap-[0.375em] whitespace-nowrap text-sm font-extrabold leading-none tracking-tight text-white ${
                  isTransitioning || isRedirecting ? "invisible" : "visible"
                }`}
              >
                <span>BINUS</span>
                <span className="text-[#F3A823]">SPORT</span>
              </span>
            </div>

            <h1 className="mt-2.5 text-2xl font-extrabold tracking-tight md:mt-4 md:text-3xl">
              {lang === "id" ? "Halo, Binusian!" : "Hello, Binusian!"}
            </h1>

            <p className="mt-1 max-w-[270px] text-xs leading-relaxed text-white/85 md:mt-2.5 md:text-sm">
              {lang === "id"
                ? "Multipurpose Hall BINUS @Malang. Masuk untuk memesan lapangan olahraga kampus."
                : "Multipurpose Hall BINUS @Malang. Book campus sports courts with one Binusian login."}
            </p>

            <button
              type="submit"
              form="binus-login-form"
              disabled={loading || isRedirecting || isTransitioning}
              className="mt-4 inline-flex h-10 min-w-[148px] cursor-pointer items-center justify-center rounded-full border-2 border-white px-7 text-sm font-bold text-white transition-colors hover:bg-white hover:text-[#003B73] disabled:cursor-not-allowed disabled:opacity-60 md:mt-7 md:h-11"
            >
              {loading || isRedirecting || isTransitioning ? t("login.submitting") : "Login"}
            </button>

            <button
              type="button"
              onClick={() => setPanel("info")}
              className="mt-2 cursor-pointer text-xs font-medium text-white/80 underline-offset-4 transition-colors hover:text-[#F3A823] hover:underline md:mt-3"
            >
              {lang === "id" ? "Lihat Info & Aturan Lapangan" : "View Campus Court Info"}
            </button>
          </div>

          {/* Side Panel 2: Ready to Play + Return to Login (right on desktop, bottom on mobile) */}
          <div
            className={`absolute bottom-0 left-0 z-30 flex h-[35%] w-full flex-col items-center justify-center px-6 py-4 text-center text-white transition-all duration-700 ease-in-out md:bottom-auto md:left-auto md:right-0 md:top-0 md:h-full md:w-1/2 md:p-10 ${
              isInfo && !isRedirecting
                ? "translate-y-0 opacity-100 delay-500 md:translate-x-0"
                : "pointer-events-none translate-y-8 opacity-0 md:translate-x-16 md:translate-y-0"
            }`}
          >
            <p className="text-xs font-extrabold tracking-[0.18em] text-white/90">
              <span>BINUS</span>{" "}
              <span className="text-[#F3A823]">SPORT</span>
            </p>

            <h2 className="mt-2.5 text-2xl font-extrabold tracking-tight md:mt-4 md:text-3xl">
              {lang === "id" ? "Siap Bermain?" : "Ready to Play?"}
            </h2>

            <p className="mt-1 max-w-[260px] text-xs leading-relaxed text-white/85 md:mt-2.5 md:text-sm">
              {lang === "id"
                ? "Masuk dengan akun @binus.ac.id untuk memilih olahraga dan jadwal lapangan."
                : "Sign in with your @binus.ac.id account to pick your game and book a court."}
            </p>

            <button
              type="button"
              onClick={handleBackToLogin}
              className="mt-3.5 inline-flex h-10 min-w-[148px] cursor-pointer items-center justify-center rounded-full border-2 border-white px-7 text-sm font-bold text-white transition-colors hover:bg-white hover:text-[#003B73] md:mt-7 md:h-11"
            >
              Login
            </button>
          </div>

          {/* Form Panel: Clean Login Form (right on desktop, bottom on mobile; NO right-side Login button & NO social options) */}
          <div
            className={`absolute bottom-0 right-0 z-10 flex h-[65%] w-full flex-col justify-center p-6 sm:p-10 md:top-0 md:h-full md:w-1/2 ${
              isRedirecting
                ? "pointer-events-none opacity-0 transition-opacity duration-[120ms]"
                : isInfo
                  ? "pointer-events-none translate-y-6 opacity-0 transition-all duration-700 ease-in-out md:translate-x-10 md:translate-y-0"
                  : "translate-y-0 opacity-100 transition-all delay-300 duration-700 ease-in-out md:translate-x-0"
            }`}
          >
            <h2 className="text-center text-3xl font-extrabold tracking-tight text-[#0F172A]">
              {lang === "id" ? "Masuk" : "Login"}
            </h2>

            <form id="binus-login-form" onSubmit={handleSubmit} noValidate className="mt-7 space-y-4">
              <div>
                <label htmlFor="email" className="sr-only">
                  {t("login.email")}
                </label>
                <div className="relative">
                  <input
                    ref={emailRef}
                    id="email"
                    name="email"
                    type="email"
                    inputMode="email"
                    autoComplete="username"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    aria-invalid={emailInvalid}
                    aria-describedby={error ? "login-error" : undefined}
                    placeholder={lang === "id" ? "Username / NIM / Email BINUS" : "Username / NIM / BINUS Email"}
                    className="h-12 w-full rounded-xl border border-transparent bg-[#F3F4F6] pl-4 pr-11 text-sm text-[#0F172A] placeholder:text-[#64748B] transition-colors focus:border-[#0098DB] focus:bg-white focus:outline-none focus:ring-4 focus:ring-[#0098DB]/15 aria-[invalid=true]:border-red-500"
                  />
                  <User
                    className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]"
                    aria-hidden="true"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="password" className="sr-only">
                  {t("login.password")}
                </label>
                <div className="relative">
                  <input
                    id="password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={t("login.password")}
                    className="h-12 w-full rounded-xl border border-transparent bg-[#F3F4F6] pl-4 pr-16 text-sm text-[#0F172A] placeholder:text-[#64748B] transition-colors focus:border-[#0098DB] focus:bg-white focus:outline-none focus:ring-4 focus:ring-[#0098DB]/15"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? t("login.hide") : t("login.show")}
                    aria-pressed={showPassword}
                    className="absolute right-9 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-lg text-[#64748B] hover:text-[#0F172A]"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
                  </button>
                  <Lock
                    className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]"
                    aria-hidden="true"
                  />
                </div>
              </div>

              <div className="flex flex-col items-end gap-2.5 pt-0.5">
                <button
                  type="button"
                  onClick={() =>
                    setHelperNotice(
                      lang === "id"
                        ? "Reset kata sandi dilakukan melalui portal BINUSMAYA atau IT Service Desk kampus."
                        : "Password resets are handled through BINUSMAYA or the campus IT Service Desk."
                    )
                  }
                  className="cursor-pointer text-xs font-medium text-[#64748B] transition-colors hover:text-[#0098DB]"
                >
                  {lang === "id" ? "Lupa Password?" : "Forgot Password?"}
                </button>
                <p className="w-full border-t border-slate-100 pt-2.5 text-center text-xs text-[#64748B]">
                  {lang === "id" ? "Gunakan akun kampus @binus.ac.id Anda" : "Use your @binus.ac.id campus account"}
                </p>
              </div>

              {error && (
                <p id="login-error" role="alert" className="flex items-start gap-2 rounded-xl bg-red-50 p-3 text-xs font-medium text-red-700">
                  <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{error}</span>
                </p>
              )}

              {helperNotice && !error && (
                <p role="status" className="flex items-start gap-2 rounded-xl bg-sky-50 p-3 text-xs text-[#003B73]">
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#0098DB]" aria-hidden="true" />
                  <span>{helperNotice}</span>
                </p>
              )}
            </form>
          </div>

          {/* Info Panel: Campus Court Rules (left on desktop, top on mobile; revealed when curtain slides) */}
          <div
            className={`absolute left-0 top-0 z-10 flex h-[65%] w-full flex-col justify-center p-6 transition-all duration-700 ease-in-out sm:p-10 md:h-full md:w-1/2 ${
              isInfo && !isRedirecting
                ? "translate-y-0 opacity-100 delay-300 md:translate-x-0"
                : "pointer-events-none -translate-y-6 opacity-0 md:-translate-x-10 md:translate-y-0"
            }`}
          >
            <p className="text-xs font-bold tracking-[0.1em] text-[#0098DB]">
              Multipurpose Hall BINUS @Malang
            </p>
            <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-[#0F172A]">
              {lang === "id" ? "Aturan Pemesanan Lapangan" : "Campus Court Booking"}
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-[#64748B]">
              {lang === "id"
                ? "Pesan lapangan Basket, Futsal, Voli, atau Bulu Tangkis dengan akun Binusian aktif Anda."
                : "Reserve Basketball, Futsal, Volleyball, or Badminton slots with your active Binusian account."}
            </p>

            <ul className="mt-5 space-y-3">
              {rules.map(({ icon: Icon, text }) => (
                <li key={text} className="flex items-start gap-3 rounded-xl bg-[#F3F4F6] p-3 text-xs text-[#0F172A]">
                  <Icon className="mt-0.5 h-4 w-4 shrink-0 text-[#0098DB]" aria-hidden="true" />
                  <span>{text}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </main>
    </div>
  );
}
