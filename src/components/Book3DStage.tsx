import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import type { BookMeta } from '../types';

interface Book3DStageProps {
  book: BookMeta;
  coverUrl: string | null;
}

const SERIF_FONT =
  '"Songti SC", "STSong", "Noto Serif SC", "Source Han Serif SC", Georgia, serif';

function createPaperBlockTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#F2ECE0';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Realistic layered paper sheet striations + subtle gilded top edge tint
  for (let x = 0; x < canvas.width; x += 2) {
    ctx.fillStyle =
      x % 4 === 0 ? 'rgba(115, 98, 78, 0.16)' : 'rgba(255, 253, 247, 0.45)';
    ctx.fillRect(x, 0, 1, canvas.height);
  }

  // Ambient occlusion shadow tucked beneath hardcover overhang boards
  const edgeGrad = ctx.createLinearGradient(0, 0, canvas.width, 0);
  edgeGrad.addColorStop(0, 'rgba(28, 22, 16, 0.34)');
  edgeGrad.addColorStop(0.12, 'rgba(28, 22, 16, 0.04)');
  edgeGrad.addColorStop(0.88, 'rgba(28, 22, 16, 0.04)');
  edgeGrad.addColorStop(1, 'rgba(28, 22, 16, 0.34)');
  ctx.fillStyle = edgeGrad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createShadowDiscTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 120);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.62)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.22)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(canvas);
}

function createSpineTexture(book: BookMeta): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 144;
  canvas.height = 820;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
  grad.addColorStop(0, book.accentColor);
  grad.addColorStop(0.65, '#161B26');
  grad.addColorStop(1, '#090C12');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Classical raised hardcover headband & French-groove gold foil bands
  const gold = '#E6C789';
  ctx.fillStyle = gold;
  ctx.fillRect(0, 26, canvas.width, 3);
  ctx.fillRect(0, 88, canvas.width, 2);
  ctx.fillRect(0, canvas.height - 76, canvas.width, 2);
  ctx.fillRect(0, canvas.height - 28, canvas.width, 3);

  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(10, 0, 2, canvas.height);
  ctx.fillRect(canvas.width - 12, 0, 2, canvas.height);

  // Format badge at top of spine
  ctx.fillStyle = gold;
  ctx.font = '700 16px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(book.format.toUpperCase(), canvas.width / 2, 58);

  const chars = Array.from(book.title.trim()).slice(0, 15);
  const isMostlyAscii = book.title.replace(/[\x00-\x7F]/g, '').length < book.title.length * 0.3;

  if (isMostlyAscii) {
    ctx.save();
    ctx.translate(canvas.width / 2, 420);
    ctx.rotate(Math.PI / 2);
    ctx.fillStyle = '#FAF2E1';
    ctx.font = `700 25px ${SERIF_FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(book.title.slice(0, 28), 0, 0);
    ctx.restore();
  } else {
    ctx.fillStyle = '#FAF2E1';
    ctx.font = `700 28px ${SERIF_FONT}`;
    ctx.textAlign = 'center';
    chars.forEach((ch, idx) => {
      ctx.fillText(ch, canvas.width / 2, 132 + idx * 38);
    });
  }

  ctx.fillStyle = 'rgba(230, 199, 137, 0.78)';
  ctx.font = '600 13px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('CODEX', canvas.width / 2, canvas.height - 52);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBackCoverTexture(book: BookMeta): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 420;
  canvas.height = 596;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
  grad.addColorStop(0, '#141924');
  grad.addColorStop(0.6, book.accentColor + '55');
  grad.addColorStop(1, '#080B11');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = 'rgba(230, 199, 137, 0.5)';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(26, 26, canvas.width - 52, canvas.height - 52);

  ctx.fillStyle = '#F5EDE0';
  ctx.font = `700 20px ${SERIF_FONT}`;
  ctx.fillText(book.title.slice(0, 18), 48, 74);

  ctx.fillStyle = 'rgba(245, 237, 224, 0.55)';
  ctx.font = '400 13px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(`FORMAT // ${book.format.toUpperCase()}`, 48, 110);
  ctx.fillText(`VOLUME // ${book.metricLabel}`, 48, 132);

  // Ex-Libris colophon seal
  ctx.strokeStyle = 'rgba(230, 199, 137, 0.45)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(canvas.width / 2, canvas.height / 2 + 20, 52, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(230, 199, 137, 0.65)';
  ctx.font = 'italic 14px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('Ex Libris · Expo', canvas.width / 2, canvas.height / 2 + 25);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface SceneHandles {
  renderer: THREE.WebGLRenderer;
  paperMesh: THREE.Mesh;
  frontBoard: THREE.Mesh;
  backBoard: THREE.Mesh;
  spineRidge: THREE.Mesh;
  auraWireframe: THREE.LineSegments;
  spineMat: THREE.MeshPhysicalMaterial;
  frontFaceMat: THREE.MeshPhysicalMaterial;
  backFaceMat: THREE.MeshPhysicalMaterial;
  boardEdgeMat: THREE.MeshStandardMaterial;
  auraMat: THREE.LineBasicMaterial;
  rimLight: THREE.PointLight;
}

/**
 * Multi-Part Physical Hardcover 3D Model:
 * 1. Front & Back rigid cover boards (with satin clearcoat specular sheen + cream endpapers)
 * 2. Recessed inner cream paper block (authentic hardcover overhang "飘口" step!)
 * 3. Rounded curved hardcover spine backstrip with gold headband foil
 * 4. Soft ground contact shadow + orbital CAD plinth
 */
export const Book3DStage: React.FC<Book3DStageProps> = ({ book, coverUrl }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const handlesRef = useRef<SceneHandles | null>(null);
  const stateRef = useRef({
    isDragging: false,
    lastX: 0,
    lastY: 0,
    targetRotY: -0.4,
    targetRotX: 0.16,
    currentRotY: 0.82,
    currentRotX: 0.24,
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
    renderer.toneMappingExposure = 1.16;

    const width = container.clientWidth || 360;
    const height = container.clientHeight || 340;
    renderer.setSize(width, height, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 50);
    camera.position.set(0, 0.18, 6.4);
    camera.lookAt(0, -0.05, 0);

    // Warm gallery lighting with specular sheen highlight light
    const ambient = new THREE.AmbientLight(0xfff8ed, 1.05);
    scene.add(ambient);

    const keyLight = new THREE.DirectionalLight(0xfffaf0, 2.05);
    keyLight.position.set(3.4, 4.8, 5.6);
    scene.add(keyLight);

    const sheenLight = new THREE.DirectionalLight(0xe0f2fe, 0.95);
    sheenLight.position.set(-3.8, 2.2, 4.2);
    scene.add(sheenLight);

    const rimLight = new THREE.PointLight(0xd8a46f, 3.4, 12);
    rimLight.position.set(-2.4, -1.5, 2.5);
    scene.add(rimLight);

    const rootGroup = new THREE.Group();
    scene.add(rootGroup);

    const bookGroup = new THREE.Group();
    rootGroup.add(bookGroup);

    const bookW = 2.22;
    const bookH = 3.14;
    const boardThick = 0.036;

    // Shared materials
    const paperTex = createPaperBlockTexture();
    const paperMat = new THREE.MeshStandardMaterial({
      map: paperTex,
      roughness: 0.82,
      metalness: 0.02,
    });
    const endpaperMat = new THREE.MeshStandardMaterial({
      color: 0xece3d2,
      roughness: 0.78,
      metalness: 0.02,
    });
    const boardEdgeMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.45,
      metalness: 0.12,
    });
    const frontFaceMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.3,
      metalness: 0.04,
      clearcoat: 0.52,
      clearcoatRoughness: 0.24,
    });
    const backFaceMat = new THREE.MeshPhysicalMaterial({
      roughness: 0.4,
      metalness: 0.05,
      clearcoat: 0.32,
      clearcoatRoughness: 0.3,
    });
    const spineMat = new THREE.MeshPhysicalMaterial({
      roughness: 0.38,
      metalness: 0.08,
      clearcoat: 0.35,
      clearcoatRoughness: 0.28,
    });

    // 1. Recessed Inner Paper Block (creates real hardcover overhang lip on top, bottom & right!)
    const paperGeo = new THREE.BoxGeometry(bookW - 0.085, bookH - 0.12, 1.0);
    const paperMesh = new THREE.Mesh(paperGeo, paperMat);
    paperMesh.position.x = 0.018;
    bookGroup.add(paperMesh);

    // 2. Rigid Front Hardcover Board (+Z)
    const boardGeo = new THREE.BoxGeometry(bookW, bookH, boardThick);
    // Box faces: +X, -X, +Y, -Y, +Z (outer cover), -Z (inner cream endpaper)
    const frontBoard = new THREE.Mesh(boardGeo, [
      boardEdgeMat,
      boardEdgeMat,
      boardEdgeMat,
      boardEdgeMat,
      frontFaceMat,
      endpaperMat,
    ]);
    bookGroup.add(frontBoard);

    // 3. Rigid Back Hardcover Board (-Z)
    // Box faces: +X, -X, +Y, -Y, +Z (inner cream endpaper), -Z (outer back cover)
    const backBoard = new THREE.Mesh(boardGeo, [
      boardEdgeMat,
      boardEdgeMat,
      boardEdgeMat,
      boardEdgeMat,
      endpaperMat,
      backFaceMat,
    ]);
    bookGroup.add(backBoard);

    // 4. Rounded Hardcover Spine Backstrip (-X)
    // Half-cylinder curved outward along -X with unit Z diameter = 1.0 (scaled dynamically by spineDepth!)
    const spineGeo = new THREE.CylinderGeometry(
      0.5,
      0.5,
      bookH,
      20,
      1,
      false,
      Math.PI,
      Math.PI
    );
    // Cylinder UVs wrap cleanly along curved spine surface
    const spineRidge = new THREE.Mesh(spineGeo, spineMat);
    spineRidge.position.x = -bookW / 2 + 0.015;
    spineRidge.scale.set(0.14, 1, 0.32);
    bookGroup.add(spineRidge);

    // Subtle CAD bounding aura
    const auraGeo = new THREE.BoxGeometry(bookW + 0.08, bookH + 0.08, 1.0);
    const auraEdges = new THREE.EdgesGeometry(auraGeo);
    const auraMat = new THREE.LineBasicMaterial({
      color: 0xd8a46f,
      transparent: true,
      opacity: 0.22,
    });
    const auraWireframe = new THREE.LineSegments(auraEdges, auraMat);
    bookGroup.add(auraWireframe);

    // Soft ground contact shadow disc + wireframe plinth
    const shadowTex = createShadowDiscTexture();
    const shadowGeo = new THREE.PlaneGeometry(2.8, 1.8);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.75,
    });
    const shadowDisc = new THREE.Mesh(shadowGeo, shadowMat);
    shadowDisc.position.set(0, -1.86, 0);
    rootGroup.add(shadowDisc);

    const plinthGeo = new THREE.BoxGeometry(2.55, 0.14, 1.65);
    const plinthEdges = new THREE.EdgesGeometry(plinthGeo);
    const plinthMat = new THREE.LineBasicMaterial({
      color: 0xf4e4c8,
      transparent: true,
      opacity: 0.22,
    });
    const plinth = new THREE.LineSegments(plinthEdges, plinthMat);
    plinth.position.set(0, -1.96, 0);
    plinth.rotation.y = -0.32;
    rootGroup.add(plinth);

    handlesRef.current = {
      renderer,
      paperMesh,
      frontBoard,
      backBoard,
      spineRidge,
      auraWireframe,
      spineMat,
      frontFaceMat,
      backFaceMat,
      boardEdgeMat,
      auraMat,
      rimLight,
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

      const idleY = s.isDragging ? 0 : Math.sin(elapsed * 1.1) * 0.065;
      const floatY = Math.sin(elapsed * 1.55) * 0.05;

      s.currentRotY += (s.targetRotY + idleY - s.currentRotY) * 0.11;
      s.currentRotX += (s.targetRotX - s.currentRotX) * 0.11;
      s.scalePop += (1 - s.scalePop) * 0.14;

      bookGroup.rotation.y = s.currentRotY;
      bookGroup.rotation.x = s.currentRotX;
      bookGroup.position.y = floatY + 0.06;
      bookGroup.scale.setScalar(s.scalePop);

      shadowDisc.scale.setScalar(1 - floatY * 0.35);
      plinth.rotation.y = -0.32 + Math.sin(elapsed * 0.5) * 0.04;
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      disposed = true;
      handlesRef.current = null;
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      paperGeo.dispose();
      boardGeo.dispose();
      spineGeo.dispose();
      auraGeo.dispose();
      auraEdges.dispose();
      shadowGeo.dispose();
      plinthGeo.dispose();
      plinthEdges.dispose();
      paperTex.dispose();
      shadowTex.dispose();
      spineMat.map?.dispose();
      backFaceMat.map?.dispose();
      frontFaceMat.map?.dispose();
      paperMat.dispose();
      endpaperMat.dispose();
      boardEdgeMat.dispose();
      spineMat.dispose();
      frontFaceMat.dispose();
      backFaceMat.dispose();
      auraMat.dispose();
      shadowMat.dispose();
      plinthMat.dispose();
      renderer.dispose();
    };
  }, []);

  // Fast <1ms physical thickness & cover texture swap
  useEffect(() => {
    const h = handlesRef.current;
    if (!h) return;

    stateRef.current.currentRotY = 0.68;
    stateRef.current.targetRotY = -0.4;
    stateRef.current.targetRotX = 0.16;
    stateRef.current.scalePop = 0.93;

    const totalDepth = 0.2 + Math.min(1, Math.max(0.14, book.thicknessRatio)) * 0.42;
    const boardThick = 0.036;
    const paperDepth = Math.max(0.1, totalDepth - boardThick * 1.6);

    h.paperMesh.scale.z = paperDepth;
    h.frontBoard.position.z = totalDepth / 2 - boardThick / 2;
    h.backBoard.position.z = -(totalDepth / 2 - boardThick / 2);
    h.spineRidge.scale.set(Math.min(0.18, totalDepth * 0.34), 1, totalDepth);
    h.auraWireframe.scale.z = totalDepth + 0.08;

    const accent = new THREE.Color(book.accentColor);
    h.rimLight.color.copy(accent);
    h.auraMat.color.copy(accent);
    h.boardEdgeMat.color.copy(accent).multiplyScalar(0.55);

    const nextSpine = createSpineTexture(book);
    h.spineMat.map?.dispose();
    h.spineMat.map = nextSpine;
    h.spineMat.needsUpdate = true;

    const nextBack = createBackCoverTexture(book);
    h.backFaceMat.map?.dispose();
    h.backFaceMat.map = nextBack;
    h.backFaceMat.needsUpdate = true;

    let cancelled = false;
    if (coverUrl) {
      const loader = new THREE.TextureLoader();
      loader.load(coverUrl, (tex) => {
        if (cancelled || !handlesRef.current) {
          tex.dispose();
          return;
        }
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = Math.min(8, h.renderer.capabilities.getMaxAnisotropy());
        h.frontFaceMat.map?.dispose();
        h.frontFaceMat.map = tex;
        h.frontFaceMat.needsUpdate = true;
      });
    } else {
      h.frontFaceMat.map?.dispose();
      h.frontFaceMat.map = null;
      h.frontFaceMat.needsUpdate = true;
    }

    return () => {
      cancelled = true;
    };
  }, [
    book.id,
    book.title,
    book.accentColor,
    book.format,
    book.metricLabel,
    book.thicknessRatio,
    coverUrl,
  ]);

  const lastTapRef = useRef(0);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const now = performance.now();
    if (now - lastTapRef.current < 320) {
      const cur = stateRef.current.targetRotY;
      stateRef.current.targetRotY = cur < 0 ? 0.56 : -0.4;
      stateRef.current.targetRotX = 0.16;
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
    stateRef.current.targetRotY += dx * 0.011;
    stateRef.current.targetRotX = Math.max(
      -0.55,
      Math.min(0.65, stateRef.current.targetRotX + dy * 0.008)
    );
  };

  const handlePointerUp = () => {
    stateRef.current.isDragging = false;
  };

  const handleDoubleClick = () => {
    const cur = stateRef.current.targetRotY;
    stateRef.current.targetRotY = cur < 0 ? 0.48 : -0.4;
    stateRef.current.targetRotX = 0.16;
  };

  return (
    <div className="relative h-full w-full overflow-hidden select-none">
      <div
        ref={containerRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onDoubleClick={handleDoubleClick}
        className="h-full w-full overflow-hidden cursor-grab active:cursor-grabbing"
        title="按住拖拽可 360° 旋转检视精装飘口与圆脊，双击切换书脊/书口视角"
      />
      <div className="pointer-events-none absolute bottom-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border border-white/10 bg-black/55 px-3 py-0.5 font-mono text-[10px] tracking-wider text-amber-100/55 backdrop-blur-sm">
        拖拽检视精装飘口与圆脊 · 双击翻转
      </div>
    </div>
  );
};
