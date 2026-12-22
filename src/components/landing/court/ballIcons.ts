"use client";

import { useSyncExternalStore } from "react";
import type { SportId } from "./sports";

export interface BallIconAsset {
  still: string;
  sprite: string;
  frames: number;
}

// Reactive cache of studio-rendered 3D ball icons and 16-frame horizontal turntable sprite strips.
// Falls back to null before the 3D models finish streaming so components render an instant fallback.
const icons: Partial<Record<SportId, BallIconAsset>> = {};
const listeners = new Set<() => void>();

export function setBallIcons(next: Partial<Record<SportId, BallIconAsset>>) {
  let changed = false;
  for (const [k, v] of Object.entries(next) as [SportId, BallIconAsset | undefined][]) {
    if (v && icons[k] !== v) {
      icons[k] = v;
      changed = true;
    }
  }
  if (changed) {
    listeners.forEach((fn) => fn());
  }
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function useBallIcon(sport: SportId): BallIconAsset | null {
  return useSyncExternalStore(
    subscribe,
    () => icons[sport] ?? null,
    () => null
  );
}
