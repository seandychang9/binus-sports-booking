"use client";

import { useState } from "react";
import { usePageTransition } from "@/components/providers/PageTransitionProvider";

/** Calls the existing logout route and plays the inverse Login choreography back to /login. */
export function useSignOut() {
  const { startSignOutTransition } = usePageTransition();
  const [signingOut, setSigningOut] = useState(false);

  async function signOut() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await startSignOutTransition(async () => {
        await fetch("/api/auth/logout", { method: "POST" });
      });
    } catch (error) {
      console.error("Sign-out request failed", error);
      setSigningOut(false);
    }
  }

  return { signOut, signingOut };
}
