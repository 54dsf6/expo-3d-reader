import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RARITY_CONFIG } from '../parsers/zoteroParser';
import type { BookMeta, PaperRarity } from '../types';

interface PaperDuelCard3DProps {
  book: BookMeta;
  coverUrl: string | null;
}

const SANS_FONT = '-apple-system, BlinkMacSystemFont, "PingFang SC", "Noto Sans SC", sans-serif';
const MONO_FONT = 'ui-monospace, SFMono-Regular, Menlo, monospace';

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const normalized = text.replace(/\s+/g, ' ').trim() || 'Untitled Paper';
  const tokens = normalized.match(/[\u4e00-\u9fff]|[A-Za-z0-9_.\-+/:–—]+|\s+|./g) ?? [normalized];
  const lines: string[] = [];
  let cur = '';

  for (const tok of tokens) {
    const candidate = cur + tok;
    if (ctx.measureText(candidate).width > maxWidth && cur.trim().length > 0) {
      lines.push(cur.trim());
      cur = tok.trimStart();
      if (lines.length >= maxLines) break;
    } else {
      cur = candidate;
    }
  }

  if (lines.length < maxLines && cur.trim()) {
    lines.push(cur.trim());
  } else if (lines.length === maxLines && cur.trim()) {
    const last = lines[maxLines - 1];
    lines[maxLines - 1] = last.slice(0, Math.max(1, last.length - 2)).trimEnd() + '…';
  }
  return lines;
}

function createSecretFoilGratingTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = -256; i < 512; i += 8) {
    ctx.strokeStyle = i % 16 === 0 ? '#F5F5F5' : '#262626';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 256, 256);
    ctx.stroke();

    ctx.strokeStyle = i % 24 === 0 ? '#D4D4D4' : '#404040';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(i + 256, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 4);
  return tex;
}

function createShadowDiscTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 10, 128, 128, 120);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.68)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.24)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(canvas);
}

/**
 * Full-width unobstructed 1024x240 3D Title Nameplate Texture
 */
function createTitlePlaqueTexture(book: BookMeta): THREE.CanvasTexture {
  const z = book.zotero;
  const rarity = z?.rarity ?? 'emerald-spell';
  const cfg = RARITY_CONFIG[rarity];

  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 240;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 1024, 240);
  grad.addColorStop(0, '#070B16');
  grad.addColorStop(0.55, '#111827');
  grad.addColorStop(1, '#070B16');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 240);

  ctx.strokeStyle = cfg.foilHex;
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 1014, 230);

  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = `800 54px ${SANS_FONT}`;
  const lines = wrapCanvasText(ctx, book.title, 950, 2);
  if (lines.length === 1) {
    ctx.fillText(lines[0], 36, 120);
  } else {
    ctx.font = `800 46px ${SANS_FONT}`;
    ctx.fillText(lines[0], 36, 80);
    ctx.fillStyle = cfg.foilHex;
    ctx.fillText(lines[1], 36, 164);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  return tex;
}

/**
 * Crisp Horizontal 512x136 3D Top-Right Quartile Badge Texture (`1区 · TOP` / `2区` / `3区`)
 * Mapped onto flat `BoxGeometry` (+Z face) with zero polar rotation!
 */
function createHorizontalQuartileBadgeTexture(book: BookMeta): THREE.CanvasTexture {
  const z = book.zotero;
  const rarity = z?.rarity ?? 'emerald-spell';
  const cfg = RARITY_CONFIG[rarity];

  const label = z?.casQuartile
    ? z.isTop
      ? `★ ${z.casQuartile} · TOP`
      : `★ ${z.casQuartile}${z.jcrQuartile ? ` · ${z.jcrQuartile}` : ''}`
    : z?.ccfRank
      ? `★ ${z.ccfRank}${z.isTop ? ' TOP' : ''}`
      : `★ ${z?.jcrQuartile || '论文'}`;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 136;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 512, 136);
  grad.addColorStop(0, '#090D16');
  grad.addColorStop(0.5, cfg.accentColor);
  grad.addColorStop(1, '#090D16');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 136);

  ctx.strokeStyle = cfg.foilHex;
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 502, 126);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `900 58px ${SANS_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label.slice(0, 11), 256, 70);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  return tex;
}

function createIfPlaqueTexture(book: BookMeta): THREE.CanvasTexture {
  const z = book.zotero;
  const rarity = z?.rarity ?? 'emerald-spell';
  const cfg = RARITY_CONFIG[rarity];

  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 768, 192);
  grad.addColorStop(0, '#070B16');
  grad.addColorStop(0.5, cfg.frameDark);
  grad.addColorStop(1, '#070B16');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 768, 192);

  ctx.strokeStyle = cfg.foilHex;
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 758, 182);

  const venueText = (z?.publicationTitle || 'JOURNAL').slice(0, 14);
  const ifText =
    typeof z?.impactFactor === 'number'
      ? `IF ${z.impactFactor.toFixed(1)}`
      : z?.quartile || `★${z?.starLevel ?? 4}`;

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = cfg.foilHex;
  ctx.font = `800 42px ${SANS_FONT}`;
  ctx.fillText(venueText, 28, 98);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#38BDF8';
  ctx.font = `900 56px ${MONO_FONT}`;
  ctx.fillText(ifText, 740, 98);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  return tex;
}

function createAcademicCardBackTexture(rarity: PaperRarity): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 736;
  const ctx = canvas.getContext('2d')!;

  const cfg = RARITY_CONFIG[rarity];

  const rim = ctx.createLinearGradient(0, 0, 512, 736);
  rim.addColorStop(0, '#3B250C');
  rim.addColorStop(0.5, cfg.foilHex);
  rim.addColorStop(1, '#1F1306');
  ctx.fillStyle = rim;
  ctx.fillRect(0, 0, 512, 736);

  const vortex = ctx.createRadialGradient(256, 368, 16, 256, 368, 360);
  vortex.addColorStop(0, '#450A0A');
  vortex.addColorStop(0.38, '#2A0E1B');
  vortex.addColorStop(0.75, '#0F172A');
  vortex.addColorStop(1, '#05070E');
  ctx.fillStyle = vortex;
  ctx.fillRect(22, 22, 512 - 44, 736 - 44);

  ctx.strokeStyle = cfg.foilHex;
  ctx.lineWidth = 4;
  ctx.strokeRect(24, 24, 512 - 48, 736 - 48);
  ctx.lineWidth = 1.5;
  ctx.strokeRect(34, 34, 512 - 68, 736 - 68);

  ctx.save();
  ctx.translate(256, 368);

  for (let k = 0; k < 12; k++) {
    ctx.save();
    ctx.rotate((k * Math.PI) / 6);
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.22)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, 178, 66, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  for (const r of [68, 124, 178]) {
    ctx.strokeStyle = cfg.foilHex;
    ctx.lineWidth = r === 124 ? 3 : 1.8;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  const core = ctx.createRadialGradient(0, 0, 4, 0, 0, 92);
  core.addColorStop(0, '#020617');
  core.addColorStop(0.65, '#1E1B4B');
  core.addColorStop(1, 'rgba(30, 27, 75, 0)');
  ctx.fillStyle = core;
  ctx.save();
  ctx.rotate(-0.36);
  ctx.beginPath();
  ctx.ellipse(0, 0, 88, 52, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = cfg.foilHex;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.restore();

  ctx.restore();

  ctx.fillStyle = cfg.foilHex;
  ctx.textAlign = 'center';
  ctx.font = `700 18px ${MONO_FONT}`;
  ctx.fillText('ZOTERO · DUEL CODEX', 256, 92);
  ctx.font = 'italic 16px Georgia, serif';
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillText('Scientia · Lux · Proportio', 256, 654);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createFivePointStarGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  const outerR = 0.054;
  const innerR = 0.024;
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (i * Math.PI) / 5 + Math.PI / 2;
    const x = Math.cos(angle) * r;
    const y = Math.sin(angle) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();

  return new THREE.ExtrudeGeometry(shape, {
    depth: 0.024,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.006,
    bevelThickness: 0.008,
  });
}

interface DuelSceneHandles {
  renderer: THREE.WebGLRenderer;
  frontCardMat: THREE.MeshPhysicalMaterial;
  backCardMat: THREE.MeshPhysicalMaterial;
  artWindowMat: THREE.MeshPhysicalMaterial;
  titlePlaqueMat: THREE.MeshPhysicalMaterial;
  horizBadgeMat: THREE.MeshPhysicalMaterial;
  rimMat: THREE.MeshStandardMaterial;
  orbRingMat: THREE.MeshStandardMaterial;
  plaqueFrontMat: THREE.MeshPhysicalMaterial;
  plaqueWireMat: THREE.LineBasicMaterial;
  starGroups: THREE.Group[];
  holoLight: THREE.PointLight;
  plinthRingMat: THREE.LineBasicMaterial;
}

export const PaperDuelCard3D: React.FC<PaperDuelCard3DProps> = ({ book, coverUrl }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const handlesRef = useRef<DuelSceneHandles | null>(null);
  const stateRef = useRef({
    isDragging: false,
    lastX: 0,
    lastY: 0,
    targetRotY: -0.18,
    targetRotX: 0.09,
    currentRotY: 0.55,
    currentRotX: 0.18,
    scalePop: 0.92,
  });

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
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.22;

    const width = container.clientWidth || 380;
    const height = container.clientHeight || 365;
    renderer.setSize(width, height, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 50);
    camera.position.set(0, 0.02, 6.18);
    camera.lookAt(0, -0.02, 0);

    const ambient = new THREE.AmbientLight(0xfffbeb, 1.12);
    scene.add(ambient);

    const keyLight = new THREE.DirectionalLight(0xffffff, 2.3);
    keyLight.position.set(3.6, 4.6, 5.8);
    scene.add(keyLight);

    const prismFill = new THREE.DirectionalLight(0x93c5fd, 1.25);
    prismFill.position.set(-4.2, 2.4, 4.4);
    scene.add(prismFill);

    const holoLight = new THREE.PointLight(0xfbbf24, 4.2, 14);
    holoLight.position.set(1.8, 1.2, 3.2);
    scene.add(holoLight);

    const rootGroup = new THREE.Group();
    scene.add(rootGroup);

    const cardGroup = new THREE.Group();
    rootGroup.add(cardGroup);

    const cardW = 2.38;
    const cardH = 3.42;
    const cardThick = 0.044;

    const disposables: { dispose: () => void }[] = [];
    const track = <T extends { dispose: () => void }>(obj: T): T => {
      disposables.push(obj);
      return obj;
    };

    const foilGratingTex = track(createSecretFoilGratingTexture());

    const rimMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xfde68a,
        metalness: 0.86,
        roughness: 0.22,
      })
    );

    const frontCardMat = track(
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        roughness: 0.22,
        metalness: 0.16,
        clearcoat: 0.94,
        clearcoatRoughness: 0.12,
        iridescence: 1.0,
        iridescenceIOR: 1.44,
        iridescenceThicknessRange: [130, 660],
        iridescenceThicknessMap: foilGratingTex,
      })
    );

    const backCardMat = track(
      new THREE.MeshPhysicalMaterial({
        roughness: 0.3,
        metalness: 0.18,
        clearcoat: 0.72,
        clearcoatRoughness: 0.2,
        iridescence: 0.35,
      })
    );

    // ================= LAYER 1: Base Holographic Rarity Card Slab (Z = 0) =================
    const slabGeo = track(new THREE.BoxGeometry(cardW, cardH, cardThick));
    const cardSlab = new THREE.Mesh(slabGeo, [
      rimMat,
      rimMat,
      rimMat,
      rimMat,
      frontCardMat,
      backCardMat,
    ]);
    cardGroup.add(cardSlab);

    const bezelThick = 0.055;
    const hBarGeo = track(new THREE.BoxGeometry(cardW + 0.03, bezelThick, 0.022));
    const vBarGeo = track(new THREE.BoxGeometry(bezelThick, cardH + 0.03, 0.022));
    const topRim = new THREE.Mesh(hBarGeo, rimMat);
    topRim.position.set(0, cardH / 2, cardThick / 2 + 0.008);
    const botRim = new THREE.Mesh(hBarGeo, rimMat);
    botRim.position.set(0, -cardH / 2, cardThick / 2 + 0.008);
    const leftRim = new THREE.Mesh(vBarGeo, rimMat);
    leftRim.position.set(-cardW / 2, 0, cardThick / 2 + 0.008);
    const rightRim = new THREE.Mesh(vBarGeo, rimMat);
    rightRim.position.set(cardW / 2, 0, cardThick / 2 + 0.008);
    cardGroup.add(topRim, botRim, leftRim, rightRim);

    // ================= LAYER 2: Mid-Layer Real Journal Cover Window (Z = +0.046) =================
    const artW = cardW * (576 / 720);
    const artH = cardH * (442 / 1024);
    const artCenterY = (0.5 - (222 + 442 / 2) / 1024) * cardH;

    const artGeo = track(new THREE.PlaneGeometry(artW, artH));
    const uvAttr = artGeo.attributes.uv;
    const u0 = 72 / 720;
    const u1 = 648 / 720;
    const v0 = 1 - 664 / 1024;
    const v1 = 1 - 222 / 1024;
    for (let i = 0; i < uvAttr.count; i++) {
      const origU = uvAttr.getX(i);
      const origV = uvAttr.getY(i);
      uvAttr.setXY(i, u0 + origU * (u1 - u0), v0 + origV * (v1 - v0));
    }
    uvAttr.needsUpdate = true;

    const artWindowMat = track(
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        roughness: 0.14,
        metalness: 0.06,
        clearcoat: 1.0,
        clearcoatRoughness: 0.06,
        iridescence: 0.35,
        iridescenceIOR: 1.42,
        iridescenceThicknessRange: [160, 520],
      })
    );
    const artMesh = new THREE.Mesh(artGeo, artWindowMat);
    artMesh.position.set(0, artCenterY, cardThick / 2 + 0.026);
    cardGroup.add(artMesh);

    const frameBarT = 0.046;
    const artHFrameGeo = track(new THREE.BoxGeometry(artW + frameBarT * 2, frameBarT, 0.034));
    const artVFrameGeo = track(new THREE.BoxGeometry(frameBarT, artH, 0.034));
    const afTop = new THREE.Mesh(artHFrameGeo, rimMat);
    afTop.position.set(0, artCenterY + artH / 2 + frameBarT / 2, cardThick / 2 + 0.03);
    const afBot = new THREE.Mesh(artHFrameGeo, rimMat);
    afBot.position.set(0, artCenterY - artH / 2 - frameBarT / 2, cardThick / 2 + 0.03);
    const afLeft = new THREE.Mesh(artVFrameGeo, rimMat);
    afLeft.position.set(-artW / 2 - frameBarT / 2, artCenterY, cardThick / 2 + 0.03);
    const afRight = new THREE.Mesh(artVFrameGeo, rimMat);
    afRight.position.set(artW / 2 + frameBarT / 2, artCenterY, cardThick / 2 + 0.03);
    cardGroup.add(afTop, afBot, afLeft, afRight);

    // ================= LAYER 3: Front Z-Axis Floating 3D Parts (Z = +0.10 ~ +0.14) =================
    const orbRingMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xfde68a,
        metalness: 0.92,
        roughness: 0.18,
      })
    );

    // 3A. Full-Width Unobstructed 3D Title Nameplate at Top (`y = +1.36`)
    const titleW = 2.12;
    const titleH = 0.42;
    const titleGeo = track(new THREE.BoxGeometry(titleW, titleH, 0.028));
    const titlePlaqueMat = track(
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        roughness: 0.18,
        metalness: 0.15,
        clearcoat: 0.95,
      })
    );
    const titleMesh = new THREE.Mesh(titleGeo, [
      orbRingMat,
      orbRingMat,
      orbRingMat,
      orbRingMat,
      titlePlaqueMat,
      orbRingMat,
    ]);
    const titleY = (0.5 - 95 / 1024) * cardH;
    titleMesh.position.set(0, titleY, cardThick / 2 + 0.088);
    cardGroup.add(titleMesh);

    // 3B. Horizontal Row Below Title (`y = +1.01`):
    //     Left side -> 3D Gold Stars (`★` 2~6); Right side -> Horizontal 3D Quartile Plaque (`1区 · TOP`)!
    const starRowY = (0.5 - 186 / 1024) * cardH;
    const starOrbGeo = track(new THREE.CylinderGeometry(0.066, 0.066, 0.018, 24));
    starOrbGeo.rotateX(Math.PI / 2);
    const starOrbMat = track(
      new THREE.MeshPhysicalMaterial({
        color: 0xdc2626,
        roughness: 0.18,
        metalness: 0.25,
        clearcoat: 1.0,
        emissive: 0x450a0a,
        emissiveIntensity: 0.45,
      })
    );
    const starGeo = track(createFivePointStarGeometry());
    const starGoldMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xfde047,
        metalness: 0.9,
        roughness: 0.16,
        emissive: 0x78350f,
        emissiveIntensity: 0.24,
      })
    );

    const starGroups: THREE.Group[] = [];
    for (let i = 0; i < 6; i++) {
      const sg = new THREE.Group();
      const orbMesh = new THREE.Mesh(starOrbGeo, starOrbMat);
      const starMesh = new THREE.Mesh(starGeo, starGoldMat);
      starMesh.position.z = 0.008;
      sg.add(orbMesh, starMesh);
      sg.position.set(-0.96 + i * 0.15, starRowY, cardThick / 2 + 0.105);
      cardGroup.add(sg);
      starGroups.push(sg);
    }

    // 3C. Horizontal 3D Beveled Quartile Badge (`[★ 1区 · TOP]` / `[★ 2区]` / `[★ 3区]`) at Top-Right!
    const hBadgeW = 0.88;
    const hBadgeH = 0.23;
    const hBadgeGeo = track(new THREE.BoxGeometry(hBadgeW, hBadgeH, 0.032));
    const horizBadgeMat = track(
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        roughness: 0.16,
        metalness: 0.2,
        clearcoat: 0.96,
      })
    );
    const horizBadgeMesh = new THREE.Mesh(hBadgeGeo, [
      orbRingMat,
      orbRingMat,
      orbRingMat,
      orbRingMat,
      horizBadgeMat,
      orbRingMat,
    ]);
    const hBadgeEdges = track(new THREE.EdgesGeometry(hBadgeGeo));
    const plaqueWireMat = track(
      new THREE.LineBasicMaterial({
        color: 0xfde68a,
        transparent: true,
        opacity: 0.9,
      })
    );
    const horizBadgeGroup = new THREE.Group();
    horizBadgeGroup.add(horizBadgeMesh, new THREE.LineSegments(hBadgeEdges, plaqueWireMat));
    horizBadgeGroup.position.set(0.62, starRowY, cardThick / 2 + 0.128);
    cardGroup.add(horizBadgeGroup);

    // 3D. Bottom-Right Extruded Venue + Impact Factor Plaque (`Nature · IF 64.8`)
    const plaqueW = 1.46;
    const plaqueH = 0.34;
    const plaqueGeo = track(new THREE.BoxGeometry(plaqueW, plaqueH, 0.034));
    const plaqueFrontMat = track(
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        roughness: 0.18,
        metalness: 0.28,
        clearcoat: 0.92,
      })
    );
    const plaqueMesh = new THREE.Mesh(plaqueGeo, [
      orbRingMat,
      orbRingMat,
      orbRingMat,
      orbRingMat,
      plaqueFrontMat,
      orbRingMat,
    ]);
    const plaqueEdges = track(new THREE.EdgesGeometry(plaqueGeo));
    const plaqueWire = new THREE.LineSegments(plaqueEdges, plaqueWireMat);
    const plaqueGroup = new THREE.Group();
    plaqueGroup.add(plaqueMesh, plaqueWire);
    plaqueGroup.position.set(0.32, -1.36, cardThick / 2 + 0.126);
    cardGroup.add(plaqueGroup);

    // Holographic Outer Wireframe Aura
    const auraGeo = track(new THREE.BoxGeometry(cardW + 0.12, cardH + 0.12, 0.14));
    const auraEdges = track(new THREE.EdgesGeometry(auraGeo));
    const plinthRingMat = track(
      new THREE.LineBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: 0.26,
      })
    );
    const auraWire = new THREE.LineSegments(auraEdges, plinthRingMat);
    cardGroup.add(auraWire);

    // Ground Contact Shadow + Rotating Arcane Summon Circle Plinth
    const shadowTex = track(createShadowDiscTexture());
    const shadowGeo = track(new THREE.PlaneGeometry(2.8, 1.7));
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = track(
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.72,
      })
    );
    const shadowDisc = new THREE.Mesh(shadowGeo, shadowMat);
    shadowDisc.position.set(0, -1.88, 0);
    rootGroup.add(shadowDisc);

    const summonCircleGroup = new THREE.Group();
    const ring1Geo = track(new THREE.RingGeometry(1.02, 1.05, 48));
    ring1Geo.rotateX(-Math.PI / 2);
    const ring2Geo = track(new THREE.RingGeometry(0.68, 0.7, 6));
    ring2Geo.rotateX(-Math.PI / 2);
    const ringMeshMat = track(
      new THREE.MeshBasicMaterial({
        color: 0xfde68a,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.28,
      })
    );
    summonCircleGroup.add(
      new THREE.Mesh(ring1Geo, ringMeshMat),
      new THREE.Mesh(ring2Geo, ringMeshMat)
    );
    summonCircleGroup.position.set(0, -1.9, 0);
    rootGroup.add(summonCircleGroup);

    handlesRef.current = {
      renderer,
      frontCardMat,
      backCardMat,
      artWindowMat,
      titlePlaqueMat,
      horizBadgeMat,
      rimMat,
      orbRingMat,
      plaqueFrontMat,
      plaqueWireMat,
      starGroups,
      holoLight,
      plinthRingMat,
    };

    let disposed = false;
    const resizeObserver = new ResizeObserver(() => {
      if (!container || disposed) return;
      const w = Math.max(180, container.clientWidth);
      const h = Math.max(220, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    });
    resizeObserver.observe(container);

    let rafId = 0;
    const clock = new THREE.Clock();

    const animate = () => {
      if (disposed) return;
      rafId = requestAnimationFrame(animate);
      const elapsed = clock.getElapsedTime();
      const s = stateRef.current;

      const idleY = s.isDragging ? 0 : Math.sin(elapsed * 1.2) * 0.075;
      const idleX = s.isDragging ? 0 : Math.cos(elapsed * 0.9) * 0.03;
      const floatY = Math.sin(elapsed * 1.65) * 0.048;

      s.currentRotY += (s.targetRotY + idleY - s.currentRotY) * 0.11;
      s.currentRotX += (s.targetRotX + idleX - s.currentRotX) * 0.11;
      s.scalePop += (1 - s.scalePop) * 0.14;

      cardGroup.rotation.y = s.currentRotY;
      cardGroup.rotation.x = s.currentRotX;
      cardGroup.position.y = floatY - 0.02;
      cardGroup.scale.setScalar(s.scalePop);

      holoLight.position.x = Math.sin(elapsed * 1.6 + s.currentRotY * 2.2) * 3.1;
      holoLight.position.y = Math.cos(elapsed * 1.1 - s.currentRotX * 2.0) * 2.4;

      const hoverPulse = Math.sin(elapsed * 2.4) * 0.007;
      titleMesh.position.z = cardThick / 2 + 0.088 + hoverPulse * 0.6;
      horizBadgeGroup.position.z = cardThick / 2 + 0.128 + hoverPulse;
      plaqueGroup.position.z = cardThick / 2 + 0.126 + hoverPulse;
      starGroups.forEach((sg, idx) => {
        sg.position.z = cardThick / 2 + 0.105 + Math.sin(elapsed * 2.6 + idx * 0.45) * 0.006;
      });

      summonCircleGroup.rotation.y = elapsed * 0.35;
      shadowDisc.scale.setScalar(1 - floatY * 0.32);

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      disposed = true;
      handlesRef.current = null;
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      frontCardMat.map?.dispose();
      backCardMat.map?.dispose();
      titlePlaqueMat.map?.dispose();
      horizBadgeMat.map?.dispose();
      plaqueFrontMat.map?.dispose();
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
    };
  }, []);

  useEffect(() => {
    const h = handlesRef.current;
    if (!h) return;

    stateRef.current.currentRotY = 0.52;
    stateRef.current.targetRotY = -0.18;
    stateRef.current.targetRotX = 0.09;
    stateRef.current.scalePop = 0.93;

    const z = book.zotero;
    const rarity: PaperRarity = z?.rarity ?? 'emerald-spell';
    const cfg = RARITY_CONFIG[rarity];
    const stars = Math.min(6, Math.max(2, z?.starLevel ?? 3));
    const maxAniso = Math.min(8, h.renderer.capabilities.getMaxAnisotropy());

    const foilColor = new THREE.Color(cfg.foilHex);
    const accentColor = new THREE.Color(cfg.accentColor);

    h.rimMat.color.copy(foilColor);
    h.orbRingMat.color.copy(foilColor);
    h.plaqueWireMat.color.copy(foilColor);
    h.plinthRingMat.color.copy(foilColor);
    h.holoLight.color.copy(accentColor).lerp(new THREE.Color(0xffffff), 0.35);

    const iridStrength: Record<PaperRarity, number> = {
      'gold-secret': 1.0,
      'ultra-gold': 0.88,
      'silver-rare': 0.82,
      'sapphire-rare': 0.72,
      'emerald-spell': 0.58,
    };
    h.frontCardMat.iridescence = iridStrength[rarity];
    h.artWindowMat.iridescence = Math.min(0.45, iridStrength[rarity] * 0.45);

    h.starGroups.forEach((sg, idx) => {
      sg.visible = idx < stars;
    });

    // Crisp Full-Width 3D Title Nameplate
    const nextTitleTex = createTitlePlaqueTexture(book);
    nextTitleTex.anisotropy = maxAniso;
    h.titlePlaqueMat.map?.dispose();
    h.titlePlaqueMat.map = nextTitleTex;
    h.titlePlaqueMat.needsUpdate = true;

    // Crisp Horizontal Top-Right 3D Quartile Plaque (`1区 · TOP` / `2区` / `3区`)
    const nextBadgeTex = createHorizontalQuartileBadgeTexture(book);
    nextBadgeTex.anisotropy = maxAniso;
    h.horizBadgeMat.map?.dispose();
    h.horizBadgeMat.map = nextBadgeTex;
    h.horizBadgeMat.needsUpdate = true;

    // Crisp Bottom-Right 3D Venue + IF Plaque
    const nextPlaqueTex = createIfPlaqueTexture(book);
    nextPlaqueTex.anisotropy = maxAniso;
    h.plaqueFrontMat.map?.dispose();
    h.plaqueFrontMat.map = nextPlaqueTex;
    h.plaqueFrontMat.needsUpdate = true;

    // Card Back
    const nextBackTex = createAcademicCardBackTexture(rarity);
    h.backCardMat.map?.dispose();
    h.backCardMat.map = nextBackTex;
    h.backCardMat.needsUpdate = true;

    let cancelled = false;
    if (coverUrl) {
      const loader = new THREE.TextureLoader();
      loader.load(coverUrl, (tex) => {
        if (cancelled || !handlesRef.current) {
          tex.dispose();
          return;
        }
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = maxAniso;
        h.frontCardMat.map?.dispose();
        h.frontCardMat.map = tex;
        h.frontCardMat.needsUpdate = true;

        h.artWindowMat.map = tex;
        h.artWindowMat.needsUpdate = true;
      });
    } else {
      h.frontCardMat.map?.dispose();
      h.frontCardMat.map = null;
      h.artWindowMat.map = null;
      h.frontCardMat.needsUpdate = true;
      h.artWindowMat.needsUpdate = true;
    }

    return () => {
      cancelled = true;
    };
  }, [
    book.id,
    book.title,
    book.zotero?.rarity,
    book.zotero?.starLevel,
    book.zotero?.impactFactor,
    book.zotero?.quartile,
    book.zotero?.casQuartile,
    book.zotero?.jcrQuartile,
    book.zotero?.ccfRank,
    book.zotero?.publicationTitle,
    book.zotero?.isTop,
    coverUrl,
  ]);

  const flipCard = () => {
    const cur = stateRef.current.targetRotY;
    const showingBack = Math.cos(cur) < 0;
    stateRef.current.targetRotY = showingBack ? -0.18 : Math.PI - 0.18;
    stateRef.current.targetRotX = 0.08;
  };

  const lastTapRef = useRef(0);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const now = performance.now();
    if (now - lastTapRef.current < 300) {
      flipCard();
      lastTapRef.current = 0;
      return;
    }
    lastTapRef.current = now;
    e.currentTarget.setPointerCapture(e.pointerId);
    stateRef.current.isDragging = true;
    stateRef.current.lastX = e.clientX;
    stateRef.current.lastY = e.clientY;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!stateRef.current.isDragging) return;
    const dx = e.clientX - stateRef.current.lastX;
    const dy = e.clientY - stateRef.current.lastY;
    stateRef.current.lastX = e.clientX;
    stateRef.current.lastY = e.clientY;
    stateRef.current.targetRotY += dx * 0.012;
    stateRef.current.targetRotX = Math.max(
      -0.6,
      Math.min(0.65, stateRef.current.targetRotX + dy * 0.008)
    );
  };

  const handlePointerUp = () => {
    stateRef.current.isDragging = false;
  };

  return (
    <div className="relative h-full w-full overflow-hidden select-none">
      <div
        ref={containerRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onDoubleClick={flipCard}
        className="h-full w-full overflow-hidden cursor-grab active:cursor-grabbing"
        title="拖拽旋转检视横向立体分区铭牌与期刊真实封面 · 双击翻转法阵卡背"
      />
      <div className="pointer-events-none absolute bottom-1.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border border-amber-300/25 bg-black/70 px-3 py-0.5 font-mono text-[10px] tracking-wider text-amber-200/85 backdrop-blur-sm">
        拖拽检视立体悬浮标题与全息闪膜 · 双击翻面
      </div>
    </div>
  );
};
