"use client";

import { CourtHero } from "./court/CourtHero";
import { LandingNav } from "./LandingNav";

export function LandingPage() {
  return (
    <div className="h-screen overflow-hidden">
      <LandingNav />
      <main className="h-full">
        <CourtHero />
      </main>
    </div>
  );
}
