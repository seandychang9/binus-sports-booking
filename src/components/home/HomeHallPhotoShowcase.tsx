"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { CalendarCheck2, ChevronLeft, ChevronRight, Clock3, Maximize2, X } from "lucide-react";
import type { SportId } from "@/components/landing/court/sports";
import { usePreferences } from "@/components/providers/PreferencesProvider";

export type HallAngleId = "main" | "skylight" | "goal";

interface HallPhoto {
  id: HallAngleId;
  src: string;
  label: { en: string; id: string };
  caption: { en: string; id: string };
  alt: { en: string; id: string };
}

const HALL_PHOTOS: HallPhoto[] = [
  {
    id: "main",
    src: "/images/hall/main-court.jpg",
    label: { en: "Main Court", id: "Lapangan Utama" },
    caption: {
      en: "Multi-lined green indoor surface shared for basketball, futsal, volleyball, and badminton.",
      id: "Permukaan indoor hijau serbaguna untuk basket, futsal, voli, dan bulu tangkis.",
    },
    alt: {
      en: "BINUS@Malang indoor Multifunction Sports Hall with green court lines, basketball hoop, and polycarbonate skylight roof",
      id: "Multifunction Sports Hall BINUS@Malang dengan lapangan hijau indoor, ring basket, dan atap skylight",
    },
  },
  {
    id: "skylight",
    src: "/images/hall/skylight-roof.jpg",
    label: { en: "Skylight Roof", id: "Atap Skylight" },
    caption: {
      en: "High-clearance steel truss ceiling with polycarbonate daylight panels and protective netting.",
      id: "Rangka atap baja tinggi dengan panel skylight polikarbonat dan jaring pengaman.",
    },
    alt: {
      en: "Natural daylight filtering through the polycarbonate skylight ceiling and protective netting inside the BINUS@Malang hall",
      id: "Pencahayaan alami dari atap skylight polikarbonat dan jaring pengaman di dalam hall BINUS@Malang",
    },
  },
  {
    id: "goal",
    src: "/images/hall/goal-hoop.jpg",
    label: { en: "Hoop & Goal", id: "Ring & Gawang" },
    caption: {
      en: "Full basketball hoop station and futsal goal framed by the arena perimeter banners.",
      id: "Ring basket standar dan gawang futsal yang terpasang rapi di sisi arena hall.",
    },
    alt: {
      en: "Basketball hoop, futsal goal, and Multifunction Sports Hall wall banner inside BINUS@Malang",
      id: "Ring basket, gawang futsal, dan spanduk Multifunction Sports Hall BINUS@Malang",
    },
  },
];

function suggestedAngle(sport: SportId): HallAngleId {
  if (sport === "futsal") return "goal";
  if (sport === "volleyball") return "skylight";
  return "main";
}

interface HomeHallPhotoShowcaseProps {
  activeSport: SportId;
  formattedDate: string;
  isBookable: boolean;
  totalOpen: number;
  totalSlots: number;
  variant: "desktop-deck" | "mobile-pill";
}

export function HomeHallPhotoShowcase({
  activeSport,
  formattedDate,
  isBookable,
  totalOpen,
  totalSlots,
  variant,
}: HomeHallPhotoShowcaseProps) {
  const { lang } = usePreferences();
  const prefersReduced = useReducedMotion();

  const [open, setOpen] = useState(false);
  const [manualAngle, setManualAngle] = useState<HallAngleId | null>(null);
  const swipeStartXRef = useRef<number | null>(null);

  // Sync the inline deck preview angle when the active sport changes while closed.
  useEffect(() => {
    if (!open) {
      setManualAngle(null);
    }
  }, [activeSport, open]);

  const activeAngle = manualAngle ?? suggestedAngle(activeSport);
  const activeIdx = Math.max(0, HALL_PHOTOS.findIndex((p) => p.id === activeAngle));
  const currentPhoto = HALL_PHOTOS[activeIdx] ?? HALL_PHOTOS[0];
  const stackedPhoto = HALL_PHOTOS[(activeIdx + 1) % HALL_PHOTOS.length];

  function stepAngle(delta: number) {
    const nextIdx = (activeIdx + delta + HALL_PHOTOS.length) % HALL_PHOTOS.length;
    setManualAngle(HALL_PHOTOS[nextIdx].id);
  }

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.stopPropagation();
        setOpen(false);
      } else if (e.key === "ArrowLeft") {
        e.stopPropagation();
        setManualAngle((prev) => {
          const cur = prev ?? suggestedAngle(activeSport);
          const idx = HALL_PHOTOS.findIndex((p) => p.id === cur);
          return HALL_PHOTOS[(idx - 1 + HALL_PHOTOS.length) % HALL_PHOTOS.length].id;
        });
      } else if (e.key === "ArrowRight") {
        e.stopPropagation();
        setManualAngle((prev) => {
          const cur = prev ?? suggestedAngle(activeSport);
          const idx = HALL_PHOTOS.findIndex((p) => p.id === cur);
          return HALL_PHOTOS[(idx + 1) % HALL_PHOTOS.length].id;
        });
      }
    }
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [activeSport, open]);

  function handleStagePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if ((e.target as HTMLElement).closest("button")) return;
    swipeStartXRef.current = e.clientX;
  }

  function handleStagePointerUp(e: React.PointerEvent<HTMLDivElement>) {
    if (swipeStartXRef.current === null) return;
    const dx = e.clientX - swipeStartXRef.current;
    swipeStartXRef.current = null;
    if (Math.abs(dx) > 44) {
      stepAngle(dx < 0 ? 1 : -1);
    }
  }

  return (
    <>
      {variant === "desktop-deck" ? (
        <div className="group relative w-[236px]">
          {/* Layered secondary real hall photo card at warm architectural offset */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 translate-x-1.5 translate-y-1 rotate-2 overflow-hidden rounded-2xl border border-[#F5E6C8]/25 bg-[#081322] opacity-65 transition-transform duration-300 group-hover:translate-x-2.5 group-hover:rotate-3"
          >
            <img
              src={stackedPhoto.src}
              alt=""
              className="h-full w-full object-cover opacity-75"
            />
          </div>

          {/* Foreground warm contact-sheet card trigger */}
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label={
              lang === "id"
                ? `Lihat foto ${currentPhoto.label.id} di galeri hall`
                : `Open ${currentPhoto.label.en} hall photo gallery`
            }
            className="relative block w-full cursor-pointer overflow-hidden rounded-2xl border border-[#F5E6C8]/30 bg-[#0B1726]/88 p-1.5 text-left shadow-[0_18px_42px_rgb(3_10_20/0.55)] backdrop-blur-md transition-all hover:-translate-y-0.5 hover:border-[#F3A823]/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F3A823]"
          >
            <div className="relative aspect-[16/10] w-full overflow-hidden rounded-xl bg-[#081322]">
              <AnimatePresence mode="wait">
                <motion.img
                  key={currentPhoto.id}
                  src={currentPhoto.src}
                  alt={currentPhoto.alt[lang]}
                  initial={prefersReduced ? { opacity: 1 } : { opacity: 0.35, scale: 1.04 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={prefersReduced ? undefined : { opacity: 0.35 }}
                  transition={{ duration: prefersReduced ? 0.01 : 0.28, ease: [0.22, 1, 0.36, 1] }}
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
              </AnimatePresence>

              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#081322]/90 via-[#081322]/22 to-transparent"
              />

              <span className="absolute left-2 top-2 rounded-full border border-[#F5E6C8]/25 bg-[#081322]/78 px-2 py-0.5 text-[10px] font-bold tabular-nums text-[#FAF5E8] backdrop-blur-sm">
                <span className="text-[#F3A823]">{String(activeIdx + 1).padStart(2, "0")}</span>
                {" / "}
                {String(HALL_PHOTOS.length).padStart(2, "0")}
              </span>

              <span
                aria-hidden="true"
                className="absolute right-2 top-2 inline-flex h-6 w-6 items-center justify-center rounded-full border border-[#F5E6C8]/25 bg-[#081322]/78 text-[#FAF5E8] backdrop-blur-sm transition-colors group-hover:border-[#F3A823] group-hover:text-[#F3A823]"
              >
                <Maximize2 className="h-3 w-3" />
              </span>

              <div className="absolute inset-x-2.5 bottom-2 flex items-end justify-between gap-2">
                <div>
                  <p className="text-[11px] font-extrabold uppercase tracking-[0.06em] text-[#F3A823]">
                    {currentPhoto.label[lang]}
                  </p>
                  <p className="text-[11px] font-semibold text-[#FAF5E8]/90">
                    {lang === "id" ? "Lihat foto hall" : "View hall"}
                  </p>
                </div>
              </div>
            </div>
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={lang === "id" ? "Buka galeri foto hall" : "Open hall photo gallery"}
          className="inline-flex min-h-[50px] shrink-0 cursor-pointer items-center gap-2 rounded-full border border-[#F5E6C8]/30 bg-[#0B1726]/88 pl-1.5 pr-3.5 text-xs font-bold text-[#FAF5E8] backdrop-blur-md transition-colors hover:border-[#F3A823] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F3A823]"
        >
          <img
            src={currentPhoto.src}
            alt=""
            aria-hidden="true"
            className="h-9 w-12 rounded-full object-cover"
          />
          <span>{lang === "id" ? "Hall" : "Arena"}</span>
          <Maximize2 className="h-3.5 w-3.5 text-[#F3A823]" aria-hidden="true" />
        </button>
      )}

      {/* Warm Editorial Lightbox Gallery Modal portaled cleanly above fixed navbars */}
      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {open && (
              <motion.div
                key="hall-lightbox-backdrop"
                role="dialog"
                aria-modal="true"
                aria-label={
                  lang === "id"
                    ? "Galeri foto Multifunction Sports Hall BINUS@Malang"
                    : "BINUS@Malang Multifunction Sports Hall Photo Gallery"
                }
                initial={prefersReduced ? { opacity: 1 } : { opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: prefersReduced ? 0.01 : 0.22 }}
                onClick={(e) => {
                  if (e.target === e.currentTarget) setOpen(false);
                }}
                className="fixed inset-0 z-[80] flex items-center justify-center bg-[#07111E]/88 p-4 backdrop-blur-xl sm:p-8"
              >
                <motion.div
                  initial={prefersReduced ? { opacity: 1 } : { opacity: 0, scale: 0.96, y: 12 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: 8 }}
                  transition={{ duration: prefersReduced ? 0.01 : 0.28, ease: [0.22, 1, 0.36, 1] }}
                  onClick={(e) => e.stopPropagation()}
                  className="w-full max-w-4xl overflow-hidden rounded-[28px] border border-[#F5E6C8]/25 bg-[#FAF5E8] text-[#101A29] shadow-2xl dark:bg-[#0D1B2E] dark:text-[#F5F2EB]"
                >
                  {/* Modal Header */}
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2D9C8] px-4 py-3 sm:px-6 sm:py-4 dark:border-white/12">
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#005F92] dark:text-[#66C2EC]">
                        INSIDE THE ARENA · BINUS@MALANG
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <div
                        role="tablist"
                        aria-label={lang === "id" ? "Sudut foto hall" : "Hall photo angles"}
                        className="hidden items-center gap-1 rounded-xl border border-[#E2D9C8] bg-[#F1E9D8] p-1 sm:flex dark:border-white/12 dark:bg-[#081424]"
                      >
                        {HALL_PHOTOS.map((photo) => {
                          const selected = photo.id === currentPhoto.id;
                          return (
                            <button
                              key={photo.id}
                              type="button"
                              role="tab"
                              aria-selected={selected}
                              onClick={() => setManualAngle(photo.id)}
                              className={`relative min-h-[44px] cursor-pointer rounded-lg px-3 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#005F92] ${
                                selected
                                  ? "text-white dark:text-[#101A29]"
                                  : "text-[#334155] hover:text-[#101A29] dark:text-slate-300 dark:hover:text-white"
                              }`}
                            >
                              {selected && (
                                <motion.span
                                  layoutId="home-lightbox-angle-pill"
                                  transition={
                                    prefersReduced
                                      ? { duration: 0.01 }
                                      : { type: "spring", stiffness: 380, damping: 30 }
                                  }
                                  className="absolute inset-0 rounded-lg bg-[#005F92] dark:bg-[#F3A823]"
                                  aria-hidden="true"
                                />
                              )}
                              <span className="relative z-10">{photo.label[lang]}</span>
                            </button>
                          );
                        })}
                      </div>

                      <button
                        type="button"
                        onClick={() => setOpen(false)}
                        aria-label={lang === "id" ? "Tutup galeri" : "Close gallery"}
                        className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-[#DFD7C8] bg-white text-[#101A29] transition-colors hover:border-[#005F92] hover:bg-[#F1E9D8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#005F92] dark:border-white/15 dark:bg-[#081424] dark:text-white dark:hover:border-[#F3A823]"
                      >
                        <X className="h-5 w-5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  {/* Swipeable Main Photo Stage */}
                  <div
                    onPointerDown={handleStagePointerDown}
                    onPointerUp={handleStagePointerUp}
                    onPointerLeave={() => {
                      swipeStartXRef.current = null;
                    }}
                    className="relative aspect-[16/10] w-full cursor-grab touch-pan-y select-none overflow-hidden bg-[#081322] active:cursor-grabbing"
                  >
                    <AnimatePresence mode="wait">
                      <motion.div
                        key={currentPhoto.id}
                        initial={
                          prefersReduced
                            ? { opacity: 0 }
                            : { clipPath: "inset(0 0 0 100%)", scale: 1.04, opacity: 0.85 }
                        }
                        animate={
                          prefersReduced
                            ? { opacity: 1 }
                            : { clipPath: "inset(0 0 0 0%)", scale: 1, opacity: 1 }
                        }
                        exit={
                          prefersReduced
                            ? { opacity: 0 }
                            : { clipPath: "inset(0 100% 0 0)", scale: 0.98, opacity: 0.7 }
                        }
                        transition={{ duration: prefersReduced ? 0.01 : 0.42, ease: [0.22, 1, 0.36, 1] }}
                        className="absolute inset-0"
                      >
                        <img
                          src={currentPhoto.src}
                          alt={currentPhoto.alt[lang]}
                          draggable={false}
                          className="h-full w-full object-cover object-center"
                        />
                      </motion.div>
                    </AnimatePresence>

                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-1/2 bg-gradient-to-t from-[#081526]/92 via-[#081526]/38 to-transparent"
                    />

                    <div className="pointer-events-none absolute left-4 top-4 z-20 inline-flex items-center gap-2 rounded-full border border-[#F5E6C8]/25 bg-[#06182E]/82 px-3 py-1 text-xs font-bold tabular-nums text-white backdrop-blur-md">
                      <span className="text-[#F3A823]">{String(activeIdx + 1).padStart(2, "0")}</span>
                      <span className="text-white/40">/</span>
                      <span>{String(HALL_PHOTOS.length).padStart(2, "0")}</span>
                    </div>

                    <div className="pointer-events-none absolute inset-x-3 top-1/2 z-20 flex -translate-y-1/2 items-center justify-between sm:inset-x-5">
                      <button
                        type="button"
                        onClick={() => stepAngle(-1)}
                        aria-label={lang === "id" ? "Foto sebelumnya" : "Previous hall photo"}
                        className="pointer-events-auto inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-[#F5E6C8]/30 bg-[#06182E]/82 text-white backdrop-blur-md transition-all hover:scale-105 hover:border-[#F3A823] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F3A823]"
                      >
                        <ChevronLeft className="h-5 w-5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => stepAngle(1)}
                        aria-label={lang === "id" ? "Foto berikutnya" : "Next hall photo"}
                        className="pointer-events-auto inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-[#F5E6C8]/30 bg-[#06182E]/82 text-white backdrop-blur-md transition-all hover:scale-105 hover:border-[#F3A823] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F3A823]"
                      >
                        <ChevronRight className="h-5 w-5" aria-hidden="true" />
                      </button>
                    </div>

                    <div className="pointer-events-none absolute inset-x-4 bottom-4 z-20 sm:inset-x-6 sm:bottom-5">
                      <p className="text-xs font-extrabold uppercase tracking-[0.08em] text-[#F3A823] sm:text-sm">
                        {currentPhoto.label[lang]}
                      </p>
                      <p className="mt-1 max-w-2xl text-xs font-medium leading-relaxed text-slate-100 sm:text-sm">
                        {currentPhoto.caption[lang]}
                      </p>
                    </div>
                  </div>

                  {/* Modal Footer: Miniature Thumbnail Strip + Real Hall Summary */}
                  <div className="flex flex-col gap-4 border-t border-[#E2D9C8] bg-[#F1E9D8] px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-6 dark:border-white/12 dark:bg-[#091525]">
                    <div className="flex items-center gap-2.5 overflow-x-auto">
                      {HALL_PHOTOS.map((photo) => {
                        const selected = photo.id === currentPhoto.id;
                        return (
                          <button
                            key={photo.id}
                            type="button"
                            onClick={() => setManualAngle(photo.id)}
                            className={`relative h-12 w-20 shrink-0 cursor-pointer overflow-hidden rounded-xl border-2 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#005F92] ${
                              selected
                                ? "border-[#005F92] dark:border-[#F3A823]"
                                : "border-transparent opacity-70 hover:opacity-100"
                            }`}
                            aria-label={photo.label[lang]}
                          >
                            <img src={photo.src} alt="" className="h-full w-full object-cover" />
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-semibold text-[#334155] dark:text-slate-300">
                      <span className="inline-flex items-center gap-1.5">
                        <CalendarCheck2 className="h-4 w-4 text-[#005F92] dark:text-[#F3A823]" aria-hidden="true" />
                        <span className="tabular-nums">
                          {formattedDate} ·{" "}
                          {!isBookable
                            ? lang === "id"
                              ? "Tutup"
                              : "Closed"
                            : lang === "id"
                              ? `${totalOpen} / ${totalSlots} buka`
                              : `${totalOpen} of ${totalSlots} open`}
                        </span>
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Clock3 className="h-4 w-4 text-[#005F92] dark:text-[#F3A823]" aria-hidden="true" />
                        <span>06:00 - 19:00 WIB</span>
                      </span>
                    </div>
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </>
  );
}
