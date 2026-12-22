"use client";

import { useEffect, useRef } from "react";
import type { SportId } from "../sports";
import { CourtEngine } from "./engine";
import { loadCourtModels } from "./models";

interface CourtSceneProps {
  active: SportId | null;
  preview: SportId | null;
  inSchedule?: boolean;
  /** Increments on every choice; each change throws a new ball. */
  throwCount: number;
  onStatus: (status: "ready" | "failed") => void;
  onBallZoom?: () => void;
}

// Mounts the three.js court. Loaded with next/dynamic (ssr: false) so three.js stays out of
// every other page's bundle and never runs on the server.
export default function CourtScene({ active, preview, inSchedule = false, throwCount, onStatus, onBallZoom }: CourtSceneProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<CourtEngine | null>(null);
  const statusRef = useRef(onStatus);
  const zoomRef = useRef(onBallZoom);
  const inScheduleRef = useRef(inSchedule);
  useEffect(() => {
    statusRef.current = onStatus;
    zoomRef.current = onBallZoom;
    inScheduleRef.current = inSchedule;
  });

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let engine: CourtEngine;
    try {
      engine = new CourtEngine(
        host,
        window.matchMedia("(prefers-reduced-motion: reduce)").matches,
        () => zoomRef.current?.()
      );
    } catch (error) {
      console.error("3D court unavailable, using the flat version", error);
      statusRef.current("failed");
      return;
    }
    engineRef.current = engine;
    engine.setScheduleMode(Boolean(inScheduleRef.current));
    statusRef.current("ready");

    // Blender models stream in after first paint; the code-built set shows until they arrive.
    let cancelled = false;
    loadCourtModels()
      .then((models) => {
        if (!cancelled) engine.setModels(models);
      })
      .catch((error) => console.error("Court models failed to load, keeping built-in shapes", error));

    // Only render while the hero is on screen.
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) engine.start();
      else engine.stop();
    });
    observer.observe(host);
    const resize = new ResizeObserver(() => engine.resize());
    resize.observe(host);

    return () => {
      cancelled = true;
      observer.disconnect();
      resize.disconnect();
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    engineRef.current?.setSelection(active, preview);
  }, [active, preview]);

  useEffect(() => {
    engineRef.current?.setScheduleMode(Boolean(inSchedule));
  }, [inSchedule]);

  useEffect(() => {
    if (throwCount > 0) engineRef.current?.throwBall();
  }, [throwCount]);

  return <div ref={hostRef} className="absolute inset-0" aria-hidden="true" />;
}
