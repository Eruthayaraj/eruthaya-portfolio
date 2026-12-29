/** Instanced pillar field: idle swell, pointer lift and scroll-driven regrouping. */
import {
  BoxGeometry,
  BufferAttribute,
  Color,
  DirectionalLight,
  DynamicDrawUsage,
  Fog,
  HemisphereLight,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  Plane,
  PlaneGeometry,
  PointLight,
  Raycaster,
  Scene,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import { MEDIA, SCENE } from '../constants';
import type { SceneState } from '../scroll';
import { buildPillars, CLUSTER_TINTS, CLUSTER_X, type Pillar } from './clusters';

export interface HeroField {
  update(state: SceneState): void;
  dispose(): void;
}

const INK_950 = 0x050b18;
const POINTER_RADIUS = 4.2;
const CAP_HEIGHT = 0.07;
const INTRO_SECONDS = 2.4;

const ease = (t: number): number => t * t * (3 - 2 * t);
const clamp01 = (t: number): number => Math.min(1, Math.max(0, t));
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

function pillarCount(): number {
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  const weak =
    navigator.hardwareConcurrency <= SCENE.lowPowerCores ||
    (memory !== undefined && memory <= SCENE.lowPowerMemoryGb);
  return weak ? SCENE.pillarsLowPower : SCENE.pillarsDefault;
}

/** Unit box standing on y = 0, darkened towards its foot. */
function pillarGeometry(): BoxGeometry {
  const geometry = new BoxGeometry(1, 1, 1);
  geometry.translate(0, 0.5, 0);
  const position = geometry.getAttribute('position');
  const colors = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i += 1) {
    colors.fill(position.getY(i) > 0.5 ? 1 : 0.22, i * 3, i * 3 + 3);
  }
  geometry.setAttribute('color', new BufferAttribute(colors, 3));
  return geometry;
}

/** Writes a scale + translate matrix straight into an instance buffer. */
function place(target: Float32Array, index: number, x: number, y: number, z: number, sx: number, sy: number): void {
  const offset = index * 16;
  target[offset] = sx;
  target[offset + 5] = sy;
  target[offset + 10] = sx;
  target[offset + 12] = x;
  target[offset + 13] = y;
  target[offset + 14] = z;
  target[offset + 15] = 1;
}

export function createHeroField(host: HTMLElement, onLost: () => void): HeroField {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, SCENE.maxPixelRatio));
  host.append(renderer.domElement);

  const scene = new Scene();
  scene.fog = new Fog(INK_950, 20, 46);
  const camera = new PerspectiveCamera(36, 1, 0.1, 120);

  scene.add(new HemisphereLight(0x4a6db0, INK_950, 1.1));
  const key = new DirectionalLight(0xbcd2ff, 1.7);
  key.position.set(-8, 14, 9);
  const rim = new DirectionalLight(0xf2a516, 2.6);
  rim.position.set(12, 5, -10);
  const lamp = new PointLight(0xffb43a, 0, 12, 1.4);
  scene.add(key, rim, lamp);

  const pillars = buildPillars(pillarCount());
  const bodyGeometry = pillarGeometry();
  const bodyMaterial = new MeshStandardMaterial({ roughness: 0.42, metalness: 0.35, vertexColors: true });
  const capGeometry = new BoxGeometry(1, 1, 1);
  const capMaterial = new MeshBasicMaterial();
  const bodies = new InstancedMesh(bodyGeometry, bodyMaterial, pillars.length);
  const caps = new InstancedMesh(capGeometry, capMaterial, pillars.length);
  const floorGeometry = new PlaneGeometry(160, 80);
  const floorMaterial = new MeshStandardMaterial({ color: 0x07101f, roughness: 0.7, metalness: 0.2 });
  const floor = new Mesh(floorGeometry, floorMaterial);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.02;

  for (const mesh of [bodies, caps]) {
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.frustumCulled = false;
  }
  scene.add(floor, bodies, caps);

  const baseBody = new Color(0x1b3562);
  const baseCap = new Color(0x2c4c86);
  const marigold = new Color(0xf2a516);
  const tints = CLUSTER_TINTS.map((hex) => new Color(hex));
  const bodyColor = new Color();
  const capColor = new Color();
  for (let i = 0; i < pillars.length; i += 1) {
    bodies.setColorAt(i, baseBody);
    caps.setColorAt(i, baseCap);
  }
  const lifts = new Float32Array(pillars.length);

  const narrow = window.matchMedia(MEDIA.narrow);
  const raycaster = new Raycaster();
  const ground = new Plane(new Vector3(0, 1, 0), -1);
  const ndc = new Vector2();
  const hit = new Vector3();
  const pointer = new Vector2();
  let pointerActive = false;

  const target: SceneState = { morph: 0, visibility: 1, focus: 0 };
  let morph = 0;
  let focusX = 0;
  let focusIndex = 0;
  let width = 1;
  let height = 1;
  let frame = 0;
  let last = 0;
  let elapsed = 0;
  let disposed = false;
  const lookAt = new Vector3();
  const parallax = new Vector2();

  const resize = (): void => {
    width = host.clientWidth || window.innerWidth;
    height = host.clientHeight || window.innerHeight;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  };

  const moveCamera = (blend: number): void => {
    const isNarrow = narrow.matches;
    // Portrait screens need the camera further back to keep a whole cluster in frame.
    const distance = isNarrow ? Math.min(2.1, Math.max(1, 0.95 / camera.aspect)) : 1;
    const shift = ease(morph);
    camera.position.set(
      mix(0, focusX + 5, shift) + parallax.x * 1.4,
      mix(8.5, 10.5, shift) * distance + parallax.y * 0.7,
      mix(21, 19, shift) * distance,
    );
    lookAt.set(mix(0, focusX, shift), mix(4.2, 1.6, shift), 0);
    camera.lookAt(lookAt);
    // Shift the picture so the subject sits beside (wide) or above (narrow) the copy.
    const offsetX = isNarrow ? 0 : -width * mix(0.08, 0.25, shift);
    const offsetY = isNarrow ? height * mix(-0.02, 0.17, shift) : 0;
    camera.setViewOffset(width, height, offsetX, offsetY, width, height);
    if (scene.fog instanceof Fog) {
      scene.fog.near = 20 * distance;
      scene.fog.far = 46 * distance;
    }
    lamp.intensity = mix(lamp.intensity, pointerActive && morph < 0.5 ? 26 : 0, blend);
  };

  const render = (now: number): void => {
    frame = 0;
    const delta = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
    last = now;
    elapsed += delta;
    const blend = 1 - Math.exp(-delta * 5);

    morph += (target.morph - morph) * blend;
    focusX += ((CLUSTER_X[target.focus] ?? 0) - focusX) * (1 - Math.exp(-delta * 2.6));
    focusIndex += (target.focus - focusIndex) * blend;
    parallax.lerp(pointer, 1 - Math.exp(-delta * 2));
    moveCamera(blend);

    let lit = false;
    if (pointerActive) {
      ndc.copy(pointer);
      raycaster.setFromCamera(ndc, camera);
      lit = raycaster.ray.intersectPlane(ground, hit) !== null;
      if (lit) {
        lamp.position.set(hit.x, 3.2, hit.z);
      }
    }

    const bodyMatrix = bodies.instanceMatrix.array as Float32Array;
    const capMatrix = caps.instanceMatrix.array as Float32Array;
    for (let i = 0; i < pillars.length; i += 1) {
      const pillar = pillars[i] as Pillar;
      const t = ease(clamp01((morph - pillar.delay * 0.35) / 0.65));
      const rise = 1 - (1 - clamp01((elapsed - pillar.delay * 0.9) / (INTRO_SECONDS - 0.9))) ** 3;

      const swell =
        Math.sin(pillar.fieldX * 0.28 + elapsed * 0.75) * Math.cos(pillar.fieldZ * 0.34 - elapsed * 0.5);
      const fieldHeight = Math.max(0.12, pillar.fieldHeight + swell * 0.9 + 0.55);
      // Jagged pillars breathe quickly in both directions; steady ones barely move.
      const breath = pillar.jagged
        ? Math.sin(elapsed * 1.7 + pillar.phase) * 0.55
        : Math.sin(elapsed * 0.6 + pillar.phase) * 0.03;
      const clusterHeight = Math.max(0.3, pillar.clusterHeight + breath);

      let near = 0;
      if (lit && morph < 0.5) {
        const distance = Math.hypot(pillar.fieldX - hit.x, pillar.fieldZ - hit.z);
        near = clamp01(1 - distance / POINTER_RADIUS) ** 2;
      }
      const lift = (lifts[i] ?? 0) + (near - (lifts[i] ?? 0)) * blend;
      lifts[i] = lift;

      const focused = clamp01(1 - Math.abs(focusIndex - pillar.cluster));
      const x = mix(pillar.fieldX, pillar.clusterX, t);
      const z = mix(pillar.fieldZ, pillar.clusterZ, t);
      const y = Math.sin(Math.PI * t) * pillar.delay * 2.2;
      const tall = mix(fieldHeight + lift * 2.6, clusterHeight * mix(0.55, 1, focused), t) * rise;
      const wide = mix(0.36, pillar.width, t);
      place(bodyMatrix, i, x, y, z, wide, Math.max(0.01, tall));
      place(capMatrix, i, x, y + tall + CAP_HEIGHT / 2, z, wide, CAP_HEIGHT);

      const crest = clamp01((swell - 0.45) * 1.6);
      const fieldGlow = clamp01(lift * 1.5 + crest * 0.55 + (pillar.fieldHeight > 1.6 ? 0.45 : 0));
      const tint = tints[pillar.cluster] as Color;
      const clusterGlow = focused * (pillar.jagged ? 0.95 : 0.7);

      capColor.copy(baseCap).lerp(marigold, fieldGlow);
      bodyColor.copy(baseBody).lerp(marigold, fieldGlow * 0.45);
      if (t > 0) {
        const dim = mix(0.3, 1, focused);
        capColor.r = mix(capColor.r, mix(baseCap.r * dim, tint.r, clusterGlow), t);
        capColor.g = mix(capColor.g, mix(baseCap.g * dim, tint.g, clusterGlow), t);
        capColor.b = mix(capColor.b, mix(baseCap.b * dim, tint.b, clusterGlow), t);
        bodyColor.r = mix(bodyColor.r, mix(baseBody.r, tint.r, clusterGlow * 0.35) * dim, t);
        bodyColor.g = mix(bodyColor.g, mix(baseBody.g, tint.g, clusterGlow * 0.35) * dim, t);
        bodyColor.b = mix(bodyColor.b, mix(baseBody.b, tint.b, clusterGlow * 0.35) * dim, t);
      }
      bodies.setColorAt(i, bodyColor);
      caps.setColorAt(i, capColor);
    }
    for (const mesh of [bodies, caps]) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) {
        mesh.instanceColor.needsUpdate = true;
      }
    }

    renderer.render(scene, camera);
    schedule();
  };

  /** Runs the loop only while the tab is visible and the canvas can be seen. */
  function schedule(): void {
    if (!frame && !disposed && !document.hidden && target.visibility > 0.01) {
      frame = requestAnimationFrame(render);
    }
  }

  const resume = (): void => {
    if (document.hidden) {
      cancelAnimationFrame(frame);
      frame = 0;
    } else {
      last = 0;
      schedule();
    }
  };

  const onPointer = (event: PointerEvent): void => {
    pointer.set((event.clientX / width) * 2 - 1, 1 - (event.clientY / height) * 2);
    pointerActive = true;
  };
  const onPointerEnd = (event: PointerEvent): void => {
    if (event.pointerType === 'touch') {
      pointerActive = false;
      pointer.set(0, 0);
    }
  };
  const onPointerLeave = (): void => {
    pointerActive = false;
    pointer.set(0, 0);
  };
  const onContextLost = (): void => onLost();

  const observer = new ResizeObserver(() => {
    resize();
    schedule();
  });
  observer.observe(host);
  window.addEventListener('pointermove', onPointer, { passive: true });
  window.addEventListener('pointerup', onPointerEnd);
  window.addEventListener('pointercancel', onPointerEnd);
  document.documentElement.addEventListener('pointerleave', onPointerLeave);
  document.addEventListener('visibilitychange', resume);
  renderer.domElement.addEventListener('webglcontextlost', onContextLost);
  resize();
  schedule();

  return {
    update(state: SceneState): void {
      const wasHidden = target.visibility <= 0.01;
      Object.assign(target, state);
      host.style.opacity = String(state.visibility);
      if (wasHidden) {
        last = 0;
        // Jump to the new layout instead of replaying the transition off screen.
        morph = state.morph;
      }
      schedule();
    },
    dispose(): void {
      disposed = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener('pointermove', onPointer);
      window.removeEventListener('pointerup', onPointerEnd);
      window.removeEventListener('pointercancel', onPointerEnd);
      document.documentElement.removeEventListener('pointerleave', onPointerLeave);
      document.removeEventListener('visibilitychange', resume);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      for (const resource of [bodyGeometry, bodyMaterial, capGeometry, capMaterial, floorGeometry, floorMaterial]) {
        resource.dispose();
      }
      bodies.dispose();
      caps.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
