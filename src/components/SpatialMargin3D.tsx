import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import type { ShelfMode } from '../types';
import type { SpaceBackdropTheme } from './PolarBlueprintBg';

interface SpatialMargin3DProps {
  mode: ShelfMode;
  scrollRowPosRef: React.MutableRefObject<number>;
  backdropTheme: SpaceBackdropTheme;
  accentColor?: string;
}

const PALETTE_BY_THEME: Record<
  SpaceBackdropTheme,
  { primary: number; accent: number; faint: number; labelColor: string }
> = {
  davinci: {
    primary: 0xf4e4c8, // Ivory quill ink
    accent: 0xe27d60,  // Sanguine red chalk
    faint: 0xd8a46f,   // Warm sepia brass
    labelColor: 'rgba(244, 228, 200, 0.72)',
  },
  cobalt: {
    primary: 0xe0f2fe,
    accent: 0x38bdf8,
    faint: 0x60a5fa,
    labelColor: 'rgba(224, 242, 254, 0.72)',
  },
  aurora: {
    primary: 0xccfbf1,
    accent: 0x2dd4bf,
    faint: 0x38bdf8,
    labelColor: 'rgba(204, 251, 241, 0.72)',
  },
  amber: {
    primary: 0xfef3c7,
    accent: 0xf59e0b,
    faint: 0xea580c,
    labelColor: 'rgba(254, 243, 199, 0.72)',
  },
};

const ARTIFACT_LABELS = [
  'Fig. I · Duodecedron 3D',
  'Fig. II · Rota Dentata',
  'Fig. III · Vite Aerea',
  'Fig. IV · Armilla Gimbal',
  'Fig. V · Ala Artificialis',
  'Fig. VI · Perspectiva',
];

function create3DGearWireframe(
  rInner: number,
  rOuter: number,
  depth: number,
  teeth: number,
  matPrimary: THREE.LineBasicMaterial,
  matAccent: THREE.LineBasicMaterial
): THREE.Group {
  const group = new THREE.Group();
  const shape = new THREE.Shape();
  const step = (Math.PI * 2) / (teeth * 2);

  for (let i = 0; i < teeth * 2; i++) {
    const r = i % 2 === 0 ? rOuter : rInner;
    const a1 = i * step - step * 0.3;
    const a2 = i * step + step * 0.3;
    const x1 = Math.cos(a1) * r;
    const y1 = Math.sin(a1) * r;
    const x2 = Math.cos(a2) * r;
    const y2 = Math.sin(a2) * r;
    if (i === 0) shape.moveTo(x1, y1);
    else shape.lineTo(x1, y1);
    shape.lineTo(x2, y2);
  }
  shape.closePath();

  const extrudeGeo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: false,
    curveSegments: 1,
  });
  extrudeGeo.center();
  const edges = new THREE.EdgesGeometry(extrudeGeo, 18);
  extrudeGeo.dispose();
  group.add(new THREE.LineSegments(edges, matPrimary));

  // Inner hub cylinder & cross spokes
  const hubGeo = new THREE.CylinderGeometry(rInner * 0.36, rInner * 0.36, depth * 1.45, 12);
  hubGeo.rotateX(Math.PI / 2);
  const hubEdges = new THREE.EdgesGeometry(hubGeo);
  hubGeo.dispose();
  group.add(new THREE.LineSegments(hubEdges, matAccent));

  return group;
}

function createAerialScrew(
  matPrimary: THREE.LineBasicMaterial,
  matAccent: THREE.LineBasicMaterial
): THREE.Group {
  const group = new THREE.Group();
  const turns = 2.4;
  const segments = 76;
  const height = 1.45;
  const maxRadius = 0.68;

  const spiralPts: THREE.Vector3[] = [];
  const innerPts: THREE.Vector3[] = [];
  const ribPairs: THREE.Vector3[] = [];

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const angle = t * Math.PI * 2 * turns;
    const y = -height / 2 + t * height;
    const r = maxRadius * (0.35 + 0.65 * Math.sin(t * Math.PI * 0.85));
    const outer = new THREE.Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r);
    const inner = new THREE.Vector3(0, y, 0);
    spiralPts.push(outer);
    innerPts.push(inner);
    if (i % 5 === 0) {
      ribPairs.push(inner, outer);
    }
  }

  const spiralGeo = new THREE.BufferGeometry().setFromPoints(spiralPts);
  group.add(new THREE.Line(spiralGeo, matPrimary));

  const mastGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0, -height * 0.62, 0),
    new THREE.Vector3(0, height * 0.62, 0),
  ]);
  group.add(new THREE.Line(mastGeo, matAccent));

  const ribsGeo = new THREE.BufferGeometry().setFromPoints(ribPairs);
  group.add(new THREE.LineSegments(ribsGeo, matAccent));

  // Base platform ring
  const baseRing = new THREE.RingGeometry(0.56, 0.62, 24);
  baseRing.rotateX(Math.PI / 2);
  const ringEdges = new THREE.EdgesGeometry(baseRing);
  baseRing.dispose();
  const baseMesh = new THREE.LineSegments(ringEdges, matPrimary);
  baseMesh.position.y = -height * 0.56;
  group.add(baseMesh);

  return group;
}

function createOrnithopterWing(
  matPrimary: THREE.LineBasicMaterial,
  matAccent: THREE.LineBasicMaterial
): { group: THREE.Group; ribs: THREE.Line[] } {
  const group = new THREE.Group();
  const ribs: THREE.Line[] = [];

  // Leading spar curve
  const sparPts: THREE.Vector3[] = [];
  for (let i = 0; i <= 24; i++) {
    const t = i / 24;
    const x = -0.75 + t * 1.55;
    const y = Math.sin(t * Math.PI) * 0.34;
    const z = -Math.pow(t, 1.6) * 0.28;
    sparPts.push(new THREE.Vector3(x, y, z));
  }
  const sparGeo = new THREE.BufferGeometry().setFromPoints(sparPts);
  group.add(new THREE.Line(sparGeo, matPrimary));

  // Articulated feather/camber ribs
  for (let r = 0; r < 6; r++) {
    const t = (r + 1) / 7;
    const rootX = -0.75 + t * 1.55;
    const rootY = Math.sin(t * Math.PI) * 0.34;
    const rootZ = -Math.pow(t, 1.6) * 0.28;

    const pts = [
      new THREE.Vector3(rootX, rootY, rootZ),
      new THREE.Vector3(rootX - 0.08, rootY - 0.18, rootZ + 0.24),
      new THREE.Vector3(rootX - 0.16, rootY - 0.44, rootZ + 0.48),
    ];
    const ribGeo = new THREE.BufferGeometry().setFromPoints(pts);
    const ribLine = new THREE.Line(ribGeo, r % 2 === 0 ? matAccent : matPrimary);
    ribs.push(ribLine);
    group.add(ribLine);
  }

  return { group, ribs };
}

/**
 * Full-bleed transparent WebGL 3D Spatial Margin Scene mounted around the center runway.
 * Renders 6 extruded Da Vinci & Expo wireframe sculptures along the left & right edges
 * of the runway that travel in 3D depth, pop up near the focal zone, and mechanically
 * articulate (gears mesh, aerial screw spins, gimbals orbit, wings flex) when scrolling!
 */
export const SpatialMargin3D: React.FC<SpatialMargin3DProps> = React.memo(({
  mode,
  scrollRowPosRef,
  backdropTheme,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const labelRefs = useRef<(HTMLDivElement | null)[]>([]);
  const modeRef = useRef(mode);

  modeRef.current = mode;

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

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    const initW = Math.max(240, container.clientWidth || 780);
    const initH = Math.max(240, container.clientHeight || 820);
    renderer.setSize(initW, initH, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    // Perspective camera pitched down to align with the 47° tilted center runway
    const camera = new THREE.PerspectiveCamera(48, initW / initH, 0.1, 60);
    camera.position.set(0, 3.15, 6.6);
    camera.lookAt(0, -0.35, -2.4);

    const colors = PALETTE_BY_THEME[backdropTheme];

    const matPrimary = new THREE.LineBasicMaterial({
      color: colors.primary,
      transparent: true,
      opacity: 0.62,
    });
    const matAccent = new THREE.LineBasicMaterial({
      color: colors.accent,
      transparent: true,
      opacity: 0.72,
    });
    const matFaint = new THREE.LineBasicMaterial({
      color: colors.faint,
      transparent: true,
      opacity: 0.28,
    });
    const matFill = new THREE.MeshBasicMaterial({
      color: colors.faint,
      transparent: true,
      opacity: 0.06,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    const disposableGeometries: THREE.BufferGeometry[] = [];
    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      disposableGeometries.push(g);
      return g;
    };

    // Runway-tilted world group so Z-travel matches the runway's visual perspective
    const corridorGroup = new THREE.Group();
    scene.add(corridorGroup);

    // 1. Elevation Ruler Posts streaming along Left & Right runway rails
    const postPoints: THREE.Vector3[] = [];
    const POST_COUNT = 14;
    for (let i = 0; i < POST_COUNT; i++) {
      const z = -12 + i * 1.6;
      for (const side of [-1.76, 1.76]) {
        postPoints.push(new THREE.Vector3(side, -0.35, z));
        postPoints.push(new THREE.Vector3(side, 0.18 + (i % 3) * 0.14, z));
      }
    }
    const postsGeo = trackGeo(new THREE.BufferGeometry().setFromPoints(postPoints));
    const postsMesh = new THREE.LineSegments(postsGeo, matFaint);
    corridorGroup.add(postsMesh);

    // 2. Build the 6 Extruded 3D Da Vinci & CAD Artifacts flanking Left & Right margins
    interface StationItem {
      wrapper: THREE.Group;
      pedestal: THREE.LineSegments;
      baseX: number;
      baseZ: number;
      update: (elapsed: number, scrollVal: number, velocity: number, focusBoost: number) => void;
    }

    const stations: StationItem[] = [];

    const makePedestal = () => {
      const pGeo = new THREE.BoxGeometry(1.18, 0.16, 1.18);
      const edges = trackGeo(new THREE.EdgesGeometry(pGeo));
      pGeo.dispose();
      const mesh = new THREE.LineSegments(edges, matFaint);
      mesh.position.y = -0.68;
      return mesh;
    };

    // --- Station 0 (Left): Skeletal Dodecahedron + Inner Icosahedron ---
    {
      const wrapper = new THREE.Group();
      const polyGroup = new THREE.Group();
      const dGeo = new THREE.DodecahedronGeometry(0.62, 0);
      const dEdges = trackGeo(new THREE.EdgesGeometry(dGeo));
      const fillMesh = new THREE.Mesh(trackGeo(dGeo), matFill);
      polyGroup.add(fillMesh);
      polyGroup.add(new THREE.LineSegments(dEdges, matPrimary));

      const iGeo = new THREE.IcosahedronGeometry(0.38, 0);
      const iEdges = trackGeo(new THREE.EdgesGeometry(iGeo));
      iGeo.dispose();
      const innerWire = new THREE.LineSegments(iEdges, matAccent);
      polyGroup.add(innerWire);

      const pedestal = makePedestal();
      wrapper.add(pedestal);
      wrapper.add(polyGroup);
      corridorGroup.add(wrapper);

      stations.push({
        wrapper,
        pedestal,
        baseX: -2.62,
        baseZ: -0.8,
        update: (elapsed, scrollVal, vel, boost) => {
          polyGroup.rotation.y = elapsed * 0.32 + scrollVal * 1.35;
          polyGroup.rotation.x = elapsed * 0.21 + scrollVal * 0.8;
          innerWire.rotation.y = -elapsed * 0.5 - vel * 2.5;
          polyGroup.position.y = 0.12 + boost * 0.28 + Math.sin(elapsed * 1.5) * 0.05;
        },
      });
    }

    // --- Station 1 (Right): Meshing 3D Clockwork Escapement Gears ---
    {
      const wrapper = new THREE.Group();
      const rig = new THREE.Group();
      const mainGear = create3DGearWireframe(0.42, 0.54, 0.16, 12, matPrimary, matAccent);
      mainGear.position.set(-0.22, 0.08, 0);

      const pinionGear = create3DGearWireframe(0.22, 0.3, 0.18, 8, matAccent, matPrimary);
      pinionGear.position.set(0.48, 0.38, 0.04);

      rig.add(mainGear);
      rig.add(pinionGear);
      rig.rotation.y = -0.42;
      rig.rotation.x = 0.18;

      const pedestal = makePedestal();
      wrapper.add(pedestal);
      wrapper.add(rig);
      corridorGroup.add(wrapper);

      stations.push({
        wrapper,
        pedestal,
        baseX: 2.62,
        baseZ: -2.6,
        update: (elapsed, scrollVal, _vel, boost) => {
          const theta = elapsed * 0.28 + scrollVal * 2.4;
          mainGear.rotation.z = theta;
          pinionGear.rotation.z = -theta * (12 / 8) + 0.2;
          rig.position.y = 0.08 + boost * 0.26;
        },
      });
    }

    // --- Station 2 (Left): Leonardo 3D Aerial Screw (Vite Aerea) ---
    {
      const wrapper = new THREE.Group();
      const screw = createAerialScrew(matPrimary, matAccent);
      const pedestal = makePedestal();
      wrapper.add(pedestal);
      wrapper.add(screw);
      corridorGroup.add(wrapper);

      stations.push({
        wrapper,
        pedestal,
        baseX: -2.68,
        baseZ: -5.2,
        update: (elapsed, scrollVal, vel, boost) => {
          screw.rotation.y = elapsed * 0.55 + scrollVal * 3.6 + vel * 3.0;
          screw.rotation.z = Math.sin(elapsed * 0.9) * 0.08;
          screw.position.y = 0.15 + boost * 0.3;
        },
      });
    }

    // --- Station 3 (Right): 3D Multi-Axis Armillary Gyroscope ---
    {
      const wrapper = new THREE.Group();
      const armilla = new THREE.Group();

      const r1Geo = new THREE.TorusGeometry(0.62, 0.018, 6, 36);
      const ring1 = new THREE.LineSegments(trackGeo(new THREE.EdgesGeometry(r1Geo)), matPrimary);
      r1Geo.dispose();

      const r2Geo = new THREE.TorusGeometry(0.48, 0.018, 6, 32);
      const ring2 = new THREE.LineSegments(trackGeo(new THREE.EdgesGeometry(r2Geo)), matAccent);
      r2Geo.dispose();

      const r3Geo = new THREE.TorusGeometry(0.33, 0.016, 6, 28);
      const ring3 = new THREE.LineSegments(trackGeo(new THREE.EdgesGeometry(r3Geo)), matPrimary);
      r3Geo.dispose();

      const coreGeo = new THREE.OctahedronGeometry(0.16, 0);
      const core = new THREE.LineSegments(trackGeo(new THREE.EdgesGeometry(coreGeo)), matAccent);
      coreGeo.dispose();

      armilla.add(ring1, ring2, ring3, core);
      const pedestal = makePedestal();
      wrapper.add(pedestal, armilla);
      corridorGroup.add(wrapper);

      stations.push({
        wrapper,
        pedestal,
        baseX: 2.68,
        baseZ: -7.8,
        update: (elapsed, scrollVal, _vel, boost) => {
          ring1.rotation.y = elapsed * 0.35 + scrollVal * 1.5;
          ring1.rotation.x = 0.45;
          ring2.rotation.x = elapsed * 0.48 - scrollVal * 1.9;
          ring2.rotation.y = 0.6;
          ring3.rotation.z = elapsed * 0.62 + scrollVal * 2.2;
          core.rotation.y = -elapsed * 0.8;
          armilla.position.y = 0.14 + boost * 0.26;
        },
      });
    }

    // --- Station 4 (Left): 3D Articulated Ornithopter Wing Truss ---
    {
      const wrapper = new THREE.Group();
      const { group: wing, ribs } = createOrnithopterWing(matPrimary, matAccent);
      wing.rotation.y = 0.38;
      const pedestal = makePedestal();
      wrapper.add(pedestal, wing);
      corridorGroup.add(wrapper);

      stations.push({
        wrapper,
        pedestal,
        baseX: -2.64,
        baseZ: -10.4,
        update: (elapsed, scrollVal, vel, boost) => {
          const flap = Math.sin(elapsed * 2.1 + scrollVal * 3.2) * (0.18 + Math.min(0.25, Math.abs(vel) * 1.4));
          wing.rotation.z = flap;
          ribs.forEach((rib, idx) => {
            rib.rotation.x = flap * (0.35 + idx * 0.08);
          });
          wing.position.y = 0.16 + boost * 0.28;
        },
      });
    }

    // --- Station 5 (Right): 3D Perspective Monument & Orbiting Cubes ---
    {
      const wrapper = new THREE.Group();
      const monument = new THREE.Group();

      [0.88, 0.58, 0.32].forEach((size, idx) => {
        const tierGeo = new THREE.BoxGeometry(size, 0.18, size);
        const edges = trackGeo(new THREE.EdgesGeometry(tierGeo));
        tierGeo.dispose();
        const tier = new THREE.LineSegments(edges, idx === 1 ? matAccent : matPrimary);
        tier.position.y = -0.32 + idx * 0.24;
        monument.add(tier);
      });

      const apexGeo = new THREE.OctahedronGeometry(0.2, 0);
      const apex = new THREE.LineSegments(trackGeo(new THREE.EdgesGeometry(apexGeo)), matAccent);
      apexGeo.dispose();
      apex.position.y = 0.48;
      monument.add(apex);

      const pedestal = makePedestal();
      wrapper.add(pedestal, monument);
      corridorGroup.add(wrapper);

      stations.push({
        wrapper,
        pedestal,
        baseX: 2.54,
        baseZ: 1.2,
        update: (elapsed, scrollVal, _vel, boost) => {
          monument.rotation.y = elapsed * 0.26 + scrollVal * 1.4;
          apex.rotation.y = -elapsed * 0.9 - scrollVal * 2.6;
          apex.position.y = 0.48 + Math.sin(elapsed * 2.2) * 0.08 + boost * 0.15;
          monument.position.y = 0.08 + boost * 0.24;
        },
      });
    }

    // Subtle pointer parallax listener
    const pointer = { targetX: 0, targetY: 0, curX: 0, curY: 0 };
    const onMouseMove = (e: MouseEvent) => {
      pointer.targetX = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 0.45;
      pointer.targetY = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 0.28;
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
    let modeFactor = modeRef.current === '3d' ? 1 : 0.18;
    const SPAN_Z = 15.6; // Total seamless looping Z-corridor span (-12.2 .. +3.4)
    const MIN_Z = -12.2;
    const projVec = new THREE.Vector3();

    const clock = new THREE.Clock();
    let rafId = 0;

    const animate = () => {
      if (disposed) return;
      rafId = requestAnimationFrame(animate);

      const elapsed = clock.getElapsedTime();
      // Locked 1:1 in phase with the already exponentially-smoothed currentRowRef!
      const smoothScroll = scrollRowPosRef.current;
      const velocity = smoothScroll - prevScroll;
      prevScroll = smoothScroll;

      const targetMode = modeRef.current === '3d' ? 1 : 0.15;
      modeFactor += (targetMode - modeFactor) * 0.09;

      pointer.curX += (pointer.targetX - pointer.curX) * 0.07;
      pointer.curY += (pointer.targetY - pointer.curY) * 0.07;

      camera.position.x = pointer.curX;
      camera.position.y = 3.15 - pointer.curY;
      camera.lookAt(0, -0.35, -2.4);

      // Stream side ruler posts seamlessly with scroll
      postsMesh.position.z = (((smoothScroll * 2.6) % 1.6) + 1.6) % 1.6;

      const curW = container.clientWidth || initW;
      const curH = container.clientHeight || initH;
      const aspectScale = Math.min(1.06, Math.max(0.68, (curW / Math.max(1, curH)) / 0.92));

      stations.forEach((st, idx) => {
        // Seamless modular Z travel: scrolling down moves sculptures forward (+Z) past the viewer!
        const rawZ = st.baseZ + smoothScroll * 3.1;
        const wrappedZ = ((((rawZ - MIN_Z) % SPAN_Z) + SPAN_Z) % SPAN_Z) + MIN_Z;

        // Focal boost peaks when the sculpture passes through the mid-foreground zone (z ≈ -2.8 .. +0.6)
        const distFromFocus = Math.abs(wrappedZ - -1.2);
        const focusBoost = Math.max(0, 1 - distFromFocus / 3.8);

        // Extrude & scale up in 3D when in 3D mode and passing near focus!
        const scale = modeFactor * (0.68 + focusBoost * 0.44);
        const effX = st.baseX * aspectScale;
        st.wrapper.position.set(effX, -0.15 + focusBoost * 0.22, wrappedZ);
        st.wrapper.scale.setScalar(Math.max(0.01, scale));

        st.update(elapsed, smoothScroll, velocity, focusBoost);

        // Update floating 2D manuscript callout tag position
        const labelEl = labelRefs.current[idx];
        if (labelEl) {
          if (modeFactor < 0.45 || wrappedZ < -9.5 || wrappedZ > 2.3) {
            labelEl.style.opacity = '0';
          } else {
            projVec.set(effX, -0.92, wrappedZ);
            projVec.project(camera);
            const sx = (projVec.x * 0.5 + 0.5) * curW;
            const sy = (-projVec.y * 0.5 + 0.5) * curH;
            const alpha = Math.min(0.88, (0.28 + focusBoost * 0.65) * modeFactor);
            const anchorShift = st.baseX < 0 ? '-65%' : '-35%';
            labelEl.style.opacity = alpha.toFixed(2);
            labelEl.style.transform = `translate3d(${Math.round(sx)}px, ${Math.round(sy)}px, 0) translate(${anchorShift}, 0)`;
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
      corridorGroup.traverse((obj) => {
        if ((obj as THREE.Mesh).geometry) {
          (obj as THREE.Mesh).geometry.dispose();
        }
      });
      matPrimary.dispose();
      matAccent.dispose();
      matFaint.dispose();
      matFill.dispose();
      renderer.dispose();
    };
  }, [backdropTheme]);

  const labelColor = PALETTE_BY_THEME[backdropTheme].labelColor;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-10 hidden overflow-hidden md:block"
    >
      <div ref={containerRef} className="absolute inset-0 overflow-hidden" />

      {/* Live 3D-Tracked Da Vinci Callout Labels tethered to each moving 3D sculpture */}
      {ARTIFACT_LABELS.map((text, idx) => (
        <div
          key={text}
          ref={(el) => {
            labelRefs.current[idx] = el;
          }}
          style={{ color: labelColor, opacity: 0 }}
          className="absolute left-0 top-0 whitespace-nowrap rounded border border-white/10 bg-black/35 px-1.5 py-0.5 font-serif text-[10px] italic tracking-wide transition-opacity duration-150"
        >
          {text}
        </div>
      ))}
    </div>
  );
});
