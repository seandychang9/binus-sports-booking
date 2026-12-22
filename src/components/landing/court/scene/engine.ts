import * as THREE from "three";
import { GOAL, RING } from "../geometry";
import { createSim, SIM_DT, stepSim, type Sim } from "../physics";
import type { SportId } from "../sports";
import { createBallObject, disposeObject } from "./balls3d";
import { CourtTexture } from "./courtTexture";
import { Goal, Hoop, SportNets } from "./equipment";
import { morphSetter, type CourtModels } from "./models";

interface Pose {
  pos: THREE.Vector3;
  look: THREE.Vector3;
}

const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

// Overview of the whole floor, and court-side chase offsets during live flight.
const OVERVIEW: Pose = { pos: v3(-3, 19, 23), look: v3(1.5, 0, 0) };
const POSES: Record<SportId, Pose> = {
  basketball: { pos: v3(RING.x - 6.2, 3.6, 5.4), look: v3(RING.x - 1.2, 2.2, 0.3) },
  futsal: { pos: v3(GOAL.x - 8.2, 2.7, 6.2), look: v3(GOAL.x - 1.2, 0.7, 0.4) },
  volleyball: { pos: v3(-3.5, 4.6, 11.5), look: v3(1.8, 1.7, -0.4) },
  badminton: { pos: v3(-0.6, 2.4, 5.6), look: v3(2.6, 0.9, -0.2) },
};

// Court-side offset kept safe above the floor and clear of hoop stanchions/goal posts.
const FLIGHT_CAM_OFFSET: Record<SportId, THREE.Vector3> = {
  basketball: v3(-3.8, 1.35, 4.5),
  futsal: v3(-4.6, 1.35, 4.2),
  volleyball: v3(-4.2, 1.65, 5.4),
  badminton: v3(-2.4, 1.05, 3.1),
};

const CAMERA_MOVE_S = 1.1;
const BALL_ZOOM_MOVE_S = 0.75; // Synced to /schedule card entrance (750ms, cubic-bezier(0.22, 1, 0.36, 1))
const SHUTTLE_REST_TILT = THREE.MathUtils.degToRad(35);

// Simulation time (seconds after immediate launch) when each sport's main action finishes and close-up zoom begins.
const ZOOM_TRIGGER_SIM_T: Record<SportId, number> = {
  basketball: 1.55,
  futsal: 0.95,
  volleyball: 1.35,
  badminton: 1.45,
};

// Close-up camera offset relative to the resting/rolling ball so it fills the left-third showcase cleanly.
// Basketball looks slightly inward (-X, -Z) so the hoop stanchion base sits behind the camera rather than in view.
const BALL_ZOOM_OFFSET: Record<SportId, THREE.Vector3> = {
  basketball: v3(0.85, 0.46, 1.58),
  futsal: v3(-1.18, 0.42, 1.32),
  volleyball: v3(-1.24, 0.44, 1.38),
  badminton: v3(-0.76, 0.34, 0.88),
};

const CONTACT_SHADOW_SIZE: Record<SportId, number> = {
  basketball: 0.44,
  futsal: 0.36,
  volleyball: 0.38,
  badminton: 0.38,
};

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/** Matches CSS/Framer Motion `cubic-bezier(0.22, 1, 0.36, 1)` so 3D zoom & DOM reveal lock together. */
function easeEmphasizedOut(t: number): number {
  const x = THREE.MathUtils.clamp(t, 0, 1);
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const cx = 3 * 0.22;
  const bx = 3 * (0.36 - 0.22) - cx;
  const ax = 1 - cx - bx;
  let u = x;
  for (let i = 0; i < 6; i++) {
    const curX = ((ax * u + bx) * u + cx) * u;
    const dx = (3 * ax * u + 2 * bx) * u + cx;
    if (Math.abs(dx) < 1e-6) break;
    u -= (curX - x) / dx;
  }
  const cy = 3 * 1;
  const by = 3 * (1 - 1) - cy;
  const ay = 1 - cy - by;
  return ((ay * u + by) * u + cy) * u;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, 4, half, half, half);
  grad.addColorStop(0, "rgba(2, 14, 30, 0.78)");
  grad.addColorStop(0.42, "rgba(2, 14, 30, 0.42)");
  grad.addColorStop(0.76, "rgba(2, 14, 30, 0.14)");
  grad.addColorStop(1, "rgba(2, 14, 30, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class CourtEngine {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(34, 1, 0.05, 200);
  private readonly sun = new THREE.DirectionalLight(0xfff2dc, 2.55);
  private readonly accent = new THREE.PointLight(0xffb44c, 0, 10, 1.5);
  private readonly floor: CourtTexture;
  // Code-built equipment is the fallback until (or unless) the Blender models load.
  private readonly hoops: [Hoop, Hoop];
  private readonly goals: [Goal, Goal];
  private models: CourtModels | null = null;
  private modelHoopPull: (v: number) => void = () => {};
  private modelGoalPull: (v: number) => void = () => {};
  private readonly nets = new SportNets();
  private readonly ballCache = new Map<SportId, THREE.Object3D>();

  private active: SportId | null = null;
  private preview: SportId | null = null;
  private ball: THREE.Object3D | null = null;
  private sim: Sim | null = null;
  private pendingThrow = -1; // seconds until the sim starts, -1 when idle
  private shuttleSettle = 1;
  private shuttleFrom = new THREE.Quaternion();
  private shuttleTo = new THREE.Quaternion();

  private camFrom: Pose = { pos: OVERVIEW.pos.clone(), look: OVERVIEW.look.clone() };
  private camTo: Pose = OVERVIEW;
  private camT = 1;
  private camDuration = CAMERA_MOVE_S;
  private readonly look = OVERVIEW.look.clone();
  private pointer = new THREE.Vector2();
  private pointerSmooth = new THREE.Vector2();

  private zoomingBall = false;
  private zoomNotified = false;
  private inSchedule = false;
  private zoomAnchor = new THREE.Vector3();
  private flightAnchor = new THREE.Vector3();
  private viewBlend = 0; // 0: hero framing (ball right), 1: booking framing (zoomed ball left)
  private viewWidth = 0;
  private viewHeight = 0;
  private onBallZoom?: () => void;
  private readonly contactShadow: THREE.Mesh;
  private readonly contactShadowMat: THREE.MeshBasicMaterial;
  private readonly contactShadowTex: THREE.CanvasTexture;

  private clock = new THREE.Timer();
  private accumulator = 0;
  private frame = 0;
  private running = false;
  private elapsed = 0;

  constructor(
    private readonly host: HTMLElement,
    private readonly reducedMotion: boolean,
    onBallZoom?: () => void
  ) {
    this.onBallZoom = onBallZoom;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.domElement.style.display = "block";
    host.appendChild(this.renderer.domElement);

    this.scene.background = new THREE.Color(0x08355c);
    this.scene.fog = new THREE.Fog(0x08355c, 26, 62);

    this.scene.add(new THREE.HemisphereLight(0xf5f4ec, 0x1b476e, 1.48));
    this.sun.position.set(-6, 16, 8);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.02;
    const sc = this.sun.shadow.camera;
    sc.left = -9;
    sc.right = 9;
    sc.top = 9;
    sc.bottom = -9;
    sc.near = 1;
    sc.far = 45;
    this.scene.add(this.sun, this.sun.target, this.accent);

    this.floor = new CourtTexture();
    this.floor.texture.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    const court = new THREE.Mesh(
      new THREE.PlaneGeometry(40, 22),
      new THREE.MeshStandardMaterial({ map: this.floor.texture, roughness: 0.55, metalness: 0.05 })
    );
    court.rotation.x = -Math.PI / 2;
    court.receiveShadow = true;
    const apron = new THREE.Mesh(
      new THREE.PlaneGeometry(160, 110),
      new THREE.MeshStandardMaterial({ color: 0x0a375f, roughness: 0.9 })
    );
    apron.rotation.x = -Math.PI / 2;
    apron.position.y = -0.003;
    apron.receiveShadow = true;
    this.scene.add(apron, court);

    this.hoops = [new Hoop(1), new Hoop(-1)];
    this.goals = [new Goal(1), new Goal(-1)];
    this.scene.add(this.hoops[0].group, this.hoops[1].group, this.goals[0].group, this.goals[1].group, this.nets.group);

    this.contactShadowTex = createContactShadowTexture();
    this.contactShadowMat = new THREE.MeshBasicMaterial({
      map: this.contactShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0,
    });
    this.contactShadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.contactShadowMat);
    this.contactShadow.rotation.x = -Math.PI / 2;
    this.contactShadow.position.y = 0.006;
    this.contactShadow.renderOrder = 2;
    this.contactShadow.visible = false;
    this.scene.add(this.contactShadow);

    this.camera.position.copy(OVERVIEW.pos);
    this.resize();
    window.addEventListener("resize", this.resize);
    window.addEventListener("pointermove", this.onPointer, { passive: true });
  }

  private onPointer = (e: PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    this.pointer.set((e.clientX / window.innerWidth) * 2 - 1, (e.clientY / window.innerHeight) * 2 - 1);
  };

  setZoomListener(cb?: () => void) {
    this.onBallZoom = cb;
  }

  setScheduleMode(inSchedule: boolean) {
    if (this.inSchedule === inSchedule) return;
    this.inSchedule = inSchedule;
    if (inSchedule && this.active && this.elapsed < 0.2) {
      this.viewBlend = 1;
      this.applyViewOffset();
    }
  }

  private applyViewOffset() {
    const w = this.viewWidth;
    const h = this.viewHeight;
    if (!w || !h) return;
    const b = easeEmphasizedOut(this.viewBlend);
    if (w >= 1024) {
      // b=0 pushes court action right of "PICK YOUR GAME."; b=1 centres the zoomed 3D ball in the open left 33% stage beside /schedule.
      const offsetX = THREE.MathUtils.lerp(-w * 0.17, w * 0.32, b);
      this.camera.setViewOffset(w, h, offsetX, 0, w, h);
    } else if (w >= 768) {
      const offsetX = THREE.MathUtils.lerp(-w * 0.17, w * 0.24, b);
      this.camera.setViewOffset(w, h, offsetX, 0, w, h);
    } else {
      const offsetY = THREE.MathUtils.lerp(h * 0.2, h * 0.26, b);
      this.camera.setViewOffset(w, h, 0, offsetY, w, h);
    }
    this.camera.updateProjectionMatrix();
  }

  resize = () => {
    const w = this.host.clientWidth;
    const h = this.host.clientHeight;
    if (!w || !h) return;
    this.viewWidth = w;
    this.viewHeight = h;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.applyViewOffset();
  };

  setSelection(active: SportId | null, preview: SportId | null) {
    this.preview = preview;
    if (active === this.active) return;
    this.active = active;
    if (!active) {
      this.zoomingBall = false;
      this.zoomNotified = false;
      this.pendingThrow = -1;
      this.sim = null;
      if (this.ball) this.ball.visible = false;
      this.contactShadow.visible = false;
      this.moveCamera(OVERVIEW, CAMERA_MOVE_S);
      return;
    }
    this.zoomingBall = false;
    this.zoomNotified = false;
    this.moveCamera(POSES[active], CAMERA_MOVE_S);
  }

  /** Start a new throw immediately and track the ball cleanly in real time. */
  throwBall() {
    if (!this.active) return;
    if (this.ball) this.scene.remove(this.ball);
    this.sim = null;
    this.pendingThrow = -1;
    this.zoomingBall = false;
    this.zoomNotified = false;
    this.contactShadow.visible = false;
    this.ball = this.getBall(this.active);
    this.ball.visible = true;
    this.scene.add(this.ball);
    this.launch();
  }

  /** Swap the code-built hoops, goals and balls for the Blender models. */
  setModels(models: CourtModels) {
    this.models = models;

    for (const old of [this.hoops[0].group, this.hoops[1].group, this.goals[0].group, this.goals[1].group]) {
      this.scene.remove(old);
    }

    // Hoop model faces +X (board behind the ring). Mirror it for the far end.
    const rightHoop = models.hoop.clone(true);
    rightHoop.position.set(RING.x, 0, 0);
    const leftHoop = models.hoop.clone(true);
    leftHoop.scale.x = -1;
    leftHoop.position.set(-RING.x, 0, 0);
    this.scene.add(rightHoop, leftHoop);
    this.modelHoopPull = morphSetter(rightHoop, "pull");

    // Goal model opens at x=0 and runs +X. Turn the far one around.
    const rightGoal = models.goal.clone(true);
    rightGoal.position.set(GOAL.x, 0, 0);
    const leftGoal = models.goal.clone(true);
    leftGoal.rotation.y = Math.PI;
    leftGoal.position.set(-GOAL.x, 0, 0);
    this.scene.add(rightGoal, leftGoal);
    this.modelGoalPull = morphSetter(rightGoal, "bulge");

    // Cached procedural balls are replaced the next time each sport is thrown.
    for (const obj of this.ballCache.values()) disposeObject(obj);
    this.ballCache.clear();
  }

  private getBall(sport: SportId) {
    const cached = this.ballCache.get(sport);
    if (cached) return cached;
    const obj = this.models ? this.modelBall(sport, this.models) : createBallObject(sport);
    this.ballCache.set(sport, obj);
    return obj;
  }

  private modelBall(sport: SportId, models: CourtModels): THREE.Object3D {
    const source = sport === "badminton" ? models.shuttlecock : models[sport];
    return source.clone(true);
  }

  private moveCamera(to: Pose, duration = CAMERA_MOVE_S) {
    this.camFrom = { pos: this.camera.position.clone(), look: this.look.clone() };
    this.camTo = to;
    this.camDuration = duration;
    this.camT = this.reducedMotion ? 1 : 0;
    if (this.reducedMotion) {
      this.camera.position.copy(to.pos);
      this.look.copy(to.look);
    }
  }

  private shuttleRestQuaternion(): THREE.Quaternion {
    // Tilt feathers (+Y) upward at 35 deg and turn slightly (+X, +Z) so cork, band, and inner ribs face camera cleanly.
    const cosT = Math.cos(SHUTTLE_REST_TILT);
    const sinT = Math.sin(SHUTTLE_REST_TILT);
    const feathersAxis = new THREE.Vector3(cosT * 0.42, sinT, cosT * 0.908).normalize();
    return new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), feathersAxis);
  }

  private beginBallZoom() {
    if (!this.active || !this.sim || this.zoomingBall) return;
    this.zoomingBall = true;
    const p = this.sim.p;
    if (this.active === "badminton") {
      this.zoomAnchor.set(p.x + 0.03, Math.max(this.sim.radius, p.y) + 0.055, p.z + 0.05);
    } else {
      this.zoomAnchor.set(p.x, Math.max(this.sim.radius, Math.min(p.y, 0.35)), p.z);
    }
    const offset = BALL_ZOOM_OFFSET[this.active];
    const zoomPose: Pose = {
      pos: this.zoomAnchor.clone().add(offset),
      look: this.zoomAnchor.clone(),
    };
    this.moveCamera(zoomPose, BALL_ZOOM_MOVE_S);
    if (this.reducedMotion) {
      this.viewBlend = 1;
      this.applyViewOffset();
    }
    if (!this.zoomNotified) {
      this.zoomNotified = true;
      this.onBallZoom?.();
    }
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.clock.reset();
    const tick = (time: number) => {
      this.frame = requestAnimationFrame(tick);
      this.clock.update(time);
      this.update(Math.min(this.clock.getDelta(), 0.05));
      this.renderer.render(this.scene, this.camera);
    };
    this.frame = requestAnimationFrame(tick);
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.frame);
  }

  private launch() {
    if (!this.active || !this.ball) return;
    this.sim = createSim(this.active);
    this.ball.visible = true;
    this.ball.quaternion.identity();
    this.shuttleSettle = 1;
    this.flightAnchor.set(this.sim.p.x, this.sim.p.y, this.sim.p.z);
    if (this.reducedMotion) {
      // No flight: jump straight to where the throw ends.
      while (!this.sim.resting && this.sim.t < 15) stepSim(this.sim, SIM_DT);
      this.flightAnchor.set(this.sim.p.x, this.sim.p.y, this.sim.p.z);
      this.syncBall(0.016);
      this.beginBallZoom();
      return;
    }
    if (this.inSchedule) {
      // Switching sports inside /schedule: frame the newly launched ball cleanly in the left showcase immediately.
      const chaseOffset = FLIGHT_CAM_OFFSET[this.active].clone().multiplyScalar(0.88);
      const startPos = this.flightAnchor.clone().add(chaseOffset);
      startPos.y = Math.max(0.85, startPos.y);
      if (this.active === "basketball") startPos.x = Math.min(startPos.x, RING.x - 1.5);
      if (this.active === "futsal") startPos.x = Math.min(startPos.x, GOAL.x - 1.6);
      this.camera.position.copy(startPos);
      this.look.copy(this.flightAnchor);
      this.camera.lookAt(this.look);
      this.viewBlend = 1;
      this.applyViewOffset();
    }
    this.syncBall(0);
  }

  private update(dt: number) {
    this.elapsed += dt;
    this.floor.update(dt, this.active, this.preview);
    this.nets.update(dt, this.active);

    if (this.pendingThrow >= 0) {
      this.pendingThrow -= dt;
      if (this.pendingThrow < 0) this.launch();
    }

    if (this.sim) {
      this.accumulator += dt;
      while (this.accumulator >= SIM_DT) {
        stepSim(this.sim, SIM_DT);
        this.accumulator -= SIM_DT;
      }
      this.syncBall(dt);

      const triggerT = this.active
        ? ZOOM_TRIGGER_SIM_T[this.active] * (this.inSchedule && this.active !== "badminton" ? 0.85 : 1)
        : Infinity;
      const badmintonReady =
        this.active === "badminton" &&
        (this.sim.landed || (this.sim.v.y < 0 && this.sim.p.y <= 0.35));
      const shouldZoom =
        this.active === "badminton"
          ? badmintonReady || this.sim.t >= triggerT
          : this.sim.t >= triggerT;
      if (this.active && !this.zoomingBall && (this.reducedMotion || shouldZoom)) {
        this.beginBallZoom();
      }
    }

    this.updateEquipment();
    this.updateCamera(dt);
  }

  private syncBall(dt: number) {
    const s = this.sim;
    const ball = this.ball;
    if (!s || !ball) {
      this.contactShadow.visible = false;
      return;
    }
    ball.position.set(s.p.x, s.p.y, s.p.z);

    // Update grounded contact shadow directly beneath the active ball/shuttlecock.
    const height = Math.max(0, s.p.y - s.radius);
    const groundness = Math.exp(-height * 1.35);
    const baseSize = CONTACT_SHADOW_SIZE[s.sport];
    const spread = baseSize * (1 + height * 0.45);
    const shadowOffsetX = s.sport === "badminton" && s.landed ? 0.025 : 0;
    const shadowOffsetZ = s.sport === "badminton" && s.landed ? 0.05 : 0;
    this.contactShadow.position.set(s.p.x + shadowOffsetX, 0.006, s.p.z + shadowOffsetZ);
    this.contactShadow.scale.set(spread, spread, 1);
    this.contactShadowMat.opacity = groundness * 0.78;
    this.contactShadow.visible = ball.visible;

    if (s.sport === "badminton") {
      if (!s.landed) {
        // Cork (local -Y) leads along the flight path.
        const dir = new THREE.Vector3(s.v.x, s.v.y, s.v.z).normalize();
        ball.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir);
      } else if (this.shuttleSettle === 1) {
        this.shuttleFrom.copy(ball.quaternion);
        this.shuttleTo.copy(this.shuttleRestQuaternion());
        this.shuttleSettle = 0;
      }
      if (this.shuttleSettle < 1) {
        this.shuttleSettle = Math.min(1, this.shuttleSettle + dt / 0.45);
        const t = this.shuttleSettle;
        const bounce = 1 - Math.pow(1 - t, 3) + Math.sin(t * Math.PI) * 0.08;
        ball.quaternion.slerpQuaternions(this.shuttleFrom, this.shuttleTo, Math.min(1.08, bounce));
      }
      return;
    }

    const w = new THREE.Vector3(s.w.x, s.w.y, s.w.z);
    const angle = w.length() * dt;
    if (angle > 0) {
      ball.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(w.normalize(), angle));
    }
  }

  private updateEquipment() {
    const s = this.sim;
    const hoopPull = s?.sport === "basketball" ? s.netPull : 0;
    const goalPull = s?.sport === "futsal" ? s.netPull : 0;
    if (this.models) {
      this.modelHoopPull(hoopPull);
      this.modelGoalPull(goalPull);
    } else {
      this.hoops[0].setNet(hoopPull, this.elapsed);
      this.goals[0].setNet(goalPull, s?.p.y ?? 0, s?.p.z ?? 0);
    }
    // Warm accent light follows the ball closely during flight and close-up zoom.
    const lightFocus =
      this.sim && this.ball?.visible
        ? new THREE.Vector3(this.sim.p.x, this.sim.p.y, this.sim.p.z)
        : this.active
          ? POSES[this.active].look
          : OVERVIEW.look;
    this.accent.position.set(
      lightFocus.x - 0.8,
      lightFocus.y + (this.zoomingBall ? 1.5 : 2.2),
      lightFocus.z + 1.4
    );
    const targetIntensity = this.zoomingBall ? 6.5 : this.active ? 5.2 : 0;
    this.accent.intensity += (targetIntensity - this.accent.intensity) * 0.08;
  }

  private updateCamera(dt: number) {
    if (this.camT < 1) this.camT = Math.min(1, this.camT + dt / this.camDuration);

    // Keep left-third framing active throughout /schedule and during ball zoom-in.
    const targetBlend = this.zoomingBall || (this.inSchedule && this.active !== null) ? 1 : 0;
    if (Math.abs(this.viewBlend - targetBlend) > 0.0005) {
      const speed = this.reducedMotion ? 1 : dt / BALL_ZOOM_MOVE_S;
      this.viewBlend =
        targetBlend > this.viewBlend
          ? Math.min(1, this.viewBlend + speed)
          : Math.max(0, this.viewBlend - speed);
      this.applyViewOffset();
    }

    let pos: THREE.Vector3;
    let look: THREE.Vector3;

    if (this.zoomingBall && this.active && this.sim) {
      // Smoothly track the rolling/settling ball inside the left-third showcase frame.
      const liveBall =
        this.active === "badminton"
          ? new THREE.Vector3(
              this.sim.p.x + 0.03,
              Math.max(this.sim.radius, this.sim.p.y) + 0.055,
              this.sim.p.z + 0.05
            )
          : new THREE.Vector3(
              this.sim.p.x,
              Math.max(this.sim.radius, Math.min(this.sim.p.y * 0.7 + this.sim.radius * 0.3, 0.9)),
              this.sim.p.z
            );
      this.zoomAnchor.lerp(liveBall, Math.min(1, 1 - Math.exp(-8 * dt)));
      this.camTo = {
        pos: this.zoomAnchor.clone().add(BALL_ZOOM_OFFSET[this.active]),
        look: this.zoomAnchor.clone(),
      };
      const k = easeEmphasizedOut(this.camT);
      pos = this.camFrom.pos.clone().lerp(this.camTo.pos, k);
      look = this.camFrom.look.clone().lerp(this.camTo.look, k);
      this.look.copy(look);
    } else if (this.sim && this.ball?.visible && this.active) {
      // Active ball-tracking chase camera from frame 0 of flight, zero look lag, clamped clear of court props.
      const ballPos = new THREE.Vector3(this.sim.p.x, this.sim.p.y, this.sim.p.z);
      this.flightAnchor.lerp(ballPos, 1 - Math.exp(-22 * dt));
      const chaseOffset = FLIGHT_CAM_OFFSET[this.active].clone();
      if (this.inSchedule) chaseOffset.multiplyScalar(0.88);
      const desiredPos = this.flightAnchor.clone().add(chaseOffset);
      desiredPos.y = Math.max(0.85, desiredPos.y);
      if (this.active === "basketball") desiredPos.x = Math.min(desiredPos.x, RING.x - 1.5);
      if (this.active === "futsal") desiredPos.x = Math.min(desiredPos.x, GOAL.x - 1.6);

      const followRate = this.inSchedule ? 9.5 : 5.2;
      pos = this.camera.position.clone().lerp(desiredPos, 1 - Math.exp(-followRate * dt));
      this.look.lerp(this.flightAnchor, 1 - Math.exp(-20 * dt));
      look = this.look.clone();
    } else {
      const k = easeInOut(this.camT);
      pos = this.camFrom.pos.clone().lerp(this.camTo.pos, k);
      look = this.camFrom.look.clone().lerp(this.camTo.look, k);
      this.look.lerp(look, this.camT < 1 ? 1 : Math.min(1, dt * 8));
    }

    this.pointerSmooth.lerp(this.pointer, Math.min(1, dt * 3));
    const right = new THREE.Vector3().subVectors(look, pos).cross(this.camera.up).normalize();
    const lean = this.zoomingBall ? 0.08 : this.active ? 0.25 : 1.4;
    pos.addScaledVector(right, this.pointerSmooth.x * lean).add(new THREE.Vector3(0, -this.pointerSmooth.y * lean * 0.5, 0));

    this.camera.position.copy(pos);
    this.camera.lookAt(this.look);

    this.sun.target.position.copy(this.look);
    this.sun.position.copy(this.look).add(new THREE.Vector3(-6, 16, 8));
  }

  dispose() {
    this.stop();
    window.removeEventListener("resize", this.resize);
    window.removeEventListener("pointermove", this.onPointer);
    for (const obj of this.ballCache.values()) disposeObject(obj);
    this.contactShadow.geometry.dispose();
    this.contactShadowMat.dispose();
    this.contactShadowTex.dispose();
    this.scene.traverse((child) => {
      if (child instanceof THREE.Mesh || child instanceof THREE.LineSegments) {
        child.geometry.dispose();
      }
    });
    this.floor.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
