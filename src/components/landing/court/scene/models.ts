import * as THREE from "three";
import { FBXLoader } from "three/addons/loaders/FBXLoader.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { setBallIcons, type BallIconAsset } from "../ballIcons";
import type { SportId } from "../sports";
import { createBasketballPebbleMaps, createHeroShuttlecock } from "./balls3d";

export interface BallModels {
  basketball: THREE.Object3D;
  futsal: THREE.Object3D;
  volleyball: THREE.Object3D;
  shuttlecock: THREE.Object3D;
}

export interface CourtModels extends BallModels {
  hoop: THREE.Object3D;
  goal: THREE.Object3D;
}

// Target bounding diameter (metres) so every custom 3D model matches court physics scale.
const TARGET_SIZE: Record<SportId, number> = {
  basketball: 0.24,
  futsal: 0.2,
  volleyball: 0.21,
  badminton: 0.145,
};

function fixMaterials(root: THREE.Object3D) {
  root.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    child.castShadow = true;
    child.receiveShadow = false;
    const mats = Array.isArray(child.material) ? child.material : [child.material];
    for (const m of mats as THREE.MeshStandardMaterial[]) {
      if (m.map) m.map.anisotropy = 8;
      if (m.name?.toLowerCase().startsWith("feather")) {
        if (m.name === "FeatherWhite") {
          m.transparent = false;
          m.side = THREE.DoubleSide;
        } else {
          m.transparent = false;
          m.alphaTest = 0.35;
          m.side = THREE.DoubleSide;
        }
      } else if (m.name?.startsWith("net")) {
        m.side = THREE.DoubleSide;
      } else if (m.name?.startsWith("glass")) {
        m.transparent = true;
        m.depthWrite = false;
        child.castShadow = false;
      }
    }
  });
}

/**
 * Give every custom 3D ball a cohesive, warm semi-realistic finish:
 * matte pebbled rubber/leather on basketball (zero plastic glare) and crisp warm PBR response elsewhere.
 */
function warmStylizeBall(root: THREE.Object3D, sport: SportId) {
  if (sport === "badminton") return;

  const warmTint =
    sport === "basketball"
      ? new THREE.Color("#fff3e4")
      : new THREE.Color("#fff8ee");
  const warmEmissive =
    sport === "basketball"
      ? new THREE.Color("#5a2708")
      : new THREE.Color("#3b2e1e");

  const pebbleMaps = sport === "basketball" ? createBasketballPebbleMaps() : null;

  root.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    child.castShadow = true;
    child.receiveShadow = false;
    const mats = Array.isArray(child.material) ? child.material : [child.material];

    const updated = mats.map((raw) => {
      if (!(raw instanceof THREE.MeshStandardMaterial)) return raw;

      if (raw.map) raw.map.anisotropy = 8;

      if (sport === "basketball") {
        const isDarkSeam = raw.name?.toLowerCase().includes("crease");
        const matteMat = isDarkSeam
          ? new THREE.MeshStandardMaterial({
              name: raw.name,
              color: new THREE.Color("#180f0a"),
              roughness: 0.92,
              metalness: 0.0,
              envMapIntensity: 0.2,
              side: raw.side,
            })
          : new THREE.MeshStandardMaterial({
              name: raw.name,
              color: raw.color.clone().multiply(warmTint),
              map: raw.map,
              normalMap: raw.normalMap,
              normalScale: new THREE.Vector2(0.28, 0.28),
              bumpMap: pebbleMaps?.bumpMap ?? null,
              bumpScale: 0.008,
              roughnessMap: pebbleMaps?.roughnessMap ?? null,
              roughness: 0.86,
              metalness: 0.0,
              envMapIntensity: 0.35,
              emissive: warmEmissive.clone(),
              emissiveIntensity: 0.14,
              side: raw.side,
            });
        raw.dispose();
        return matteMat;
      }

      if (raw.normalMap) {
        raw.normalScale.set(0.32, 0.32);
      }

      raw.metalness = 0.02;
      raw.roughness = 0.52;
      raw.envMapIntensity = 0.45;
      if ("clearcoat" in raw) {
        (raw as THREE.MeshPhysicalMaterial).clearcoat = 0;
      }

      raw.color.multiply(warmTint);
      raw.emissive.copy(warmEmissive);
      raw.emissiveIntensity = 0.14;
      raw.needsUpdate = true;
      return raw;
    });

    child.material = Array.isArray(child.material) ? updated : updated[0];
  });
}

/** Center a loaded 3D ball at (0,0,0) and scale it uniformly to `targetDiameter`. */
function normalizeBall(raw: THREE.Object3D, targetDiameter: number): THREE.Group {
  raw.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(raw);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const maxDim = Math.max(size.x, size.y, size.z, 0.0001);
  const scale = targetDiameter / maxDim;

  const wrapper = new THREE.Group();
  raw.position.sub(center).multiplyScalar(scale);
  raw.scale.multiplyScalar(scale);
  wrapper.add(raw);
  wrapper.updateMatrixWorld(true);
  return wrapper;
}

async function loadCustomVolleyball(): Promise<THREE.Object3D> {
  const fbxLoader = new FBXLoader();
  const texLoader = new THREE.TextureLoader();

  const [fbx, diffuse, roughness] = await Promise.all([
    fbxLoader.loadAsync("/models/custom/volleyball/volleyball.fbx"),
    texLoader.loadAsync("/models/custom/volleyball/diffuse.png"),
    texLoader.loadAsync("/models/custom/volleyball/roughness.png"),
  ]);

  diffuse.colorSpace = THREE.SRGBColorSpace;
  diffuse.anisotropy = 8;
  roughness.anisotropy = 8;

  const pbr = new THREE.MeshStandardMaterial({
    map: diffuse,
    roughnessMap: roughness,
    roughness: 0.54,
    metalness: 0.02,
  });

  fbx.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.material = pbr;
      child.castShadow = true;
      child.receiveShadow = false;
    }
  });

  warmStylizeBall(fbx, "volleyball");
  return normalizeBall(fbx, TARGET_SIZE.volleyball);
}

/** Render tight, edge-to-edge 16-frame horizontal turntable sprite strips of all 4 3D balls. */
function bakeBallIcons(models: BallModels) {
  if (typeof document === "undefined") return;
  let renderer: THREE.WebGLRenderer | null = null;
  try {
    const FRAMES = 16;
    const FRAME_SIZE = 112;
    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
    renderer.setSize(FRAME_SIZE, FRAME_SIZE);
    renderer.setPixelRatio(1);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(30, 1, 0.01, 20);
    // Warm, soft semi-realistic 3-point studio lighting
    scene.add(new THREE.HemisphereLight(0xfff6e8, 0x3b4d63, 1.8));
    const key = new THREE.DirectionalLight(0xfff0d6, 2.35);
    key.position.set(2.4, 3.0, 3.8);
    const warmFill = new THREE.DirectionalLight(0xffd296, 1.15);
    warmFill.position.set(-2.8, -1.0, 2.4);
    const rim = new THREE.DirectionalLight(0xa3dcfa, 0.85);
    rim.position.set(-2.5, 2.2, -3.0);
    scene.add(key, warmFill, rim);

    const entries: [SportId, THREE.Object3D, [number, number, number], number][] = [
      ["basketball", models.basketball, [0.18, 0.4, 0.12], 0.94],
      ["futsal", models.futsal, [0.16, 0.35, 0.08], 0.94],
      ["volleyball", models.volleyball, [0.18, 0.5, 0.1], 0.94],
      ["badminton", models.shuttlecock, [0.14, 0.18, -0.06], 0.98],
    ];

    const stripCanvas = document.createElement("canvas");
    stripCanvas.width = FRAMES * FRAME_SIZE;
    stripCanvas.height = FRAME_SIZE;
    const stripCtx = stripCanvas.getContext("2d");

    const baked: Partial<Record<SportId, BallIconAsset>> = {};
    const halfFovRad = THREE.MathUtils.degToRad(15);

    for (const [sport, source, rot, fitFactor] of entries) {
      const spinPivot = new THREE.Group();
      const clone = source.clone(true);
      clone.rotation.set(rot[0], rot[1], rot[2]);
      spinPivot.add(clone);
      scene.add(spinPivot);
      spinPivot.updateMatrixWorld(true);

      const box = new THREE.Box3().setFromObject(spinPivot);
      const boxSize = new THREE.Vector3();
      const boxCenter = new THREE.Vector3();
      box.getSize(boxSize);
      box.getCenter(boxCenter);

      // Fit camera once from frame 0 so all 16 turntable frames stay centered cleanly.
      const halfExtent = Math.max(boxSize.x, boxSize.y) * 0.5;
      const dist = (halfExtent / Math.tan(halfFovRad)) * fitFactor + boxSize.z * 0.45;
      camera.position.set(boxCenter.x, boxCenter.y, boxCenter.z + dist);
      camera.lookAt(boxCenter);

      stripCtx?.clearRect(0, 0, stripCanvas.width, stripCanvas.height);
      let still = "";

      for (let f = 0; f < FRAMES; f++) {
        spinPivot.rotation.y = (f / FRAMES) * Math.PI * 2;
        spinPivot.updateMatrixWorld(true);
        renderer.clear();
        renderer.render(scene, camera);

        if (f === 0) {
          still = renderer.domElement.toDataURL("image/png");
        }
        stripCtx?.drawImage(renderer.domElement, f * FRAME_SIZE, 0);
      }

      const sprite = stripCtx ? stripCanvas.toDataURL("image/png") : still;
      baked[sport] = { still, sprite, frames: FRAMES };
      scene.remove(spinPivot);
    }

    setBallIcons(baked);
  } catch (err) {
    console.warn("Could not bake 3D ball icons, keeping fallback icons", err);
  } finally {
    renderer?.dispose();
  }
}

let iconsRequested = false;

/** Kick off background loading & 3D baking once so direct visits to /schedule get live turntable icons. */
export function ensureBallIconsLoaded(): void {
  if (typeof window === "undefined" || iconsRequested) return;
  iconsRequested = true;
  void loadBallModels().catch(() => {
    iconsRequested = false;
  });
}

let cachedBallsSync: BallModels | null = null;
let cachedBallsPromise: Promise<BallModels> | null = null;
let cachedPromise: Promise<CourtModels> | null = null;

export function getCachedBallModels(): BallModels | null {
  return cachedBallsSync;
}

/** Lightweight loader for only the 4 sport balls (used by the interactive /home 3D stage). */
export function loadBallModels(): Promise<BallModels> {
  if (cachedBallsPromise) return cachedBallsPromise;

  const gltfLoader = new GLTFLoader();

  cachedBallsPromise = Promise.all([
    gltfLoader
      .loadAsync("/models/custom/basketball/basketball.gltf")
      .then((g) => {
        fixMaterials(g.scene);
        warmStylizeBall(g.scene, "basketball");
        return normalizeBall(g.scene, TARGET_SIZE.basketball);
      })
      .catch(async () => {
        const g = await gltfLoader.loadAsync("/models/basketball.glb");
        fixMaterials(g.scene);
        warmStylizeBall(g.scene, "basketball");
        return g.scene;
      }),
    gltfLoader
      .loadAsync("/models/custom/futsal.glb")
      .then((g) => {
        fixMaterials(g.scene);
        warmStylizeBall(g.scene, "futsal");
        return normalizeBall(g.scene, TARGET_SIZE.futsal);
      })
      .catch(async () => {
        const g = await gltfLoader.loadAsync("/models/futsal.glb");
        fixMaterials(g.scene);
        warmStylizeBall(g.scene, "futsal");
        return g.scene;
      }),
    loadCustomVolleyball().catch(async () => {
      const g = await gltfLoader.loadAsync("/models/volleyball.glb");
      fixMaterials(g.scene);
      warmStylizeBall(g.scene, "volleyball");
      return g.scene;
    }),
    gltfLoader
      .loadAsync("/models/custom/shuttlecock-blender.glb")
      .then((g) => {
        fixMaterials(g.scene);
        return normalizeBall(g.scene, 0.215);
      })
      .catch(() => createHeroShuttlecock()),
  ]).then(([basketball, futsal, volleyball, shuttlecock]) => {
    const balls: BallModels = { basketball, futsal, volleyball, shuttlecock };
    cachedBallsSync = balls;
    bakeBallIcons(balls);
    return balls;
  });

  return cachedBallsPromise;
}

export function loadCourtModels(): Promise<CourtModels> {
  if (cachedPromise) return cachedPromise;

  const gltfLoader = new GLTFLoader();

  cachedPromise = Promise.all([
    loadBallModels(),
    gltfLoader.loadAsync("/models/hoop.glb").then((g) => {
      fixMaterials(g.scene);
      return g.scene;
    }),
    gltfLoader.loadAsync("/models/goal.glb").then((g) => {
      fixMaterials(g.scene);
      return g.scene;
    }),
  ]).then(([balls, hoop, goal]) => ({ ...balls, hoop, goal }));

  return cachedPromise;
}

/** Find the mesh carrying a given morph target (shape key) and return a setter for it. */
export function morphSetter(root: THREE.Object3D, target: string): (value: number) => void {
  let mesh: THREE.Mesh | null = null;
  root.traverse((child) => {
    if (child instanceof THREE.Mesh && child.morphTargetDictionary && target in child.morphTargetDictionary) {
      mesh = child;
    }
  });
  const found = mesh as THREE.Mesh | null;
  if (!found?.morphTargetDictionary || !found.morphTargetInfluences) return () => {};
  const index = found.morphTargetDictionary[target];
  const influences = found.morphTargetInfluences;
  return (value) => {
    influences[index] = value;
  };
}
