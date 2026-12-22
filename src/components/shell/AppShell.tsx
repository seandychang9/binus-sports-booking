"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { CalendarDays, House, LayoutDashboard, LogOut, Ticket, type LucideIcon } from "lucide-react";
import type { UserRole } from "@prisma/client";
import type { DictKey } from "@/i18n/dictionaries";
import { BinusSportLogo } from "@/components/brand/BinusSportLogo";
import { usePageTransition } from "@/components/providers/PageTransitionProvider";
import { usePreferences } from "@/components/providers/PreferencesProvider";
import { AccountMenu, Avatar } from "./AccountMenu";
import { LanguageSwitch, ThemeButton } from "./PreferenceControls";
import { useSignOut } from "./useSignOut";

export interface ShellUser {
  fullName: string;
  campusId: string;
  email: string;
  role: UserRole;
}

interface NavItem {
  href: string;
  labelKey: DictKey;
  icon: LucideIcon;
}

export function getNavItems(role: UserRole): NavItem[] {
  const items: NavItem[] = [
    { href: "/home", labelKey: "nav.home", icon: House },
    { href: "/schedule", labelKey: "nav.schedule", icon: CalendarDays },
    { href: "/bookings", labelKey: "nav.bookings", icon: Ticket },
  ];
  if (role === "ADMIN" || role === "FACILITY_MANAGER") {
    items.push({ href: "/admin", labelKey: "nav.adminLong", icon: LayoutDashboard });
  }
  return items;
}

export function AppShell({
  user,
  bleed: bleedProp,
  canvasClassName: canvasProp,
  children,
}: {
  user: ShellUser;
  // Full-width pages (the dashboard banner) manage their own padding.
  bleed?: boolean;
  canvasClassName?: string;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname() ?? "";
  const isHome = pathname === "/home" || pathname.startsWith("/home/");
  const bleed = bleedProp ?? isHome;
  const canvasClassName =
    canvasProp ??
    (isHome || pathname.startsWith("/admin")
      ? ""
      : "schedule-atmosphere text-[#101A29] dark:text-[#F5F2EB]");
  const leaveTimerRef = useRef<number | null>(null);
  const { t } = usePreferences();
  const prefersReduced = useReducedMotion();
  const {
    isTransitioning,
    notifyDestinationReady,
    startHomeNavToSchedule,
    startReturnToHome,
    startBookingsTransition,
  } = usePageTransition();

  // Warm main routes so switching to/from My bookings feels instant.
  useEffect(() => {
    router.prefetch("/home");
    router.prefetch("/schedule");
    router.prefetch("/bookings");
  }, [router]);

  // Notify the root transition provider the exact frame the destination navbar brand slot mounts,
  // and clear any in-flight route-leaving fade.
  useLayoutEffect(() => {
    if (leaveTimerRef.current !== null) {
      window.clearTimeout(leaveTimerRef.current);
      leaveTimerRef.current = null;
    }
    delete document.documentElement.dataset.routeLeaving;
    notifyDestinationReady();
  }, [notifyDestinationReady, pathname]);

  useEffect(() => {
    return () => {
      if (leaveTimerRef.current !== null) {
        window.clearTimeout(leaveTimerRef.current);
      }
      delete document.documentElement.dataset.routeLeaving;
    };
  }, []);

  function handleNavIntercept(e: React.MouseEvent<HTMLAnchorElement>, href: string) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    if (href === pathname) return;
    if (href === "/schedule" && pathname === "/home") {
      if (startHomeNavToSchedule()) {
        e.preventDefault();
      }
      return;
    }
    if (href === "/home" && pathname === "/schedule") {
      e.preventDefault();
      startReturnToHome();
      return;
    }
    // Wrap My bookings in its own Ticket-Pass morph transition (inspired by Login -> /home).
    if (href === "/bookings" || pathname === "/bookings") {
      e.preventDefault();
      startBookingsTransition(href, href === "/bookings" ? "enter" : "leave");
    }
  }
  const { signOut, signingOut } = useSignOut();
  const [accountOpen, setAccountOpen] = useState(false);
  const items = getNavItems(user.role);
  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);
  const context = pathname.startsWith("/admin") ? t("nav.ctxConsole") : t("nav.ctxBooking");

  return (
    <div className={`flex min-h-dvh flex-col ${canvasClassName}`}>
      <a
        href="#main"
        className="sr-only z-50 rounded-lg bg-brand px-4 py-2 text-on-brand focus:not-sr-only focus:fixed focus:left-3 focus:top-3"
      >
        Skip to content
      </a>

      {/* Floating Glassy Navbar (inspired by @settigation Glassy Navbar UI) */}
      <header
        className={`z-40 px-3 pt-3 sm:px-6 ${
          bleed ? "fixed inset-x-0 top-0" : "sticky top-0"
        }`}
      >
        <div
          data-reveal-nav-shell
          className={`mx-auto flex h-14 max-w-[1360px] items-center justify-between gap-2 rounded-2xl border px-3 backdrop-blur-2xl backdrop-saturate-[180%] transition-colors sm:h-[60px] sm:gap-4 sm:px-5 ${
            bleed
              ? "border-white/18 bg-[#041d3a]/58 text-white shadow-[0_12px_36px_rgb(2_18_42/0.26),inset_0_1px_0.5px_rgb(255_255_255/0.25)]"
              : "border-white/85 bg-white/48 text-[#101A29] shadow-[0_12px_36px_rgb(16_26_41/0.12),inset_0_1px_1px_rgb(255_255_255/0.92),inset_0_-1px_0.5px_rgb(16_26_41/0.06)] dark:border-white/15 dark:bg-[#141923]/65 dark:text-[#F5F2EB] dark:shadow-[0_12px_36px_rgb(2_18_42/0.35),inset_0_1px_0.5px_rgb(255_255_255/0.16)]"
          }`}
        >
          {/* Left: Brand lockup. While the login transition runs, the floating brand glides onto this exact
              box (measured via data-brand-target), so it stays at opacity 0 and swaps in on landing. */}
          <div className="flex min-w-0 items-center gap-3.5">
            <Link
              href="/home"
              onClick={(e) => handleNavIntercept(e, "/home")}
              data-brand-slot
              className="inline-flex shrink-0 items-center leading-none"
              aria-label="BINUS SPORT"
            >
              <span
                data-brand-target
                className={`inline-flex items-center gap-[0.375em] whitespace-nowrap text-base font-extrabold leading-none tracking-tight ${
                  isTransitioning ? "opacity-0" : "opacity-100"
                }`}
              >
                <span className={bleed ? "text-white" : "text-[#006BA6] dark:text-white"}>BINUS</span>
                <span className="text-[#F3A823]">SPORT</span>
              </span>
            </Link>
            <span
              data-reveal-nav-item
              style={{ "--ni": 0 } as React.CSSProperties}
              className="hidden items-center gap-3 xl:flex"
            >
              <span
                className={`h-5 w-px ${bleed ? "bg-white/20" : "bg-line"}`}
                aria-hidden="true"
              />
              <span
                className={`whitespace-nowrap text-xs font-medium uppercase tracking-[0.1em] ${
                  bleed ? "text-white/70" : "text-muted"
                }`}
              >
                {context}
              </span>
            </span>
          </div>

          {/* Center: Clean nav links with crisp thin underline hover/active indicator */}
          <nav
            aria-label="Main"
            data-reveal-nav-item
            style={{ "--ni": 1 } as React.CSSProperties}
            className="hidden items-center gap-6 lg:flex"
          >
            {items.map((item) => {
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  data-nav-href={item.href}
                  onClick={(e) => handleNavIntercept(e, item.href)}
                  aria-current={active ? "page" : undefined}
                  className={`group relative py-1.5 text-sm font-medium transition-colors ${
                    bleed
                      ? active
                        ? "text-white"
                        : "text-white/75 hover:text-white"
                      : active
                        ? "text-brand"
                        : "text-muted hover:text-ink"
                  }`}
                >
                  {t(item.labelKey)}
                  {active ? (
                    <motion.span
                      layoutId="desktop-nav-indicator"
                      transition={
                        prefersReduced
                          ? { duration: 0.01 }
                          : { type: "spring", stiffness: 380, damping: 32, mass: 0.8 }
                      }
                      aria-hidden="true"
                      className={`absolute inset-x-0 bottom-0 h-[2px] rounded-full ${
                        bleed ? "bg-white" : "bg-brand"
                      }`}
                    />
                  ) : (
                    <span
                      aria-hidden="true"
                      className={`absolute inset-x-0 bottom-0 h-[2px] origin-center scale-x-0 rounded-full transition-transform duration-200 ease-out group-hover:scale-x-100 ${
                        bleed ? "bg-white/60" : "bg-brand/60"
                      }`}
                    />
                  )}
                </Link>
              );
            })}
          </nav>

          {/* Right: Compact glassy rounded-rectangle actions */}
          <div
            data-reveal-nav-item
            style={{ "--ni": 2 } as React.CSSProperties}
            className="flex shrink-0 items-center gap-1.5 sm:gap-2"
          >
            <button
              type="button"
              onClick={() => setAccountOpen(true)}
              aria-haspopup="dialog"
              aria-label={`${user.fullName}, ${t(`role.${user.role}`)}`}
              className={`flex h-9 cursor-pointer items-center gap-2 rounded-xl border pl-1 pr-1.5 transition-colors sm:pr-3 ${
                bleed
                  ? "border-white/15 bg-white/10 text-white hover:border-white/30 hover:bg-white/15"
                  : "border-white/75 bg-white/45 text-[#101A29] shadow-[inset_0_1px_0.5px_rgb(255_255_255/0.8)] hover:border-[#005F92]/40 hover:bg-white/75 dark:border-white/15 dark:bg-white/10 dark:text-[#F5F2EB] dark:shadow-none dark:hover:bg-white/15"
              }`}
            >
              <Avatar name={user.fullName} />
              <span className="hidden whitespace-nowrap text-xs font-semibold sm:inline">
                {t(`role.${user.role}`)}{" "}
                <span className={bleed ? "text-white/65" : "text-muted"}>BINUS @Malang</span>
              </span>
            </button>
            <LanguageSwitch className="hidden sm:flex" />
            <ThemeButton />
            <button
              type="button"
              onClick={signOut}
              disabled={signingOut}
              aria-label={t("nav.signOut")}
              className={`inline-flex h-9 cursor-pointer items-center gap-2 rounded-xl border px-3 text-xs font-semibold transition-colors disabled:opacity-50 ${
                bleed
                  ? "border-white/20 bg-white/10 text-white hover:border-white/40 hover:bg-white/20"
                  : "border-white/75 bg-white/45 text-[#101A29] shadow-[inset_0_1px_0.5px_rgb(255_255_255/0.8)] hover:border-danger/40 hover:bg-danger-soft/55 hover:text-danger dark:border-white/15 dark:bg-white/10 dark:text-[#F5F2EB] dark:shadow-none dark:hover:border-danger/40 dark:hover:bg-danger-soft/40"
              }`}
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden md:inline">{signingOut ? t("nav.signingOut") : t("nav.signOut")}</span>
            </button>
          </div>
        </div>
      </header>

      <main id="main" className={`relative z-10 w-full flex-1 ${bleed ? "" : "pb-28 lg:pb-12"}`}>
        {bleed ? children : <div className="mx-auto max-w-7xl px-4 pt-5 sm:px-6 md:pt-8">{children}</div>}
      </main>

      <nav
        aria-label="Main"
        data-reveal-bottom
        className="pointer-events-none fixed inset-x-0 bottom-0 z-40 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] lg:hidden"
      >
        <ul
          className={`pointer-events-auto mx-auto flex w-fit min-w-[296px] max-w-[360px] items-center gap-1 rounded-full border p-1.5 backdrop-blur-2xl backdrop-saturate-[180%] transition-colors ${
            bleed
              ? "border-white/25 bg-[#0A1E38]/38 text-white shadow-[0_14px_38px_rgb(1_10_24/0.46),inset_0_1px_0.5px_rgb(255_255_255/0.44),inset_0_-1px_0.5px_rgb(255_255_255/0.14)]"
              : "border-white/80 bg-white/52 text-[#101A29] shadow-[0_14px_36px_rgb(16_26_41/0.16),inset_0_1px_1px_rgb(255_255_255/0.92),inset_0_-1px_0.5px_rgb(16_26_41/0.06)] dark:border-white/22 dark:bg-[#0D1A2B]/48 dark:text-[#F5F2EB] dark:shadow-[0_14px_38px_rgb(0_0_0/0.5),inset_0_1px_0.5px_rgb(255_255_255/0.35)]"
          }`}
        >
          {items.map((item) => {
            const active = isActive(item.href);
            const Icon = item.icon;
            return (
              <li key={item.href} className="flex-1">
                <Link
                  href={item.href}
                  data-nav-href={item.href}
                  onClick={(e) => handleNavIntercept(e, item.href)}
                  aria-current={active ? "page" : undefined}
                  className={`relative flex min-h-[50px] min-w-[92px] flex-1 flex-col items-center justify-center gap-0.5 whitespace-nowrap rounded-full px-3.5 text-[10px] font-semibold transition-colors ${
                    bleed
                      ? active
                        ? "text-white"
                        : "text-white/75 hover:text-white"
                      : active
                        ? "text-[#005F92] dark:text-[#F3A823]"
                        : "text-[#334155] hover:text-[#101A29] dark:text-slate-300 dark:hover:text-white"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="liquid-glass-nav-pill"
                      transition={
                        prefersReduced
                          ? { duration: 0.01 }
                          : { type: "spring", stiffness: 420, damping: 32, mass: 0.85 }
                      }
                      aria-hidden="true"
                      className={
                        bleed
                          ? "absolute inset-0 rounded-full bg-white/20 shadow-[0_4px_14px_rgb(0_0_0/0.22),inset_0_1px_0.5px_rgb(255_255_255/0.52),inset_0_-1px_0.5px_rgb(255_255_255/0.12)]"
                          : "absolute inset-0 rounded-full bg-white/88 shadow-[0_3px_12px_rgb(16_26_41/0.11),inset_0_1px_0.5px_white] dark:bg-white/16 dark:shadow-[inset_0_1px_0.5px_rgb(255_255_255/0.42)]"
                      }
                    />
                  )}
                  <Icon
                    className={`relative z-10 h-5 w-5 ${bleed && active ? "text-[#F3A823]" : ""}`}
                    aria-hidden="true"
                  />
                  <span className="relative z-10">{t(item.labelKey)}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <AccountMenu user={user} open={accountOpen} onClose={() => setAccountOpen(false)} />
    </div>
  );
}
