"use client";

import { useEffect, useRef, useState, type MutableRefObject } from "react";
import * as THREE from "three";
import { createBallObject, disposeObject } from "@/components/landing/court/scene/balls3d";
import { getCachedBallModels, loadBallModels, type BallModels } from "@/components/landing/court/scene/models";
import type { SportId } from "@/components/landing/court/sports";
import type { TransitionRect } from "@/components/providers/PageTransitionProvider";

export const HOME_SPORT_ORDER: SportId[] = ["basketball", "futsal", "volleyball", "badminton"];

const STUDIO_NORMALIZE: Record<SportId, number> = {
  basketball: 1.0,
  futsal: 1.15,
  volleyball: 1.1,
  badminton: 1.05,
};

const SPORT_ACCENT_COLOR: Record<SportId, number> = {
  basketball: 0xf6b94c,
  futsal: 0x6ec6f5,
  volleyball: 0xf7cf6e,
  badminton: 0x7dd3fc,
};

function createArenaRingTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const c = size / 2;

  ctx.clearRect(0, 0, size, size);

  const innerGlow = ctx.createRadialGradient(c, c, 12, c, c, 185);
  innerGlow.addColorStop(0, "rgba(255, 255, 255, 0.24)");
  innerGlow.addColorStop(0.55, "rgba(255, 255, 255, 0.08)");
  innerGlow.addColorStop(1, "rgba(255, 255, 255, 0)");
  ctx.fillStyle = innerGlow;
  ctx.beginPath();
  ctx.arc(c, c, 185, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = "rgba(255, 255, 255, 0.52)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(c, c, 214, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = "rgba(255, 255, 255, 0.92)";
  ctx.lineWidth = 6.5;
  ctx.lineCap = "round";
  const segments = 6;
  const step = (Math.PI * 2) / segments;
  for (let i = 0; i < segments; i++) {
    const start = i * step + 0.14;
    const end = (i + 1) * step - 0.14;
    ctx.beginPath();
    ctx.arc(c, c, 190, start, end);
    ctx.stroke();
  }

  ctx.strokeStyle = "rgba(255, 255, 255, 0.45)";
  ctx.lineWidth = 2.5;
  ctx.setLineDash([8, 12]);
  ctx.beginPath();
  ctx.arc(c, c, 152, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createShockwaveTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const c = size / 2;

  ctx.clearRect(0, 0, size, size);
  const grad = ctx.createRadialGradient(c, c, 64, c, c, 124);
  grad.addColorStop(0, "rgba(255, 255, 255, 0)");
  grad.addColorStop(0.55, "rgba(255, 255, 255, 0.3)");
  grad.addColorStop(0.84, "rgba(255, 255, 255, 0.92)");
  grad.addColorStop(1, "rgba(255, 255, 255, 0)");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(c, c, 124, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPlinthShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, 4, half, half, half);
  grad.addColorStop(0, "rgba(2, 10, 20, 0.72)");
  grad.addColorStop(0.54, "rgba(2, 10, 20, 0.34)");
  grad.addColorStop(1, "rgba(2, 10, 20, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface HomeStage3DProps {
  activeSport: SportId;
  /** Live normalized horizontal slide offset (-1..1; positive drags right to previous sport). */
  dragProgress: number;
  ballPressed?: boolean;
  exiting?: boolean;
  hiddenSport?: SportId | null;
  rectGetterRef?: MutableRefObject<(() => TransitionRect | null) | null>;
  onReady?: () => void;
}

interface SlotNode {
  sport: SportId;
  ballPivot: THREE.Group;
  curPos: THREE.Vector3;
  curScale: number;
  spinOffset: number;
  spinVelocity: number;
  hopProgress: number;
}

export default function HomeStage3D({
  activeSport,
  dragProgress,
  ballPressed = false,
  exiting = false,
  hiddenSport = null,
  rectGetterRef,
  onReady,
}: HomeStage3DProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [modelsReady, setModelsReady] = useState(() => getCachedBallModels() !== null);

  const activeSportRef = useRef(activeSport);
  const dragProgressRef = useRef(dragProgress);
  const ballPressedRef = useRef(ballPressed);
  const exitingRef = useRef(exiting);
  const hiddenSportRef = useRef(hiddenSport);
  const rectGetterPropRef = useRef(rectGetterRef);
  const readyCbRef = useRef(onReady);
  const prevSportRef = useRef(activeSport);
  const pendingSwitchRef = useRef<{ sport: SportId; dir: number } | null>(null);

  useEffect(() => {
    if (prevSportRef.current !== activeSport) {
      const prevIdx = HOME_SPORT_ORDER.indexOf(prevSportRef.current);
      const nextIdx = HOME_SPORT_ORDER.indexOf(activeSport);
      const dir = nextIdx >= prevIdx ? 1 : -1;
      prevSportRef.current = activeSport;
      pendingSwitchRef.current = { sport: activeSport, dir };
    }
    activeSportRef.current = activeSport;
    dragProgressRef.current = dragProgress;
    ballPressedRef.current = ballPressed;
    exitingRef.current = exiting;
    hiddenSportRef.current = hiddenSport;
    rectGetterPropRef.current = rectGetterRef;
    readyCbRef.current = onReady;
  });

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: "high-performance" });
    } catch (err) {
      console.error("Home 3D studio unavailable:", err);
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.16;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.style.display = "block";
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 30);
    camera.position.set(0, 0.38, 4.5);
    camera.lookAt(0, -0.04, 0);

    // Arena key + warm champagne fill + cool floor bounce
    scene.add(new THREE.HemisphereLight(0xf6f9ff, 0x0a2744, 1.85));
    const keyLight = new THREE.DirectionalLight(0xfff3db, 2.35);
    keyLight.position.set(3.2, 4.8, 4.4);
    const fillLight = new THREE.DirectionalLight(0xffd9a0, 1.15);
    fillLight.position.set(-3.4, 1.0, 3.0);
    const rimLight = new THREE.DirectionalLight(0x68c6f7, 1.1);
    rimLight.position.set(-2.2, 3.0, -3.6);
    scene.add(keyLight, fillLight, rimLight);

    // Flat XZ holographic arena spotlight floor group (zero vertical podiums)
    const floorGroup = new THREE.Group();
    const shadowTex = createPlinthShadowTexture();
    const ringTex = createArenaRingTexture();
    const rippleTex = createShockwaveTexture();

    const shadowGeo = new THREE.PlaneGeometry(0.76, 0.76);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0,
    });
    const shadowDisc = new THREE.Mesh(shadowGeo, shadowMat);
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.y = 0.004;

    const ringGeo = new THREE.PlaneGeometry(1.42, 1.42);
    const ringMat = new THREE.MeshBasicMaterial({
      map: ringTex,
      color: new THREE.Color(SPORT_ACCENT_COLOR[activeSportRef.current]),
      transparent: true,
      depthWrite: false,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.y = 0.006;

    const rippleGeo = new THREE.PlaneGeometry(1.36, 1.36);
    const rippleMat = new THREE.MeshBasicMaterial({
      map: rippleTex,
      color: new THREE.Color(SPORT_ACCENT_COLOR[activeSportRef.current]),
      transparent: true,
      depthWrite: false,
      opacity: 0,
      blending: THREE.AdditiveBlending,
    });
    const rippleMesh = new THREE.Mesh(rippleGeo, rippleMat);
    rippleMesh.rotation.x = -Math.PI / 2;
    rippleMesh.position.y = 0.008;

    floorGroup.add(shadowDisc, ringMesh, rippleMesh);
    const initialDesktop = (host.clientWidth || 1280) >= 768;
    const initSlideSpan = initialDesktop ? 1.18 : 0.56;
    const initNeighborRatio = initialDesktop ? 0.48 : 0.44;
    const initActiveIdx = HOME_SPORT_ORDER.indexOf(activeSportRef.current);

    shadowMat.opacity = 0.72;
    floorGroup.position.set(0, initialDesktop ? -0.38 : -0.28, 0.25);
    floorGroup.scale.setScalar(initialDesktop ? 1.0 : 0.78);
    floorGroup.visible = true;
    scene.add(floorGroup);

    const syncModels = getCachedBallModels();

    const attachModelToSlot = (slot: SlotNode, models: BallModels) => {
      for (const child of [...slot.ballPivot.children]) {
        slot.ballPivot.remove(child);
        disposeObject(child);
      }
      const src = slot.sport === "badminton" ? models.shuttlecock : models[slot.sport];
      const clone = src.clone(true);
      clone.userData.sportId = slot.sport;
      slot.ballPivot.add(clone);
    };

    const slots: SlotNode[] = HOME_SPORT_ORDER.map((sport, i) => {
      const ballPivot = new THREE.Group();
      if (syncModels) {
        const src = sport === "badminton" ? syncModels.shuttlecock : syncModels[sport];
        const clone = src.clone(true);
        clone.userData.sportId = sport;
        ballPivot.add(clone);
      } else {
        const procedural = createBallObject(sport);
        procedural.userData.sportId = sport;
        ballPivot.add(procedural);
      }

      const norm = STUDIO_NORMALIZE[sport];
      const rel = i - initActiveIdx;
      const absRel = Math.abs(rel);
      const centerY = sport === "badminton" ? 0.08 : initialDesktop ? 0.1 : 0.09;
      const centerScale =
        (sport === "badminton" ? (initialDesktop ? 3.15 : 2.35) : initialDesktop ? 3.45 : 2.55) * norm;

      let initX = rel * initSlideSpan;
      let initY = 0.06;
      let initZ = -1.1;
      let initScale = 0.01;
      if (absRel < 1.65) {
        const t =
          absRel <= 1
            ? THREE.MathUtils.lerp(1, initNeighborRatio, absRel)
            : THREE.MathUtils.lerp(initNeighborRatio, 0.01, (absRel - 1) / 0.65);
        initX = rel * initSlideSpan;
        initY = centerY - Math.min(absRel, 1.4) * 0.04;
        initZ = 0.34 - Math.min(absRel, 1.5) * 0.68;
        initScale = centerScale * t;
      }

      ballPivot.position.set(initX, initY, initZ);
      ballPivot.scale.setScalar(initScale);
      ballPivot.visible = hiddenSportRef.current === sport ? false : initScale > 0.14;
      if (sport === "badminton") {
        ballPivot.rotation.set(0.16, 0.22, -0.12);
      } else {
        ballPivot.rotation.set(0.2, 0.45, 0.12);
      }
      scene.add(ballPivot);

      return {
        sport,
        ballPivot,
        curPos: new THREE.Vector3(initX, initY, initZ),
        curScale: initScale,
        spinOffset: 0,
        spinVelocity: 0,
        hopProgress: 1,
      };
    });

    let cancelled = false;
    if (!syncModels) {
      loadBallModels()
        .then((models: BallModels) => {
          if (cancelled) return;
          for (const slot of slots) {
            attachModelToSlot(slot, models);
          }
          renderer.render(scene, camera);
          setModelsReady(true);
          readyCbRef.current?.();
        })
        .catch((err) => {
          console.warn("Keeping procedural studio balls:", err);
          if (!cancelled) setModelsReady(true);
        });
    } else {
      readyCbRef.current?.();
    }

    let width = host.clientWidth || 1280;
    let height = host.clientHeight || 800;
    const handleResize = () => {
      width = host.clientWidth || 1;
      height = host.clientHeight || 1;
      renderer.setSize(width, height);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    };
    handleResize();
    if (syncModels) {
      renderer.render(scene, camera);
    }
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(host);

    const bbox = new THREE.Box3();
    const projCorner = new THREE.Vector3();
    const registerRectGetter = () => {
      if (!rectGetterPropRef.current) return;
      rectGetterPropRef.current.current = (): TransitionRect | null => {
        const slot = slots.find((s) => s.sport === activeSportRef.current);
        if (!slot) return null;
        const hostRect = host.getBoundingClientRect();
        if (!hostRect.width || !hostRect.height) return null;

        slot.ballPivot.updateWorldMatrix(true, true);
        camera.updateMatrixWorld();
        bbox.setFromObject(slot.ballPivot);
        if (bbox.isEmpty()) return null;

        let minX = Infinity;
        let maxX = -Infinity;
        let minY = Infinity;
        let maxY = -Infinity;
        for (let bx = 0; bx < 2; bx++) {
          for (let by = 0; by < 2; by++) {
            for (let bz = 0; bz < 2; bz++) {
              projCorner
                .set(
                  bx ? bbox.max.x : bbox.min.x,
                  by ? bbox.max.y : bbox.min.y,
                  bz ? bbox.max.z : bbox.min.z
                )
                .project(camera);
              const px = hostRect.left + (projCorner.x * 0.5 + 0.5) * hostRect.width;
              const py = hostRect.top + (-projCorner.y * 0.5 + 0.5) * hostRect.height;
              if (px < minX) minX = px;
              if (px > maxX) maxX = px;
              if (py < minY) minY = py;
              if (py > maxY) maxY = py;
            }
          }
        }

        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const rawSize = Math.max(maxX - minX, maxY - minY);
        const size = Math.max(80, Math.min(Math.min(vw, vh) * 0.7, rawSize));
        const cx = (minX + maxX) / 2;
        const cy = (minY + maxY) / 2;
        return {
          left: cx - size / 2,
          top: cy - size / 2,
          width: size,
          height: size,
        };
      };
    };
    registerRectGetter();

    const pointerNorm = new THREE.Vector2(0, 0);
    const pointerSmooth = new THREE.Vector2(0, 0);

    const onPointerMove = (e: PointerEvent) => {
      const rect = host.getBoundingClientRect();
      if (rect.width && rect.height) {
        pointerNorm.set(((e.clientX - rect.left) / rect.width) * 2 - 1, ((e.clientY - rect.top) / rect.height) * 2 - 1);
      }
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });

    const timer = new THREE.Timer();
    let frameId = 0;
    let running = false;
    let elapsed = 0;
    let floorMix = 1;
    let rippleProgress = 1;
    const accentColorTarget = new THREE.Color(SPORT_ACCENT_COLOR[activeSportRef.current]);
    const neighborColorTemp = new THREE.Color();
    const ringColorCurrent = new THREE.Color(SPORT_ACCENT_COLOR[activeSportRef.current]);

    const animate = (time: number) => {
      frameId = requestAnimationFrame(animate);
      timer.update(time);
      const dt = Math.min(timer.getDelta(), 0.05);
      elapsed += dt;

      if (pendingSwitchRef.current) {
        const { sport, dir } = pendingSwitchRef.current;
        const target = slots.find((s) => s.sport === sport);
        if (target && !reducedMotion) {
          target.spinVelocity = -dir * Math.PI * 2.1;
          target.hopProgress = 0;
          rippleProgress = 0;
        }
        pendingSwitchRef.current = null;
      }

      const curSport = activeSportRef.current;
      const activeIdx = HOME_SPORT_ORDER.indexOf(curSport);
      const liveDrag = dragProgressRef.current;
      const isActivelyDragging = Math.abs(liveDrag) > 0.005;
      const isExiting = exitingRef.current && !reducedMotion;
      const isDesktop = width >= 768;
      const damp = reducedMotion
        ? 1
        : 1 - Math.exp(-(isExiting ? 13 : isActivelyDragging ? 22 : ballPressedRef.current ? 20 : 9) * dt);

      pointerSmooth.lerp(pointerNorm, reducedMotion ? 1 : 1 - Math.exp(-6 * dt));

      // Flat XZ floor spotlight ring + neighbor color blend while sliding
      const targetFloorMix = !isExiting ? 1 : 0;
      floorMix = THREE.MathUtils.lerp(floorMix, targetFloorMix, damp);
      floorGroup.visible = floorMix > 0.02;
      floorGroup.position.set(0, isDesktop ? -0.38 : -0.28, 0.25);
      floorGroup.scale.setScalar(isDesktop ? 1.0 : 0.78);

      accentColorTarget.setHex(SPORT_ACCENT_COLOR[curSport]);
      if (isActivelyDragging) {
        const neighborIdx = THREE.MathUtils.clamp(
          activeIdx + (liveDrag < 0 ? 1 : -1),
          0,
          HOME_SPORT_ORDER.length - 1
        );
        neighborColorTemp.setHex(SPORT_ACCENT_COLOR[HOME_SPORT_ORDER[neighborIdx]]);
        accentColorTarget.lerp(neighborColorTemp, Math.min(Math.abs(liveDrag), 1));
      }
      ringColorCurrent.lerp(accentColorTarget, damp);
      ringMat.color.copy(ringColorCurrent);
      rippleMat.color.copy(ringColorCurrent);

      if (!reducedMotion) {
        ringMesh.rotation.z += dt * 0.2;
      }
      ringMat.opacity = floorMix * 0.88;

      const virtualIdx = activeIdx - liveDrag;
      const slideSpan = isDesktop ? 1.18 : 0.56;
      const neighborRatio = isDesktop ? 0.48 : 0.44;
      let activeHopLift = 0;

      for (let i = 0; i < slots.length; i++) {
        const slot = slots[i];
        const norm = STUDIO_NORMALIZE[slot.sport];
        const offset = i - activeIdx;
        const rel = i - virtualIdx;
        const absRel = Math.abs(rel);
        const isActive = offset === 0;

        const centerY = slot.sport === "badminton" ? 0.08 : isDesktop ? 0.1 : 0.09;
        const centerScale =
          (slot.sport === "badminton" ? (isDesktop ? 3.15 : 2.35) : isDesktop ? 3.45 : 2.55) * norm;

        let targetX = 0;
        let targetY = centerY;
        let targetZ = 0.32;
        let targetScale = 0.01;

        if (isExiting) {
          if (isActive) {
            targetX = 0;
            targetY = centerY;
            targetZ = 0.34;
            targetScale = centerScale;
          } else {
            targetX = rel * slideSpan * 1.4;
            targetY = centerY - 0.05;
            targetZ = -1.1;
            targetScale = 0.01;
          }
        } else if (absRel < 1.65) {
          const t =
            absRel <= 1
              ? THREE.MathUtils.lerp(1, neighborRatio, absRel)
              : THREE.MathUtils.lerp(neighborRatio, 0.01, (absRel - 1) / 0.65);
          targetX = rel * slideSpan;
          targetY = centerY - Math.min(absRel, 1.4) * 0.04;
          targetZ = 0.34 - Math.min(absRel, 1.5) * 0.68;
          targetScale = centerScale * t;
          if (isActive && ballPressedRef.current && !reducedMotion) {
            targetScale *= 0.93;
            targetY -= 0.018;
          }
        } else {
          targetX = rel * slideSpan;
          targetY = 0.06;
          targetZ = -1.1;
          targetScale = 0.01;
        }

        slot.curPos.lerp(new THREE.Vector3(targetX, targetY, targetZ), damp);
        slot.curScale = THREE.MathUtils.lerp(slot.curScale, targetScale, damp);

        // One-shot athletic settle arc & spin
        if (slot.hopProgress < 1) {
          slot.hopProgress = Math.min(1, slot.hopProgress + dt / 0.46);
        }
        const hopLift = reducedMotion ? 0 : Math.sin(slot.hopProgress * Math.PI) * 0.13;
        if (isActive) activeHopLift = hopLift;

        slot.spinOffset += slot.spinVelocity * dt;
        slot.spinVelocity *= Math.exp(-5.4 * dt);

        const floatBob =
          reducedMotion || slot.curScale < 0.14 ? 0 : Math.sin(elapsed * 1.45 + i * 1.3) * 0.02;

        slot.ballPivot.position.set(slot.curPos.x, slot.curPos.y + hopLift + floatBob, slot.curPos.z);
        slot.ballPivot.scale.setScalar(slot.curScale);
        slot.ballPivot.visible =
          (isExiting && isActive) || hiddenSportRef.current === slot.sport
            ? false
            : slot.curScale > 0.14;

        const baseIdleRot = reducedMotion ? 0 : elapsed * (isActive ? 0.26 : 0.14);
        const dragRoll = -liveDrag * 1.4;
        if (slot.sport === "badminton") {
          slot.ballPivot.rotation.set(
            0.16 + (isActive ? pointerSmooth.y * 0.1 : 0),
            0.22 + baseIdleRot + slot.spinOffset + dragRoll + (isActive ? pointerSmooth.x * 0.18 : 0),
            -0.12
          );
        } else {
          slot.ballPivot.rotation.set(
            0.2 + (isActive ? pointerSmooth.y * 0.12 : 0),
            0.45 + baseIdleRot + slot.spinOffset + dragRoll + (isActive ? pointerSmooth.x * 0.22 : 0),
            0.12
          );
        }
      }

      shadowDisc.scale.setScalar(Math.max(0.55, 1 - activeHopLift * 1.6));
      shadowMat.opacity = floorMix * Math.max(0.24, 0.72 - activeHopLift * 1.8);

      if (rippleProgress < 1 && !reducedMotion) {
        rippleProgress = Math.min(1, rippleProgress + dt / 0.52);
        const s = 0.65 + rippleProgress * 1.2;
        rippleMesh.scale.setScalar(s);
        rippleMat.opacity = floorMix * Math.pow(1 - rippleProgress, 2) * 0.65;
        rippleMesh.visible = true;
      } else {
        rippleMesh.visible = false;
        rippleMat.opacity = 0;
      }

      if (isExiting && floorMix < 0.03) {
        // Freeze WebGL rendering once exit fade completes so Framer Motion gets 100% of the main thread.
        return;
      }

      renderer.render(scene, camera);
    };

    const startLoop = () => {
      if (running) return;
      running = true;
      timer.reset();
      frameId = requestAnimationFrame(animate);
    };
    const stopLoop = () => {
      running = false;
      cancelAnimationFrame(frameId);
    };

    const io = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) startLoop();
      else stopLoop();
    });
    io.observe(host);
    startLoop();

    return () => {
      cancelled = true;
      if (rectGetterPropRef.current) {
        rectGetterPropRef.current.current = null;
      }
      stopLoop();
      io.disconnect();
      resizeObserver.disconnect();
      window.removeEventListener("pointermove", onPointerMove);
      for (const s of slots) {
        disposeObject(s.ballPivot);
      }
      shadowGeo.dispose();
      shadowMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      rippleGeo.dispose();
      rippleMat.dispose();
      shadowTex.dispose();
      ringTex.dispose();
      rippleTex.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  return (
    <div
      ref={hostRef}
      className={`pointer-events-none h-full w-full select-none transition-opacity duration-300 ease-out ${
        modelsReady ? "opacity-100" : "opacity-0"
      }`}
      aria-hidden="true"
    />
  );
}
