"use client";

import { COURT_LINES, PLAN_H, PLAN_W } from "./geometry";
import { SPORT_COLOR, type SportId } from "./sports";

// SVG floor, used when WebGL is unavailable or the 3D scene is still loading.
// Same markings as the 3D floor (geometry.ts). The active sport draws itself in
// (pathLength 1 + dashoffset); the rest fade back.

interface CourtFloorProps {
  active: SportId | null;
  preview: SportId | null;
}

export function lineState(sport: SportId, active: SportId | null, preview: SportId | null) {
  if (active === sport) return "on";
  if (preview === sport) return "preview";
  if (active || preview) return "off";
  return "idle";
}

// Futsal first so the smaller courts sit on top, as painted on a real floor.
export const PAINT_ORDER: SportId[] = ["futsal", "basketball", "volleyball", "badminton"];

export function CourtFloor({ active, preview }: CourtFloorProps) {
  return (
    <svg viewBox={`0 0 ${PLAN_W} ${PLAN_H}`} className="h-full w-full" aria-hidden="true">
      <defs>
        <pattern id="planks" width="1000" height="22" patternUnits="userSpaceOnUse">
          <rect width="1000" height="22" fill="#0b3d66" />
          <line x1="0" y1="21.5" x2="1000" y2="21.5" stroke="#062a49" strokeOpacity="0.7" />
          <line x1="180" y1="0" x2="180" y2="22" stroke="#062a49" strokeOpacity="0.5" />
          <line x1="610" y1="0" x2="610" y2="22" stroke="#062a49" strokeOpacity="0.5" />
        </pattern>
        <radialGradient id="glow" cx="50%" cy="50%" r="60%">
          <stop offset="0" stopColor="#3aa0e6" stopOpacity="0.28" />
          <stop offset="1" stopColor="#3aa0e6" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width={PLAN_W} height={PLAN_H} fill="url(#planks)" />
      <rect width={PLAN_W} height={PLAN_H} fill="url(#glow)" />
      {PAINT_ORDER.map((sport) => {
        const state = lineState(sport, active, preview);
        return (
          <g
            key={sport}
            data-state={state}
            className="court-lines"
            stroke={SPORT_COLOR[sport]}
            fill="none"
            strokeWidth={state === "on" ? 3.2 : 2.2}
            strokeLinecap="round"
          >
            {COURT_LINES[sport].map((d) => (
              <path key={d} d={d} pathLength={1} />
            ))}
          </g>
        );
      })}
    </svg>
  );
}
