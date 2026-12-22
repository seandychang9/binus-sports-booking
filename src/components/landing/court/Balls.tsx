"use client";

import { useEffect } from "react";
import { useBallIcon } from "./ballIcons";
import { ensureBallIconsLoaded } from "./scene/models";
import type { SportId } from "./sports";

function Shade({ id }: { id: string }) {
  return (
    <defs>
      <radialGradient id={`${id}-hi`} cx="35%" cy="30%" r="70%">
        <stop offset="0" stopColor="#fff" stopOpacity="0.55" />
        <stop offset="0.45" stopColor="#fff" stopOpacity="0" />
        <stop offset="1" stopColor="#000" stopOpacity="0.45" />
      </radialGradient>
    </defs>
  );
}

function Basketball() {
  return (
    <svg viewBox="0 0 100 100" className="h-full w-full">
      <Shade id="bb" />
      <circle cx="50" cy="50" r="48" fill="#e2701a" />
      <g fill="none" stroke="#2a1608" strokeWidth="2.6">
        <circle cx="50" cy="50" r="48" />
        <line x1="2" y1="50" x2="98" y2="50" />
        <line x1="50" y1="2" x2="50" y2="98" />
        <path d="M17 14 C 36 32, 36 68, 17 86" />
        <path d="M83 14 C 64 32, 64 68, 83 86" />
      </g>
      <circle cx="50" cy="50" r="48" fill="url(#bb-hi)" />
    </svg>
  );
}

function FutsalBall() {
  const pent = (cx: number, cy: number, r: number, rot: number) =>
    Array.from({ length: 5 }, (_, i) => {
      const a = ((i * 72 + rot - 90) * Math.PI) / 180;
      return `${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`;
    }).join(" ");
  const outer = [0, 72, 144, 216, 288].map((deg) => {
    const a = ((deg - 90) * Math.PI) / 180;
    return { x: 50 + 40 * Math.cos(a), y: 50 + 40 * Math.sin(a), deg };
  });
  return (
    <svg viewBox="0 0 100 100" className="h-full w-full">
      <Shade id="fs" />
      <clipPath id="fs-clip">
        <circle cx="50" cy="50" r="48" />
      </clipPath>
      <circle cx="50" cy="50" r="48" fill="#f7f7f5" />
      <g clipPath="url(#fs-clip)" fill="#1c1c1c">
        <polygon points={pent(50, 50, 15, 0)} />
        {outer.map((p) => (
          <polygon key={p.deg} points={pent(p.x, p.y, 13, p.deg + 36)} />
        ))}
      </g>
      <g clipPath="url(#fs-clip)" stroke="#1c1c1c" strokeWidth="1.6">
        {outer.map((p) => {
          const a = ((p.deg - 90) * Math.PI) / 180;
          return <line key={p.deg} x1={50 + 15 * Math.cos(a)} y1={50 + 15 * Math.sin(a)} x2={p.x} y2={p.y} />;
        })}
      </g>
      <circle cx="50" cy="50" r="48" fill="url(#fs-hi)" />
      <circle cx="50" cy="50" r="48" fill="none" stroke="#0003" strokeWidth="1.5" />
    </svg>
  );
}

function Volleyball() {
  return (
    <svg viewBox="0 0 100 100" className="h-full w-full">
      <Shade id="vb" />
      <clipPath id="vb-clip">
        <circle cx="50" cy="50" r="48" />
      </clipPath>
      <circle cx="50" cy="50" r="48" fill="#f6f3ea" />
      <g clipPath="url(#vb-clip)">
        <path d="M50 50 C 30 30, 28 10, 40 -2 L 110 -2 L 110 30 C 90 26, 66 34, 50 50 Z" fill="#f2c230" />
        <path d="M50 50 C 72 56, 86 74, 84 100 L 2 102 L 2 86 C 22 84, 40 70, 50 50 Z" fill="#1f5fb3" />
      </g>
      <g fill="none" stroke="#7a6e55" strokeWidth="1.6" clipPath="url(#vb-clip)">
        <path d="M50 50 C 30 30, 28 10, 40 -2" />
        <path d="M50 50 C 66 34, 90 26, 110 30" />
        <path d="M50 50 C 72 56, 86 74, 84 100" />
        <path d="M50 50 C 40 70, 22 84, 2 86" />
        <path d="M50 50 C 30 56, 14 50, -2 40" />
      </g>
      <circle cx="50" cy="50" r="48" fill="url(#vb-hi)" />
    </svg>
  );
}

function Shuttlecock() {
  return (
    <svg viewBox="0 0 100 100" className="h-full w-full">
      <path
        d="M 18 16 Q 22 9 29 12 Q 35 6 43 10 Q 50 4 57 10 Q 65 6 71 12 Q 78 9 82 16 L 65 65 L 35 65 Z"
        fill="#0F172A"
        stroke="#0F172A"
        strokeWidth="4.2"
        strokeLinejoin="round"
      />
      <path
        d="M 21 17 Q 25 11 31 14 Q 37 8 44 12 Q 50 7 56 12 Q 63 8 69 14 Q 75 11 79 17 L 70 48 Q 50 54 30 48 Z"
        fill="#FFFFFF"
      />
      <g stroke="#0F172A" strokeWidth="1.35" fill="none" opacity="0.85">
        <path d="M 30 14 L 38 49" />
        <path d="M 40 11 L 44 50" />
        <path d="M 50 9 L 50 51" />
        <path d="M 60 11 L 56 50" />
        <path d="M 70 14 L 62 49" />
      </g>
      <g stroke="#FFFFFF" strokeWidth="2.8" strokeLinecap="round">
        <line x1="34" y1="45" x2="39" y2="65" />
        <line x1="42" y1="46" x2="44" y2="65" />
        <line x1="50" y1="47" x2="50" y2="65" />
        <line x1="58" y1="46" x2="56" y2="65" />
        <line x1="66" y1="45" x2="61" y2="65" />
      </g>
      <path d="M 33 56 Q 50 59.5 67 56" fill="none" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" />
      <path
        d="M 35 64 Q 50 67.5 65 64 L 66 72 Q 50 75 34 72 Z"
        fill="#DC2626"
        stroke="#0F172A"
        strokeWidth="3.4"
        strokeLinejoin="round"
      />
      <path
        d="M 35 72 Q 50 75 65 72 L 65 76 Q 65 93 50 93 Q 35 93 35 76 Z"
        fill="#F8FAFC"
        stroke="#0F172A"
        strokeWidth="4"
        strokeLinejoin="round"
      />
      <path d="M 39 75 Q 39 87 48 89" fill="none" stroke="#0F172A" strokeWidth="1.8" strokeLinecap="round" opacity="0.65" />
    </svg>
  );
}

interface BallProps {
  sport: SportId;
  spin?: "idle" | "hover" | "always";
}

export function Ball({ sport, spin = "idle" }: BallProps) {
  const baked = useBallIcon(sport);

  useEffect(() => {
    ensureBallIconsLoaded();
  }, []);

  const spinClass =
    spin === "always" ? "ball-spin-always" : spin === "hover" ? "ball-spin-hover" : "";

  if (baked) {
    return (
      <div className="relative h-full w-full overflow-hidden">
        <img
          src={spin === "idle" ? baked.still : baked.sprite}
          alt=""
          aria-hidden="true"
          draggable={false}
          style={spin === "idle" ? undefined : { width: `${baked.frames * 100}%`, maxWidth: "none" }}
          className={`h-full ${spin === "idle" ? "w-full object-contain" : `object-fill ${spinClass}`}`}
        />
      </div>
    );
  }

  return (
    <div className="relative h-full w-full">
      {sport === "basketball" && <Basketball />}
      {sport === "futsal" && <FutsalBall />}
      {sport === "volleyball" && <Volleyball />}
      {sport === "badminton" && <Shuttlecock />}
    </div>
  );
}
