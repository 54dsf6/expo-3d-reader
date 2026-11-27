import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import type { ShelfMode, WorkspaceGrade } from '../types';
import type { SpaceBackdropTheme } from './PolarBlueprintBg';

interface SpatialMargin3DProps {
  mode: ShelfMode;
  scrollRowPosRef: React.MutableRefObject<number>;
  backdropTheme: SpaceBackdropTheme;
  accentColor?: string;
  grade?: WorkspaceGrade;
}

interface KineticPalette {
  metalHex: number;       // Brushed brass / silver / anodized alloy
  ivoryHex: number;       // Satin alabaster / museum ceramic / parchment blade
  accentHex: number;      // Terracotta / cobalt / emerald / gold focal element
  plinthHex: number;      // Architectural plinth body
  wireHex: number;        // Fine structural tension wire / rim
  keyLightHex: number;    // Overhead gallery halogen spotlight
  fillSkyHex: number;     // Hemisphere sky fill
  fillGroundHex: number;  // Hemisphere floor bounce
  labelColor: string;
}

const LIGHT_GALLERY_PALETTE: KineticPalette = {
  metalHex: 0x9a6b3b,
  ivoryHex: 0xfbf7ef,
  accentHex: 0xb85238,
  plinthHex: 0xe3d7c3,
  wireHex: 0x6e5036,
  keyLightHex: 0xfff8eb,
  fillSkyHex: 0xffffff,
  fillGroundHex: 0xd8c3a5,
  labelColor: 'rgba(62, 43, 28, 0.78)',
};

const PALETTE_BY_THEME: Record<SpaceBackdropTheme, KineticPalette> = {
  davinci: {
    metalHex: 0xdba86c,
    ivoryHex: 0xf4ead7,
    accentHex: 0xe07a5f,
    plinthHex: 0x241912,
    wireHex: 0xc8965e,
    keyLightHex: 0xffeacc,
    fillSkyHex: 0xf7dfc0,
    fillGroundHex: 0x2b1b10,
    labelColor: 'rgba(244, 228, 200, 0.78)',
  },
  cobalt: {
    metalHex: 0x93c5fd,
    ivoryHex: 0xeff6ff,
    accentHex: 0x38bdf8,
    plinthHex: 0x0f1d38,
    wireHex: 0x60a5fa,
    keyLightHex: 0xe0f2fe,
    fillSkyHex: 0xbae6fd,
    fillGroundHex: 0x0b1528,
    labelColor: 'rgba(224, 242, 254, 0.78)',
  },
  aurora: {
    metalHex: 0x5eead4,
    ivoryHex: 0xf0fdfa,
    accentHex: 0x2dd4bf,
    plinthHex: 0x0c252c,
    wireHex: 0x38bdf8,
    keyLightHex: 0xccfbf1,
    fillSkyHex: 0x99f6e4,
    fillGroundHex: 0x07191f,
    labelColor: 'rgba(204, 251, 241, 0.78)',
  },
  amber: {
    metalHex: 0xfbbf24,
    ivoryHex: 0xfef3c7,
    accentHex: 0xf59e0b,
    plinthHex: 0x26180d,
    wireHex: 0xd97706,
    keyLightHex: 0xfef08a,
    fillSkyHex: 0xfde68a,
    fillGroundHex: 0x241509,
    labelColor: 'rgba(254, 243, 199, 0.78)',
  },
};

/**
 * Six Museum-Grade 3D Kinetic Art Installations (inspired by real-world kinetic sculptors):
 * I.   Wave Helix (Reuben Margolin / Anthony Howe)
 * II.  Metamorphosis Strata (David Černý)
 * III. Standing Mobile (Alexander Calder)
 * IV.  Celestial Orrery (Olafur Eliasson)
 * V.   Shylight Blossom (Studio Drift)
 * VI.  Brise-Soleil Wing (Santiago Calatrava)
 */
const ARTIFACT_LABELS = [
  'I · 律动波浪弦阵',
  'II · 错层旋转方碑',
  'III · 悬臂平衡风动',
  'IV · 同心天体浑仪',
  'V · 呼吸机械花冠',
  'VI · 仿生开合肋翼',
];

function createSoftShadowTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.62)');
  grad.addColorStop(0.52, 'rgba(0, 0, 0, 0.24)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Real-Time Lit 3D Kinetic Art Corridor flanking both sides of the tilted runway.
 * Combines physically-shaded brushed metal & satin alabaster forms, three-point museum
 * spotlighting, soft plinth contact shadows, and spring-damped inertial momentum so
 * scrolling the runway sends tactile physical waves through every sculpture.
 */
export const SpatialMargin3D: React.FC<SpatialMargin3DProps> = React.memo(({
  mode,
  scrollRowPosRef,
  backdropTheme,
  accentColor,
  grade = 'dark',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const labelRefs = useRef<(HTMLDivElement | null)[]>([]);
  const modeRef = useRef(mode);
  const accentColorRef = useRef(accentColor);

  modeRef.current = mode;
  accentColorRef.current = accentColor;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      return;
    }

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = grade === 'light' ? 1.08 : 1.18;

    const initW = Math.max(240, container.clientWidth || 780);
    const initH = Math.max(240, container.clientHeight || 820);
    renderer.setSize(initW, initH, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(46, initW / initH, 0.1, 60);
    camera.position.set(0, 3.18, 6.65);
    camera.lookAt(0, -0.32, -2.4);

    const palette = grade === 'light' ? LIGHT_GALLERY_PALETTE : PALETTE_BY_THEME[backdropTheme];

    // --- Three-Point Museum Gallery Illumination ---
    const hemiLight = new THREE.HemisphereLight(
      palette.fillSkyHex,
      palette.fillGroundHex,
      grade === 'light' ? 1.35 : 0.95
    );
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(
      palette.keyLightHex,
      grade === 'light' ? 2.1 : 2.65
    );
    keyLight.position.set(4.2, 7.5, 5.2);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(palette.metalHex, grade === 'light' ? 0.9 : 1.35);
    rimLight.position.set(-5.0, 3.4, -3.5);
    scene.add(rimLight);

    // Dynamic focal gallery spotlight pool (warms sculptures as they enter the foreground zone)
    const focalPointLight = new THREE.PointLight(
      accentColorRef.current || palette.accentHex,
      grade === 'light' ? 1.6 : 3.2,
      8.5,
      1.6
    );
    focalPointLight.position.set(0, 1.8, -1.2);
    scene.add(focalPointLight);

    // --- Shared Physically-Based Museum Materials ---
    const matMetal = new THREE.MeshStandardMaterial({
      color: palette.metalHex,
      metalness: grade === 'light' ? 0.68 : 0.78,
      roughness: 0.26,
    });

    const matIvory = new THREE.MeshStandardMaterial({
      color: palette.ivoryHex,
      metalness: 0.08,
      roughness: 0.36,
    });

    const matAccent = new THREE.MeshStandardMaterial({
      color: palette.accentHex,
      metalness: 0.38,
      roughness: 0.3,
    });

    const matPlinth = new THREE.MeshStandardMaterial({
      color: palette.plinthHex,
      metalness: 0.22,
      roughness: 0.68,
    });

    const matWire = new THREE.LineBasicMaterial({
      color: palette.wireHex,
      transparent: true,
      opacity: grade === 'light' ? 0.42 : 0.5,
    });

    const matGlowRing = new THREE.LineBasicMaterial({
      color: palette.metalHex,
      transparent: true,
      opacity: grade === 'light' ? 0.48 : 0.65,
    });

    const shadowTex = createSoftShadowTexture();
    const matShadow = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: grade === 'light' ? 0.34 : 0.68,
      depthWrite: false,
    });

    const disposableGeometries: THREE.BufferGeometry[] = [];
    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      disposableGeometries.push(g);
      return g;
    };

    const corridorGroup = new THREE.Group();
    scene.add(corridorGroup);

    // --- Low-Profile Gallery Bollard Markers along Left & Right Runway Edges ---
    const bollardGroup = new THREE.Group();
    const bollardGeo = trackGeo(new THREE.CylinderGeometry(0.018, 0.018, 0.28, 8));
    const capGeo = trackGeo(new THREE.SphereGeometry(0.032, 8, 8));
    for (let i = 0; i < 14; i++) {
      const z = -12 + i * 1.6;
      for (const side of [-1.78, 1.78]) {
        const post = new THREE.Mesh(bollardGeo, matPlinth);
        post.position.set(side, -0.48, z);
        bollardGroup.add(post);

        if (i % 2 === 0) {
          const cap = new THREE.Mesh(capGeo, matMetal);
          cap.position.set(side, -0.32, z);
          bollardGroup.add(cap);
        }
      }
    }
    corridorGroup.add(bollardGroup);

    // --- Shared Plinth Builder (Circular Museum Pedestal + Brass Rim + Contact Shadow) ---
    const plinthCylGeo = trackGeo(new THREE.CylinderGeometry(0.56, 0.62, 0.14, 28));
    const plinthRimGeo = trackGeo(new THREE.TorusGeometry(0.56, 0.014, 8, 36));
    plinthRimGeo.rotateX(Math.PI / 2);
    const shadowPlaneGeo = trackGeo(new THREE.PlaneGeometry(1.75, 1.75));
    shadowPlaneGeo.rotateX(-Math.PI / 2);

    const createMuseumPlinth = () => {
      const group = new THREE.Group();
      group.position.y = -0.68;

      const shadow = new THREE.Mesh(shadowPlaneGeo, matShadow);
      shadow.position.y = -0.065;
      group.add(shadow);

      const base = new THREE.Mesh(plinthCylGeo, matPlinth);
      group.add(base);

      const rim = new THREE.Mesh(plinthRimGeo, matMetal);
      rim.position.y = 0.07;
      group.add(rim);

      return { group, rim };
    };

    interface KineticStation {
      wrapper: THREE.Group;
      baseX: number;
      baseZ: number;
      update: (
        elapsed: number,
        scrollPos: number,
        smoothVel: number,
        energy: number,
        focusBoost: number
      ) => void;
    }

    const stations: KineticStation[] = [];

    // =========================================================================
    // I. KINETIC WAVE HELIX (Left Foreground — Reuben Margolin / Anthony Howe)
    // 16 cantilevered brushed-brass & ivory blades with counterweight spheres
    // =========================================================================
    {
      const wrapper = new THREE.Group();
      const { group: plinth } = createMuseumPlinth();
      wrapper.add(plinth);

      const sculpture = new THREE.Group();
      const spineGeo = trackGeo(new THREE.CylinderGeometry(0.022, 0.028, 1.56, 12));
      const spine = new THREE.Mesh(spineGeo, matMetal);
      spine.position.y = 0.12;
      sculpture.add(spine);

      const bladeGeo = trackGeo(new THREE.BoxGeometry(0.92, 0.024, 0.068));
      const tipSphereGeo = trackGeo(new THREE.SphereGeometry(0.036, 12, 12));
      const blades: THREE.Group[] = [];
      const BLADE_COUNT = 16;

      for (let i = 0; i < BLADE_COUNT; i++) {
        const t = i / (BLADE_COUNT - 1);
        const row = new THREE.Group();
        row.position.y = -0.54 + t * 1.32;

        // Tapered length profile (wider in the middle like a harmonic spindle)
        const spanScale = 0.56 + 0.44 * Math.sin(t * Math.PI);
        const blade = new THREE.Mesh(bladeGeo, i % 2 === 0 ? matIvory : matMetal);
        blade.scale.x = spanScale;
        row.add(blade);

        const tipX = 0.46 * spanScale;
        const tipL = new THREE.Mesh(tipSphereGeo, i % 4 === 0 ? matAccent : matMetal);
        tipL.position.x = -tipX;
        const tipR = new THREE.Mesh(tipSphereGeo, i % 4 === 0 ? matAccent : matMetal);
        tipR.position.x = tipX;
        row.add(tipL, tipR);

        blades.push(row);
        sculpture.add(row);
      }

      wrapper.add(sculpture);
      corridorGroup.add(wrapper);

      stations.push({
        wrapper,
        baseX: -2.6,
        baseZ: -0.7,
        update: (elapsed, scrollPos, _vel, energy, boost) => {
          const waveSpeed = elapsed * 1.65 + scrollPos * 3.4;
          const waveAmp = 0.55 + energy * 0.85 + boost * 0.25;
          blades.forEach((row, i) => {
            row.rotation.y =
              i * 0.24 +
              scrollPos * 1.8 +
              Math.sin(waveSpeed - i * 0.36) * waveAmp;
            row.rotation.z = Math.cos(waveSpeed - i * 0.36) * (0.06 + energy * 0.08);
          });
          sculpture.position.y = 0.06 + boost * 0.16;
        },
      });
    }

    // =========================================================================
    // II. METAMORPHOSIS STRATA MONOLITH (Right Foreground — David Černý)
    // 13 precision-milled stone & bronze slabs shearing in a traveling twist wave
    // =========================================================================
    {
      const wrapper = new THREE.Group();
      const { group: plinth } = createMuseumPlinth();
      wrapper.add(plinth);

      const monolith = new THREE.Group();
      const slabs: THREE.Mesh[] = [];
      const SLAB_COUNT = 13;

      for (let i = 0; i < SLAB_COUNT; i++) {
        const t = i / (SLAB_COUNT - 1);
        const w = 0.72 - t * 0.16;
        const d = 0.52 - t * 0.1;
        const slabGeo = trackGeo(new THREE.BoxGeometry(w, 0.068, d));
        const mat = i === 6 || i === 10 ? matAccent : i % 2 === 0 ? matIvory : matMetal;
        const slab = new THREE.Mesh(slabGeo, mat);
        slab.position.y = -0.5 + i * 0.098;
        slabs.push(slab);
        monolith.add(slab);
      }

      wrapper.add(monolith);
      corridorGroup.add(wrapper);

      stations.push({
        wrapper,
        baseX: 2.6,
        baseZ: -2.5,
        update: (elapsed, scrollPos, smoothVel, energy, boost) => {
          const phase = elapsed * 1.25 + scrollPos * 2.8;
          slabs.forEach((slab, i) => {
            const lag = i * 0.28;
            const twist =
              Math.sin(phase - lag) * (0.34 + energy * 1.15 + boost * 0.28) +
              i * smoothVel * 0.45;
            slab.rotation.y = -0.35 + twist;
            slab.position.x = Math.sin(phase * 0.8 - lag) * (0.03 + energy * 0.09);
          });
          monolith.position.y = 0.05 + boost * 0.15;
        },
      });
    }

    // =========================================================================
    // III. STANDING BALANCED MOBILE (Left Midground — Alexander Calder)
    // Counterbalanced cantilevered brass arms & suspended polychrome discs
    // =========================================================================
    {
      const wrapper = new THREE.Group();
      const { group: plinth } = createMuseumPlinth();
      wrapper.add(plinth);

      const mobile = new THREE.Group();

      // Slender curved tripod mast
      const mastGeo = trackGeo(new THREE.CylinderGeometry(0.016, 0.042, 1.38, 12));
      const mast = new THREE.Mesh(mastGeo, matPlinth);
      mast.position.y = 0.02;
      mobile.add(mast);

      // Primary upper balance pivot
      const tier1 = new THREE.Group();
      tier1.position.y = 0.72;
      mobile.add(tier1);

      const arm1Geo = trackGeo(new THREE.CylinderGeometry(0.011, 0.011, 1.18, 8));
      arm1Geo.rotateZ(Math.PI / 2);
      const arm1 = new THREE.Mesh(arm1Geo, matMetal);
      tier1.add(arm1);

      // Left counterweight: Terracotta Calder disc
      const discGeo = trackGeo(new THREE.CylinderGeometry(0.21, 0.21, 0.022, 24));
      discGeo.rotateX(Math.PI / 2);
      const paddleLeft = new THREE.Group();
      paddleLeft.position.set(-0.56, 0, 0);
      const dropWire1 = new THREE.Line(
        trackGeo(
          new THREE.BufferGeometry().setFromPoints([
            new THREE.Vector3(0, 0, 0),
            new THREE.Vector3(0, -0.26, 0),
          ])
        ),
        matWire
      );
      const redDisc = new THREE.Mesh(discGeo, matAccent);
      redDisc.position.y = -0.28;
      paddleLeft.add(dropWire1, redDisc);
      tier1.add(paddleLeft);

      // Right sub-mobile tier 2 suspended from right tip of arm 1
      const tier2 = new THREE.Group();
      tier2.position.set(0.54, -0.22, 0);
      const linkWire = new THREE.Line(
        trackGeo(
          new THREE.BufferGeometry().setFromPoints([
            new THREE.Vector3(0.54, 0, 0),
            new THREE.Vector3(0.54, -0.22, 0),
          ])
        ),
        matWire
      );
      tier1.add(linkWire, tier2);

      const arm2Geo = trackGeo(new THREE.CylinderGeometry(0.009, 0.009, 0.76, 8));
      arm2Geo.rotateZ(Math.PI / 2);
      tier2.add(new THREE.Mesh(arm2Geo, matMetal));

      const ivoryFinGeo = trackGeo(new THREE.CylinderGeometry(0.16, 0.16, 0.02, 20));
      ivoryFinGeo.scale(1.25, 1, 0.78);
      ivoryFinGeo.rotateX(Math.PI / 2);
      const ivoryFin = new THREE.Mesh(ivoryFinGeo, matIvory);
      ivoryFin.position.set(-0.36, -0.18, 0);

      const dropWire2L = new THREE.Line(
        trackGeo(
          new THREE.BufferGeometry().setFromPoints([
            new THREE.Vector3(-0.36, 0, 0),
            new THREE.Vector3(-0.36, -0.18, 0),
          ])
        ),
        matWire
      );

      const brassOrbGeo = trackGeo(new THREE.SphereGeometry(0.085, 16, 16));
      const brassOrb = new THREE.Mesh(brassOrbGeo, matMetal);
      brassOrb.position.set(0.36, -0.14, 0);
      const dropWire2R = new THREE.Line(
        trackGeo(
          new THREE.BufferGeometry().setFromPoints([
            new THREE.Vector3(0.36, 0, 0),
            new THREE.Vector3(0.36, -0.14, 0),
          ])
        ),
        matWire
      );

      tier2.add(dropWire2L, ivoryFin, dropWire2R, brassOrb);

      wrapper.add(mobile);
      corridorGroup.add(wrapper);

      stations.push({
        wrapper,
        baseX: -2.66,
        baseZ: -5.1,
        update: (elapsed, scrollPos, smoothVel, energy, boost) => {
          tier1.rotation.y = elapsed * 0.34 + scrollPos * 1.95;
          tier1.rotation.z =
            Math.sin(elapsed * 1.15) * 0.08 +
            Math.max(-0.26, Math.min(0.26, smoothVel * 1.8));
          tier2.rotation.y = -elapsed * 0.58 - scrollPos * 2.7;
          tier2.rotation.z = Math.cos(elapsed * 1.5) * (0.09 + energy * 0.16);
          paddleLeft.rotation.y = Math.sin(elapsed * 1.8 + scrollPos * 2.0) * 0.45;
          paddleLeft.rotation.z = -tier1.rotation.z * 0.85;
          ivoryFin.rotation.y = Math.cos(elapsed * 1.4) * 0.5;
          mobile.position.y = 0.04 + boost * 0.16;
        },
      });
    }

    // =========================================================================
    // IV. CELESTIAL GIMBAL ORRERY (Right Midground — Olafur Eliasson)
    // Solid machined concentric brass & ivory rings precessing around a lit core
    // =========================================================================
    {
      const wrapper = new THREE.Group();
      const { group: plinth } = createMuseumPlinth();
      wrapper.add(plinth);

      const orrery = new THREE.Group();
      orrery.position.y = 0.14;

      // Support cradle arc
      const stemGeo = trackGeo(new THREE.CylinderGeometry(0.024, 0.032, 0.36, 10));
      const stem = new THREE.Mesh(stemGeo, matMetal);
      stem.position.y = -0.62;
      orrery.add(stem);

      const ring1Geo = trackGeo(new THREE.TorusGeometry(0.6, 0.026, 12, 48));
      const ring1 = new THREE.Mesh(ring1Geo, matMetal);

      const ring2Geo = trackGeo(new THREE.TorusGeometry(0.46, 0.022, 12, 44));
      const ring2 = new THREE.Mesh(ring2Geo, matIvory);

      const ring3Geo = trackGeo(new THREE.TorusGeometry(0.32, 0.02, 10, 36));
      const ring3 = new THREE.Mesh(ring3Geo, matAccent);

      // Equatorial hairline orbit + satellite moon
      const orbitPts: THREE.Vector3[] = [];
      for (let i = 0; i <= 48; i++) {
        const a = (i / 48) * Math.PI * 2;
        orbitPts.push(new THREE.Vector3(Math.cos(a) * 0.72, 0, Math.sin(a) * 0.72));
      }
      const orbitRing = new THREE.Line(
        trackGeo(new THREE.BufferGeometry().setFromPoints(orbitPts)),
        matGlowRing
      );
      const moon = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.045, 12, 12)), matIvory);
      moon.position.set(0.72, 0, 0);
      orbitRing.add(moon);

      const coreSphere = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.14, 24, 24)),
        matIvory
      );

      orrery.add(ring1, ring2, ring3, orbitRing, coreSphere);
      wrapper.add(orrery);
      corridorGroup.add(wrapper);

      stations.push({
        wrapper,
        baseX: 2.66,
        baseZ: -7.7,
        update: (elapsed, scrollPos, _vel, energy, boost) => {
          const speed = 1 + energy * 1.4;
          ring1.rotation.y = elapsed * 0.36 * speed + scrollPos * 1.6;
          ring1.rotation.x = 0.42 + Math.sin(elapsed * 0.7) * 0.12;

          ring2.rotation.x = elapsed * 0.52 * speed - scrollPos * 2.1;
          ring2.rotation.y = 0.65;

          ring3.rotation.z = elapsed * 0.68 * speed + scrollPos * 2.6;
          ring3.rotation.x = -0.35;

          orbitRing.rotation.y = -elapsed * 0.85 - scrollPos * 2.8;
          orbitRing.rotation.z = 0.28;

          coreSphere.scale.setScalar(1 + boost * 0.14 + Math.sin(elapsed * 2.2) * 0.04);
          orrery.position.y = 0.14 + boost * 0.18;
        },
      });
    }

    // =========================================================================
    // V. BREATHING KINETIC BLOSSOM (Left Deep — Studio Drift "Shylight")
    // 10 curved sculptural petals descending & unfurling smoothly in the spotlight
    // =========================================================================
    {
      const wrapper = new THREE.Group();
      const { group: plinth } = createMuseumPlinth();
      wrapper.add(plinth);

      const rig = new THREE.Group();

      // Tall slender museum gantry mast from which the blossom hangs
      const gantryGeo = trackGeo(new THREE.CylinderGeometry(0.016, 0.024, 1.72, 10));
      const gantry = new THREE.Mesh(gantryGeo, matMetal);
      gantry.position.set(-0.28, 0.18, 0);
      rig.add(gantry);

      const armTopGeo = trackGeo(new THREE.BoxGeometry(0.34, 0.022, 0.022));
      const armTop = new THREE.Mesh(armTopGeo, matMetal);
      armTop.position.set(-0.12, 1.03, 0);
      rig.add(armTop);

      const canopy = new THREE.Group();
      canopy.position.set(0.04, 0.56, 0);
      rig.add(canopy);

      // Pistil core
      const core = new THREE.Mesh(
        trackGeo(new THREE.ConeGeometry(0.08, 0.28, 12)),
        matAccent
      );
      core.rotation.x = Math.PI;
      core.position.y = -0.14;
      canopy.add(core);

      // Curved sculpted petal blade geometry (built once, shared across 10 petals)
      const petalShape = new THREE.Shape();
      petalShape.moveTo(0, 0);
      petalShape.quadraticCurveTo(0.11, -0.22, 0.075, -0.52);
      petalShape.quadraticCurveTo(0, -0.64, -0.075, -0.52);
      petalShape.quadraticCurveTo(-0.11, -0.22, 0, 0);

      const petalGeo = trackGeo(
        new THREE.ExtrudeGeometry(petalShape, {
          depth: 0.014,
          bevelEnabled: false,
          curveSegments: 8,
        })
      );

      const petals: THREE.Group[] = [];
      const PETAL_COUNT = 10;
      for (let i = 0; i < PETAL_COUNT; i++) {
        const azimuth = (i / PETAL_COUNT) * Math.PI * 2;
        const azimuthHolder = new THREE.Group();
        azimuthHolder.rotation.y = azimuth;

        const hinge = new THREE.Group();
        hinge.position.set(0, 0, 0.05);

        const petalMesh = new THREE.Mesh(petalGeo, i % 2 === 0 ? matIvory : matMetal);
        petalMesh.rotation.x = 0.14;
        hinge.add(petalMesh);

        azimuthHolder.add(hinge);
        canopy.add(azimuthHolder);
        petals.push(hinge);
      }

      wrapper.add(rig);
      corridorGroup.add(wrapper);

      stations.push({
        wrapper,
        baseX: -2.62,
        baseZ: -10.3,
        update: (elapsed, scrollPos, _vel, energy, boost) => {
          // Breathing bloom: opens wide as it approaches the focal spotlight or receives kinetic energy!
          const breath =
            0.24 +
            boost * 0.62 +
            energy * 0.35 +
            Math.sin(elapsed * 1.55 + scrollPos * 2.2) * 0.18;
          const clampedBloom = Math.max(0.14, Math.min(1.12, breath));

          // Studio Drift vertical drop-and-bloom choreography
          canopy.position.y = 0.66 - clampedBloom * 0.24;
          canopy.rotation.y = elapsed * 0.28 + scrollPos * 1.4;

          petals.forEach((hinge, idx) => {
            const ripple = Math.sin(elapsed * 2.0 + idx * 0.6) * 0.04;
            hinge.rotation.x = -(clampedBloom + ripple);
          });
        },
      });
    }

    // =========================================================================
    // VI. ARTICULATED BRISE-SOLEIL WING (Right Deep — Santiago Calatrava)
    // 9 pairs of symmetric tapered ivory & brass ribs rippling in a structural wave
    // =========================================================================
    {
      const wrapper = new THREE.Group();
      const { group: plinth } = createMuseumPlinth();
      wrapper.add(plinth);

      const pavilion = new THREE.Group();
      pavilion.rotation.y = -0.38;

      // Inclined architectural keel spine
      const keelGeo = trackGeo(new THREE.BoxGeometry(0.045, 0.045, 1.16));
      const keel = new THREE.Mesh(keelGeo, matMetal);
      keel.rotation.x = -0.32;
      keel.position.y = -0.12;
      pavilion.add(keel);

      const strutGeo = trackGeo(new THREE.CylinderGeometry(0.02, 0.03, 0.56, 8));
      const strut = new THREE.Mesh(strutGeo, matPlinth);
      strut.position.y = -0.4;
      pavilion.add(strut);

      // Shared tapered rib blade
      const ribGeo = trackGeo(new THREE.BoxGeometry(0.62, 0.02, 0.042));
      ribGeo.translate(0.31, 0, 0);

      const ribPairs: { left: THREE.Mesh; right: THREE.Mesh }[] = [];
      const PAIR_COUNT = 9;

      for (let i = 0; i < PAIR_COUNT; i++) {
        const t = i / (PAIR_COUNT - 1);
        const z = -0.5 + t * 1.0;
        const y = -0.28 + t * 0.34;
        const chordScale = 0.55 + 0.5 * Math.sin((0.15 + t * 0.8) * Math.PI);

        const mat = i === 4 ? matAccent : i % 2 === 0 ? matIvory : matMetal;

        const rightRib = new THREE.Mesh(ribGeo, mat);
        rightRib.position.set(0.02, y, z);
        rightRib.scale.x = chordScale;

        const leftRib = new THREE.Mesh(ribGeo, mat);
        leftRib.position.set(-0.02, y, z);
        leftRib.scale.x = -chordScale;

        pavilion.add(leftRib, rightRib);
        ribPairs.push({ left: leftRib, right: rightRib });
      }

      wrapper.add(pavilion);
      corridorGroup.add(wrapper);

      stations.push({
        wrapper,
        baseX: 2.56,
        baseZ: 1.3,
        update: (elapsed, scrollPos, _vel, energy, boost) => {
          const wavePhase = elapsed * 1.9 + scrollPos * 3.1;
          const amp = 0.28 + boost * 0.26 + energy * 0.38;

          ribPairs.forEach((pair, i) => {
            const dihedral = 0.28 + Math.sin(wavePhase - i * 0.38) * amp;
            pair.right.rotation.z = dihedral;
            pair.left.rotation.z = -dihedral;
          });

          pavilion.position.y = 0.1 + boost * 0.16;
        },
      });
    }

    // Subtle gallery pointer parallax
    const pointer = { targetX: 0, targetY: 0, curX: 0, curY: 0 };
    const onMouseMove = (e: MouseEvent) => {
      if (reducedMotion) return;
      pointer.targetX = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 0.42;
      pointer.targetY = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 0.24;
    };
    window.addEventListener('mousemove', onMouseMove, { passive: true });

    let disposed = false;
    const resizeObserver = new ResizeObserver(() => {
      if (disposed || !container) return;
      const w = Math.max(240, container.clientWidth);
      const h = Math.max(240, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    });
    resizeObserver.observe(container);

    let prevScroll = scrollRowPosRef.current;
    let smoothVel = 0;
    let kineticEnergy = 0;
    let modeFactor = modeRef.current === '3d' ? 1 : 0.16;
    const SPAN_Z = 15.6;
    const MIN_Z = -12.2;
    const projVec = new THREE.Vector3();
    const targetAccentColor = new THREE.Color();

    const clock = new THREE.Clock();
    let rafId = 0;

    const animate = () => {
      if (disposed) return;
      rafId = requestAnimationFrame(animate);

      const dt = Math.min(0.05, Math.max(0.001, clock.getDelta()));
      const elapsed = reducedMotion ? 0 : clock.elapsedTime;

      const curScroll = scrollRowPosRef.current;
      const rawVel = (curScroll - prevScroll) / Math.max(0.008, dt);
      prevScroll = curScroll;

      // Inertial flywheel & spring-damped momentum (settles gracefully over ~1.8s after scroll!)
      smoothVel += (Math.max(-3.5, Math.min(3.5, rawVel * 0.14)) - smoothVel) * (1 - Math.exp(-dt * 10));
      const targetEnergy = Math.min(1.25, Math.abs(smoothVel) * 0.85);
      if (targetEnergy > kineticEnergy) {
        kineticEnergy += (targetEnergy - kineticEnergy) * (1 - Math.exp(-dt * 14));
      } else {
        kineticEnergy *= Math.exp(-dt * 1.9);
      }

      const targetMode = modeRef.current === '3d' ? 1 : 0.14;
      modeFactor += (targetMode - modeFactor) * (1 - Math.exp(-dt * 7));

      // Smoothly tint the focal gallery spotlight toward the selected book's accent color
      if (accentColorRef.current) {
        targetAccentColor.set(accentColorRef.current);
        focalPointLight.color.lerp(targetAccentColor, 1 - Math.exp(-dt * 5));
      }

      pointer.curX += (pointer.targetX - pointer.curX) * (1 - Math.exp(-dt * 6));
      pointer.curY += (pointer.targetY - pointer.curY) * (1 - Math.exp(-dt * 6));

      camera.position.x = pointer.curX;
      camera.position.y = 3.18 - pointer.curY;
      camera.lookAt(0, -0.32, -2.4);

      // Stream side gallery bollards seamlessly with runway travel
      bollardGroup.position.z = (((curScroll * 2.6) % 1.6) + 1.6) % 1.6;

      const curW = container.clientWidth || initW;
      const curH = container.clientHeight || initH;
      const isCompact = curW < 620;
      const aspectScale = isCompact
        ? Math.max(0.58, Math.min(0.66, (curW / Math.max(1, curH)) * 0.96))
        : Math.min(1.06, Math.max(0.74, curW / Math.max(1, curH) / 0.92));
      const sizeScale = isCompact ? 0.66 : 1.0;

      stations.forEach((st, idx) => {
        const rawZ = st.baseZ + curScroll * 3.1;
        const wrappedZ = ((((rawZ - MIN_Z) % SPAN_Z) + SPAN_Z) % SPAN_Z) + MIN_Z;

        // Museum spotlight zone peaks in mid-foreground (z ≈ -2.6 .. +0.4)
        const distFromFocus = Math.abs(wrappedZ - -1.15);
        const focusBoost = Math.max(0, 1 - distFromFocus / 3.9);

        const scale = modeFactor * sizeScale * (0.72 + focusBoost * 0.42);
        const effX = st.baseX * aspectScale;
        st.wrapper.position.set(effX, -0.14 + focusBoost * 0.2, wrappedZ);
        st.wrapper.scale.setScalar(Math.max(0.01, scale));

        st.update(elapsed, curScroll, smoothVel, kineticEnergy, focusBoost);

        // Curatorial museum plaque: shown quietly on roomy viewports without clipping edges
        const labelEl = labelRefs.current[idx];
        if (labelEl) {
          if (
            curW < 540 ||
            modeFactor < 0.45 ||
            focusBoost < 0.24 ||
            wrappedZ < -6.8 ||
            wrappedZ > 2.1
          ) {
            labelEl.style.opacity = '0';
          } else {
            projVec.set(effX, -0.94, wrappedZ);
            projVec.project(camera);
            const rawSx = (projVec.x * 0.5 + 0.5) * curW;
            const sx = Math.max(58, Math.min(curW - 58, rawSx));
            const sy = (-projVec.y * 0.5 + 0.5) * curH;
            const alpha = Math.min(0.86, focusBoost * 0.92 * modeFactor);
            labelEl.style.opacity = alpha.toFixed(2);
            labelEl.style.transform = `translate3d(${Math.round(sx)}px, ${Math.round(sy)}px, 0) translate(-50%, 0)`;
          }
        }
      });

      renderer.render(scene, camera);
    };

    animate();

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      window.removeEventListener('mousemove', onMouseMove);
      resizeObserver.disconnect();
      disposableGeometries.forEach((g) => g.dispose());
      shadowTex?.dispose();
      matMetal.dispose();
      matIvory.dispose();
      matAccent.dispose();
      matPlinth.dispose();
      matWire.dispose();
      matGlowRing.dispose();
      matShadow.dispose();
      renderer.dispose();
    };
  }, [backdropTheme, grade]);

  const labelColor =
    grade === 'light'
      ? LIGHT_GALLERY_PALETTE.labelColor
      : PALETTE_BY_THEME[backdropTheme].labelColor;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-10 block overflow-hidden"
    >
      <div ref={containerRef} className="absolute inset-0 overflow-hidden" />

      {/* Quiet Curatorial Museum Plaques tethered to spotlighted kinetic sculptures */}
      {ARTIFACT_LABELS.map((text, idx) => (
        <div
          key={text}
          ref={(el) => {
            labelRefs.current[idx] = el;
          }}
          style={{
            color: labelColor,
            borderColor: 'var(--line)',
            backgroundColor: 'var(--panel-translucent)',
            opacity: 0,
          }}
          className="font-editorial absolute left-0 top-0 whitespace-nowrap rounded-[4px] border px-2 py-0.5 text-[10px] tracking-wide backdrop-blur-[2px] transition-opacity duration-150"
        >
          {text}
        </div>
      ))}
    </div>
  );
});
