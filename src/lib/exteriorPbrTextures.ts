"use client";

import * as THREE from "three";

export interface ExteriorTextureBundle {
  asphaltMap: THREE.CanvasTexture;
  asphaltRoughnessMap: THREE.CanvasTexture;
  asphaltNormalMap: THREE.CanvasTexture;

  concreteMap: THREE.CanvasTexture;
  concreteRoughnessMap: THREE.CanvasTexture;
  concreteNormalMap: THREE.CanvasTexture;

  brickMap: THREE.CanvasTexture;
  brickRoughnessMap: THREE.CanvasTexture;
  brickNormalMap: THREE.CanvasTexture;

  createBrickVariant: (repeatX: number, repeatY: number) => {
    map: THREE.CanvasTexture;
    roughnessMap: THREE.CanvasTexture;
    normalMap: THREE.CanvasTexture;
  };
  createCladdingVariant: (repeatX: number, repeatY: number) => {
    map: THREE.CanvasTexture;
    roughnessMap: THREE.CanvasTexture;
    normalMap: THREE.CanvasTexture;
  };
  createStoneVariant: (repeatX: number, repeatY: number) => {
    map: THREE.CanvasTexture;
    roughnessMap: THREE.CanvasTexture;
    normalMap: THREE.CanvasTexture;
  };
  createStuccoVariant: (repeatX: number, repeatY: number) => {
    map: THREE.CanvasTexture;
    roughnessMap: THREE.CanvasTexture;
    normalMap: THREE.CanvasTexture;
  };
  createPrecastConcreteVariant: (repeatX: number, repeatY: number) => {
    map: THREE.CanvasTexture;
    roughnessMap: THREE.CanvasTexture;
    normalMap: THREE.CanvasTexture;
  };
  createFasciaCompositeVariant: (repeatX: number, repeatY: number) => {
    map: THREE.CanvasTexture;
    roughnessMap: THREE.CanvasTexture;
    normalMap: THREE.CanvasTexture;
  };
  createCedarSlatVariant: (repeatX: number, repeatY: number) => {
    map: THREE.CanvasTexture;
    roughnessMap: THREE.CanvasTexture;
    normalMap: THREE.CanvasTexture;
  };
  awningMap: THREE.CanvasTexture;
  awningNormalMap: THREE.CanvasTexture;
  adaStallMap: THREE.CanvasTexture;
  adaAccessAisleMap: THREE.CanvasTexture;
  mulchMap: THREE.CanvasTexture;
  mulchRoughnessMap: THREE.CanvasTexture;
  mulchNormalMap: THREE.CanvasTexture;
  roofMembraneMap: THREE.CanvasTexture;
  roofMembraneRoughnessMap: THREE.CanvasTexture;
  roofMembraneNormalMap: THREE.CanvasTexture;

  stallLineMap: THREE.CanvasTexture;
  driveArrowMap: THREE.CanvasTexture;
  curbYellowMap: THREE.CanvasTexture;
  exteriorMatMap: THREE.CanvasTexture;
  exteriorMatNormalMap: THREE.CanvasTexture;
  aoStripMap: THREE.CanvasTexture;
  rectShadowMap: THREE.CanvasTexture;
  returnDropFrontMap: THREE.CanvasTexture;

  roadMap: THREE.CanvasTexture;
  roadRoughnessMap: THREE.CanvasTexture;
  roadNormalMap: THREE.CanvasTexture;
  createRoadVariant: (repeatX: number) => {
    map: THREE.CanvasTexture;
    roughnessMap: THREE.CanvasTexture;
    normalMap: THREE.CanvasTexture;
  };

  stadiumHatchMap: THREE.CanvasTexture;
  noParkingTriMap: THREE.CanvasTexture;
  speedBumpMap: THREE.CanvasTexture;
  turnArrowMap: THREE.CanvasTexture;

  vinylNormalMap: THREE.CanvasTexture;
  vinylRoughnessMap: THREE.CanvasTexture;
  wheatpasteRoughnessMap: THREE.CanvasTexture;

  lightboxFallbacks: THREE.CanvasTexture[];
  landscapeFallbacks: THREE.CanvasTexture[];

  dispose: () => void;
}

let activeExteriorMaxDim: number | undefined;
let activeExteriorAnisotropy = 6;

function makeCanvas(
  w: number,
  h: number
): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const maxDim = activeExteriorMaxDim;
  const c = document.createElement("canvas");
  if (maxDim && Math.max(w, h) > maxDim) {
    const scale = maxDim / Math.max(w, h);
    c.width = Math.max(1, Math.round(w * scale));
    c.height = Math.max(1, Math.round(h * scale));
    const ctx = c.getContext("2d")!;
    ctx.scale(scale, scale);
    return [c, ctx];
  }
  c.width = w;
  c.height = h;
  return [c, c.getContext("2d")!];
}

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * Converts a grayscale heightfield canvas into a tileable tangent-space normal
 * map using a 3x3 Sobel filter with wrap-around edge sampling.
 * Note: Three.js CanvasTexture uses flipY = true by default, so +canvasY maps
 * to -V in UV space; ny is computed with matching sign for right-handed normals.
 */
function heightCanvasToNormalCanvas(
  heightCanvas: HTMLCanvasElement,
  strength: number
): HTMLCanvasElement {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const hCtx = heightCanvas.getContext("2d")!;
  const src = hCtx.getImageData(0, 0, w, h).data;

  const [outCanvas, outCtx] = makeCanvas(w, h);
  const outImg = outCtx.createImageData(w, h);
  const dst = outImg.data;

  const sample = (x: number, y: number): number => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return src[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dX = tr + 2 * r + br - (tl + 2 * l + bl);
      const dY = bl + 2 * b + br - (tl + 2 * t + tr);

      let nx = -dX * strength;
      let ny = dY * strength;
      let nz = 1.0;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len;
      ny /= len;
      nz /= len;

      const idx = (y * w + x) * 4;
      dst[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }

  outCtx.putImageData(outImg, 0, 0);
  return outCanvas;
}

function wrapTex(
  canvas: HTMLCanvasElement,
  opts: { srgb: boolean; repeatX?: number; repeatY?: number; anisotropy?: number }
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = Math.min(
    opts.anisotropy ?? activeExteriorAnisotropy,
    activeExteriorAnisotropy
  );
  tex.colorSpace = opts.srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (opts.repeatX !== undefined || opts.repeatY !== undefined) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(opts.repeatX ?? 1, opts.repeatY ?? 1);
  }
  tex.needsUpdate = true;
  return tex;
}

function buildRetroLightboxCanvas(
  badge: string,
  title: string,
  subtitle: string,
  accent: string,
  bgTop: string,
  bgBot: string
): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(512, 768);
  const grad = ctx.createLinearGradient(0, 0, 0, 768);
  grad.addColorStop(0, bgTop);
  grad.addColorStop(1, bgBot);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 768);

  // Subtle retro sun/aperture graphic
  ctx.save();
  ctx.beginPath();
  ctx.arc(256, 310, 145, 0, Math.PI * 2);
  const sunGrad = ctx.createLinearGradient(0, 165, 0, 455);
  sunGrad.addColorStop(0, accent);
  sunGrad.addColorStop(1, "rgba(255,255,255,0.08)");
  ctx.fillStyle = sunGrad;
  ctx.globalAlpha = 0.85;
  ctx.fill();
  ctx.restore();

  // Horizontal scan-stripe cuts across lower sun
  ctx.fillStyle = bgTop;
  for (let y = 315; y < 455; y += 18) {
    ctx.fillRect(100, y, 312, 6);
  }

  // Border frame
  ctx.strokeStyle = accent;
  ctx.lineWidth = 6;
  ctx.strokeRect(24, 24, 464, 720);
  ctx.strokeStyle = "rgba(255,255,255,0.22)";
  ctx.lineWidth = 2;
  ctx.strokeRect(36, 36, 440, 696);

  // Badge pill
  ctx.fillStyle = accent;
  ctx.fillRect(116, 66, 280, 44);
  ctx.fillStyle = "#090b10";
  ctx.font = "bold 24px monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(badge, 256, 89);

  // Headline
  ctx.fillStyle = "#f8fafc";
  ctx.font = "bold 52px sans-serif";
  const words = title.split(" ");
  let lineY = 530;
  for (const w of words) {
    ctx.fillText(w, 256, lineY);
    lineY += 58;
  }

  ctx.fillStyle = "#cbd5e1";
  ctx.font = "bold 17px monospace";
  ctx.fillText(subtitle, 256, 690, 410);

  return c;
}

/**
 * Generates high-resolution, Sobel normal-mapped PBR textures strictly for the exterior
 * parking lot, damp puddles, brushed concrete sidewalk, and running-bond brick architecture.
 */
export function createExteriorTextureBundle(options?: {
  maxTextureSize?: number;
}): ExteriorTextureBundle {
  activeExteriorMaxDim = options?.maxTextureSize;
  activeExteriorAnisotropy =
    options?.maxTextureSize && options.maxTextureSize <= 512 ? 2 : 6;
  try {
  const allTextures: THREE.CanvasTexture[] = [];
  const track = (t: THREE.CanvasTexture) => {
    allTextures.push(t);
    return t;
  };

  // ==================== 1. ASPHALT + DAMP PUDDLES (1024x1024) ====================
  const [aMapC, aCtx] = makeCanvas(1024, 1024);
  const [aRoughC, arCtx] = makeCanvas(1024, 1024);
  const [aHeightC, ahCtx] = makeCanvas(1024, 1024);
  const aRand = seededRand(8813);

  aCtx.fillStyle = "#262933";
  aCtx.fillRect(0, 0, 1024, 1024);
  arCtx.fillStyle = "#e0e0e0"; // dry ~0.88 roughness
  arCtx.fillRect(0, 0, 1024, 1024);
  ahCtx.fillStyle = "#7a7a7a";
  ahCtx.fillRect(0, 0, 1024, 1024);

  // Multi-scale organic asphalt mottling
  for (let i = 0; i < 48; i++) {
    const x = aRand() * 1024;
    const y = aRand() * 1024;
    const rad = 50 + aRand() * 120;
    const g = aCtx.createRadialGradient(x, y, 8, x, y, rad);
    const shade = aRand() > 0.5 ? "rgba(18,20,27,0.22)" : "rgba(62,67,82,0.16)";
    g.addColorStop(0, shade);
    g.addColorStop(1, "rgba(0,0,0,0)");
    aCtx.fillStyle = g;
    aCtx.beginPath();
    aCtx.arc(x, y, rad, 0, Math.PI * 2);
    aCtx.fill();
  }

  // Subtle lighter worn drive tracks horizontally
  for (const trackY of [740, 860]) {
    const trGrad = aCtx.createLinearGradient(0, trackY - 36, 0, trackY + 36);
    trGrad.addColorStop(0, "rgba(0,0,0,0)");
    trGrad.addColorStop(0.5, "rgba(74, 80, 96, 0.18)");
    trGrad.addColorStop(1, "rgba(0,0,0,0)");
    aCtx.fillStyle = trGrad;
    aCtx.fillRect(0, trackY - 36, 1024, 72);
  }

  // Fine stone aggregate grain & roughness/height speckle
  for (let i = 0; i < 48000; i++) {
    const x = Math.floor(aRand() * 1024);
    const y = Math.floor(aRand() * 1024);
    const sz = aRand() > 0.86 ? 3 : 2;
    const v = Math.floor(26 + aRand() * 44);
    aCtx.fillStyle = `rgb(${v}, ${v + 2}, ${v + 8})`;
    aCtx.fillRect(x, y, sz, sz);

    const rv = Math.floor(205 + aRand() * 45);
    arCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
    arCtx.fillRect(x, y, sz, sz);

    const hv = Math.floor(92 + aRand() * 78);
    ahCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
    ahCtx.fillRect(x, y, sz, sz);
  }

  // Tar-sealed hairline cracks
  for (let cIdx = 0; cIdx < 7; cIdx++) {
    let cx = aRand() * 1024;
    let cy = aRand() * 1024;
    let angle = aRand() * Math.PI * 2;
    aCtx.strokeStyle = "rgba(12, 13, 18, 0.78)";
    aCtx.lineWidth = 2.2;
    ahCtx.strokeStyle = "#222222";
    ahCtx.lineWidth = 2.4;
    arCtx.strokeStyle = "#6e6e6e";
    arCtx.lineWidth = 2.8;
    aCtx.beginPath();
    ahCtx.beginPath();
    arCtx.beginPath();
    aCtx.moveTo(cx, cy);
    ahCtx.moveTo(cx, cy);
    arCtx.moveTo(cx, cy);
    for (let seg = 0; seg < 14; seg++) {
      angle += (aRand() - 0.5) * 0.85;
      cx += Math.cos(angle) * 24;
      cy += Math.sin(angle) * 24;
      aCtx.lineTo(cx, cy);
      ahCtx.lineTo(cx, cy);
      arCtx.lineTo(cx, cy);
    }
    aCtx.stroke();
    ahCtx.stroke();
    arCtx.stroke();
  }

  // Irregular damp post-dusk puddles (low roughness ~0.09..0.14, smooth height, subtly darkened albedo)
  const puddles = [
    { x: 240, y: 310, rx: 105, ry: 68 },
    { x: 690, y: 460, rx: 135, ry: 78 },
    { x: 430, y: 780, rx: 118, ry: 62 },
    { x: 840, y: 210, rx: 85, ry: 54 },
  ];
  for (const pd of puddles) {
    const drawBlob = (
      ctx: CanvasRenderingContext2D,
      innerColor: string,
      outerColor: string
    ) => {
      ctx.save();
      ctx.translate(pd.x, pd.y);
      ctx.scale(1, pd.ry / pd.rx);
      const grad = ctx.createRadialGradient(0, 0, pd.rx * 0.18, 0, 0, pd.rx);
      grad.addColorStop(0, innerColor);
      grad.addColorStop(0.68, innerColor);
      grad.addColorStop(1, outerColor);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, pd.rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };
    drawBlob(aCtx, "rgba(15, 17, 24, 0.52)", "rgba(15, 17, 24, 0)");
    drawBlob(arCtx, "rgba(26, 26, 26, 0.96)", "rgba(26, 26, 26, 0)"); // ~0.10 roughness inside puddles
    drawBlob(ahCtx, "rgba(128, 128, 128, 0.92)", "rgba(128, 128, 128, 0)"); // smooth water surface
  }

  const aNormC = heightCanvasToNormalCanvas(aHeightC, 1.35);
  const asphaltMap = track(
    wrapTex(aMapC, { srgb: true, repeatX: 3.5, repeatY: 2.8, anisotropy: 8 })
  );
  const asphaltRoughnessMap = track(
    wrapTex(aRoughC, { srgb: false, repeatX: 3.5, repeatY: 2.8, anisotropy: 8 })
  );
  const asphaltNormalMap = track(
    wrapTex(aNormC, { srgb: false, repeatX: 3.5, repeatY: 2.8, anisotropy: 8 })
  );

  // ==================== 2. BRUSHED CONCRETE SIDEWALK (512x512) ====================
  const [cMapC, cCtx] = makeCanvas(512, 512);
  const [cRoughC, crCtx] = makeCanvas(512, 512);
  const [cHeightC, chCtx] = makeCanvas(512, 512);
  const cRand = seededRand(5107);

  cCtx.fillStyle = "#8a909a";
  cCtx.fillRect(0, 0, 512, 512);
  crCtx.fillStyle = "#d4d4d4";
  crCtx.fillRect(0, 0, 512, 512);
  chCtx.fillStyle = "#909090";
  chCtx.fillRect(0, 0, 512, 512);

  // Broom-brushed horizontal texture & aggregate speckle
  for (let y = 0; y < 512; y += 2) {
    const shade = Math.floor(132 + (cRand() - 0.5) * 18);
    cCtx.fillStyle = `rgb(${shade}, ${shade + 2}, ${shade + 5})`;
    cCtx.fillRect(0, y, 512, 1);
    const hVal = Math.floor(136 + (cRand() - 0.5) * 20);
    chCtx.fillStyle = `rgb(${hVal},${hVal},${hVal})`;
    chCtx.fillRect(0, y, 512, 1);
  }
  for (let i = 0; i < 8500; i++) {
    const x = Math.floor(cRand() * 512);
    const y = Math.floor(cRand() * 512);
    const v = Math.floor(110 + cRand() * 52);
    cCtx.fillStyle = `rgb(${v}, ${v + 1}, ${v + 4})`;
    cCtx.fillRect(x, y, 2, 2);
    const rv = Math.floor(195 + cRand() * 50);
    crCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
    crCtx.fillRect(x, y, 2, 2);
  }

  // Expansion joints (deep in heightfield for crisp normalMap grooves)
  for (const jx of [0, 256]) {
    cCtx.fillStyle = "rgba(42, 46, 54, 0.58)";
    cCtx.fillRect(jx, 0, 5, 512);
    chCtx.fillStyle = "#262626";
    chCtx.fillRect(jx, 0, 5, 512);
    crCtx.fillStyle = "#f0f0f0";
    crCtx.fillRect(jx, 0, 5, 512);
  }
  for (const jy of [0, 256]) {
    cCtx.fillStyle = "rgba(42, 46, 54, 0.52)";
    cCtx.fillRect(0, jy, 512, 5);
    chCtx.fillStyle = "#262626";
    chCtx.fillRect(0, jy, 512, 5);
  }

  // Subtle damp grime along back brick edge (top edge of slab texture)
  const grimeGrad = cCtx.createLinearGradient(0, 0, 0, 72);
  grimeGrad.addColorStop(0, "rgba(30, 34, 42, 0.34)");
  grimeGrad.addColorStop(1, "rgba(30, 34, 42, 0)");
  cCtx.fillStyle = grimeGrad;
  cCtx.fillRect(0, 0, 512, 72);

  const cNormC = heightCanvasToNormalCanvas(cHeightC, 2.2);
  const concreteMap = track(
    wrapTex(cMapC, { srgb: true, repeatX: 7, repeatY: 1.2, anisotropy: 6 })
  );
  const concreteRoughnessMap = track(
    wrapTex(cRoughC, { srgb: false, repeatX: 7, repeatY: 1.2, anisotropy: 6 })
  );
  const concreteNormalMap = track(
    wrapTex(cNormC, { srgb: false, repeatX: 7, repeatY: 1.2, anisotropy: 6 })
  );

  // ==================== 3. RUNNING-BOND BRICK (512x512 = ~1.6m x 0.8m real scale) ====================
  const [bMapC, bCtx] = makeCanvas(512, 512);
  const [bRoughC, brCtx] = makeCanvas(512, 512);
  const [bHeightC, bhCtx] = makeCanvas(512, 512);
  const bRand = seededRand(1997);

  // Recessed light-grey mortar base
  bCtx.fillStyle = "#8a837b";
  bCtx.fillRect(0, 0, 512, 512);
  brCtx.fillStyle = "#ececec"; // gritty matte mortar
  brCtx.fillRect(0, 0, 512, 512);
  bhCtx.fillStyle = "#262626"; // deep mortar recess
  bhCtx.fillRect(0, 0, 512, 512);

  const rows = 10;
  const cols = 4;
  const rowH = 512 / rows;
  const colW = 512 / cols;
  const mortar = 6;

  for (let r = 0; r < rows; r++) {
    const offset = r % 2 === 0 ? 0 : colW / 2;
    for (let c = -1; c <= cols; c++) {
      const x = c * colW + offset + mortar / 2;
      const y = r * rowH + mortar / 2;
      const w = colW - mortar;
      const h = rowH - mortar;

      // Natural aged clay brick palette: terracotta, russet, kiln-fired brown
      const kilnTone = bRand();
      let red: number;
      let green: number;
      let blue: number;
      if (kilnTone < 0.14) {
        // Dark kiln-fired clinker brick
        red = Math.floor(68 + bRand() * 24);
        green = Math.floor(38 + bRand() * 14);
        blue = Math.floor(34 + bRand() * 12);
      } else if (kilnTone < 0.48) {
        // Dusty russet
        red = Math.floor(118 + bRand() * 28);
        green = Math.floor(54 + bRand() * 18);
        blue = Math.floor(42 + bRand() * 14);
      } else {
        // Aged terracotta
        red = Math.floor(142 + bRand() * 32);
        green = Math.floor(66 + bRand() * 22);
        blue = Math.floor(48 + bRand() * 16);
      }

      bCtx.fillStyle = `rgb(${red}, ${green}, ${blue})`;
      bCtx.fillRect(x, y, w, h);

      // Raised brick face in heightfield + subtle per-brick tilt/bevel
      const baseH = Math.floor(188 + bRand() * 38);
      bhCtx.fillStyle = `rgb(${baseH}, ${baseH}, ${baseH})`;
      bhCtx.fillRect(x + 2, y + 2, w - 4, h - 4);
      bhCtx.fillStyle = `rgb(${baseH - 42}, ${baseH - 42}, ${baseH - 42})`;
      bhCtx.strokeStyle = "#6c6c6c";
      bhCtx.lineWidth = 2;
      bhCtx.strokeRect(x + 1, y + 1, w - 2, h - 2);

      const brVal = Math.floor(178 + bRand() * 44);
      brCtx.fillStyle = `rgb(${brVal}, ${brVal}, ${brVal})`;
      brCtx.fillRect(x, y, w, h);

      // Speckled clay surface pores inside each brick
      for (let s = 0; s < 36; s++) {
        const sx = x + 3 + bRand() * (w - 6);
        const sy = y + 3 + bRand() * (h - 6);
        const dark = bRand() > 0.45;
        bCtx.fillStyle = dark ? "rgba(25,14,12,0.22)" : "rgba(210,160,130,0.14)";
        bCtx.fillRect(sx, sy, 3, 2);
        bhCtx.fillStyle = dark ? "rgba(60,60,60,0.3)" : "rgba(240,240,240,0.2)";
        bhCtx.fillRect(sx, sy, 3, 2);
      }
    }
  }

  // Faint vertical rain-streak/soot shading
  for (let i = 0; i < 16; i++) {
    const sx = bRand() * 512;
    const sw = 12 + bRand() * 26;
    const sg = bCtx.createLinearGradient(0, 0, 0, 512);
    sg.addColorStop(0, "rgba(18, 16, 18, 0.16)");
    sg.addColorStop(0.5, "rgba(18, 16, 18, 0.05)");
    sg.addColorStop(1, "rgba(18, 16, 18, 0.14)");
    bCtx.fillStyle = sg;
    bCtx.fillRect(sx, 0, sw, 512);
  }

  const bNormC = heightCanvasToNormalCanvas(bHeightC, 2.8);
  const createBrickVariant = (repeatX: number, repeatY: number) => ({
    map: track(wrapTex(bMapC, { srgb: true, repeatX, repeatY, anisotropy: 8 })),
    roughnessMap: track(
      wrapTex(bRoughC, { srgb: false, repeatX, repeatY, anisotropy: 8 })
    ),
    normalMap: track(
      wrapTex(bNormC, { srgb: false, repeatX, repeatY, anisotropy: 8 })
    ),
  });

  // ==================== 3B. DARK CHARCOAL ARCHITECTURAL CLADDING (512x512 = 2.4m x 2.4m) ====================
  const [clMapC, clCtx] = makeCanvas(512, 512);
  const [clRoughC, clrCtx] = makeCanvas(512, 512);
  const [clHeightC, clhCtx] = makeCanvas(512, 512);
  const clRand = seededRand(2044);

  clCtx.fillStyle = "#242931";
  clCtx.fillRect(0, 0, 512, 512);
  clrCtx.fillStyle = "#cecece"; // matte powder-coated architectural ~0.81
  clrCtx.fillRect(0, 0, 512, 512);
  clhCtx.fillStyle = "#989898";
  clhCtx.fillRect(0, 0, 512, 512);

  // Panel-to-panel subtle tonal variation (2 cols x 4 rows)
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 2; c++) {
      const px = c * 256;
      const py = r * 128;
      const v = Math.floor(33 + clRand() * 10); // #21..#2b never crushed black
      clCtx.fillStyle = `rgb(${v}, ${v + 4}, ${v + 10})`;
      clCtx.fillRect(px + 3, py + 3, 250, 122);
      const rv = Math.floor(196 + clRand() * 28);
      clrCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
      clrCtx.fillRect(px + 3, py + 3, 250, 122);
    }
  }
  // Fine architectural stucco/powder-coat micro-grain
  for (let i = 0; i < 12000; i++) {
    const x = Math.floor(clRand() * 512);
    const y = Math.floor(clRand() * 512);
    const v = Math.floor(28 + clRand() * 20);
    clCtx.fillStyle = `rgb(${v}, ${v + 4}, ${v + 9})`;
    clCtx.fillRect(x, y, 2, 2);
    const hv = Math.floor(132 + clRand() * 38);
    clhCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
    clhCtx.fillRect(x, y, 2, 2);
  }
  // Recessed panel reveal seams
  for (const gx of [0, 256]) {
    clCtx.fillStyle = "#171a20";
    clCtx.fillRect(gx, 0, 5, 512);
    clhCtx.fillStyle = "#2c2c2c";
    clhCtx.fillRect(gx, 0, 5, 512);
  }
  for (const gy of [0, 128, 256, 384]) {
    clCtx.fillStyle = "#171a20";
    clCtx.fillRect(0, gy, 512, 5);
    clhCtx.fillStyle = "#2c2c2c";
    clhCtx.fillRect(0, gy, 512, 5);
  }
  const clNormC = heightCanvasToNormalCanvas(clHeightC, 2.2);
  const createCladdingVariant = (repeatX: number, repeatY: number) => ({
    map: track(wrapTex(clMapC, { srgb: true, repeatX, repeatY, anisotropy: 8 })),
    roughnessMap: track(
      wrapTex(clRoughC, { srgb: false, repeatX, repeatY, anisotropy: 8 })
    ),
    normalMap: track(
      wrapTex(clNormC, { srgb: false, repeatX, repeatY, anisotropy: 8 })
    ),
  });

  const defaultBrick = createBrickVariant(6, 3);

  // ==================== 4. WEATHERED STALL LINES, DRIVE ARROW, CURB, MAT ====================
  const [slC, slCtx] = makeCanvas(64, 256);
  const slRand = seededRand(331);
  slCtx.clearRect(0, 0, 64, 256);
  slCtx.fillStyle = "#d8d5cc";
  slCtx.fillRect(6, 0, 52, 256);
  for (let i = 0; i < 650; i++) {
    const x = Math.floor(slRand() * 64);
    const y = Math.floor(slRand() * 256);
    if (x < 14 || x > 50 || slRand() > 0.72) {
      slCtx.clearRect(x, y, 3, 4);
    }
  }
  const stallLineMap = track(wrapTex(slC, { srgb: true }));

  const [daC, daCtx] = makeCanvas(256, 256);
  const daRand = seededRand(772);
  daCtx.clearRect(0, 0, 256, 256);
  daCtx.fillStyle = "rgba(216, 213, 204, 0.72)";
  // Directional arrow pointing left (exit lane)
  daCtx.beginPath();
  daCtx.moveTo(28, 128);
  daCtx.lineTo(106, 62);
  daCtx.lineTo(106, 102);
  daCtx.lineTo(226, 102);
  daCtx.lineTo(226, 154);
  daCtx.lineTo(106, 154);
  daCtx.lineTo(106, 194);
  daCtx.closePath();
  daCtx.fill();
  // Chipped asphalt wear over paint
  for (let i = 0; i < 1400; i++) {
    daCtx.clearRect(daRand() * 256, daRand() * 256, 4, 4);
  }
  const driveArrowMap = track(wrapTex(daC, { srgb: true }));

  // Weathered safety-yellow curb face
  const [cyC, cyCtx] = makeCanvas(512, 64);
  const cyRand = seededRand(449);
  cyCtx.fillStyle = "#c9971c";
  cyCtx.fillRect(0, 0, 512, 64);
  for (let i = 0; i < 1600; i++) {
    const x = cyRand() * 512;
    const y = cyRand() * 64;
    cyCtx.fillStyle =
      cyRand() > 0.45 ? "rgba(75,78,86,0.34)" : "rgba(225,180,55,0.22)";
    cyCtx.fillRect(x, y, 4, 3);
  }
  const curbYellowMap = track(
    wrapTex(cyC, { srgb: true, repeatX: 6, repeatY: 1 })
  );

  // Exterior rubber scraper mat
  const [emC, emCtx] = makeCanvas(256, 128);
  const [emHC, emhCtx] = makeCanvas(256, 128);
  emCtx.fillStyle = "#181a20";
  emCtx.fillRect(0, 0, 256, 128);
  emhCtx.fillStyle = "#404040";
  emhCtx.fillRect(0, 0, 256, 128);
  for (let y = 10; y < 118; y += 12) {
    emCtx.fillStyle = "#262a34";
    emCtx.fillRect(10, y, 236, 5);
    emhCtx.fillStyle = "#d0d0d0";
    emhCtx.fillRect(10, y, 236, 5);
  }
  emCtx.strokeStyle = "#343946";
  emCtx.lineWidth = 6;
  emCtx.strokeRect(3, 3, 250, 122);
  const exteriorMatMap = track(wrapTex(emC, { srgb: true }));
  const exteriorMatNormalMap = track(
    wrapTex(heightCanvasToNormalCanvas(emHC, 2.0), { srgb: false })
  );

  // AO Strip + Radial Contact Shadow
  const [aoC, aoCtx] = makeCanvas(64, 128);
  const aoGrad = aoCtx.createLinearGradient(0, 0, 0, 128);
  aoGrad.addColorStop(0, "rgba(0,0,0,0.62)");
  aoGrad.addColorStop(1, "rgba(0,0,0,0.0)");
  aoCtx.fillStyle = aoGrad;
  aoCtx.fillRect(0, 0, 64, 128);
  const aoStripMap = track(wrapTex(aoC, { srgb: true }));

  const [rsC, rsCtx] = makeCanvas(128, 128);
  const rsGrad = rsCtx.createRadialGradient(64, 64, 14, 64, 64, 62);
  rsGrad.addColorStop(0, "rgba(0,0,0,0.68)");
  rsGrad.addColorStop(0.65, "rgba(0,0,0,0.34)");
  rsGrad.addColorStop(1, "rgba(0,0,0,0)");
  rsCtx.fillStyle = rsGrad;
  rsCtx.fillRect(0, 0, 128, 128);
  const rectShadowMap = track(wrapTex(rsC, { srgb: true }));

  // Exterior Return Drop Front Decal
  const [rdC, rdCtx] = makeCanvas(512, 256);
  rdCtx.fillStyle = "#18202c";
  rdCtx.fillRect(0, 0, 512, 256);
  rdCtx.strokeStyle = "#f59e0b";
  rdCtx.lineWidth = 8;
  rdCtx.strokeRect(12, 12, 488, 232);
  rdCtx.fillStyle = "#fde68a";
  rdCtx.font = "bold 40px monospace";
  rdCtx.textAlign = "center";
  rdCtx.fillText("AFTER-HOURS", 256, 86);
  rdCtx.fillStyle = "#fb7185";
  rdCtx.font = "bold 46px monospace";
  rdCtx.fillText("VIDEO DROP", 256, 148);
  rdCtx.fillStyle = "#94a3b8";
  rdCtx.font = "bold 20px monospace";
  rdCtx.fillText("PLACE TAPES IN CHUTE • THANK YOU", 256, 206);
  const returnDropFrontMap = track(wrapTex(rdC, { srgb: true }));

  // Sleek typographic cinema placeholder frames when TMDB key is missing/offline
  const lightboxFallbacks = [
    track(
      wrapTex(
        buildRetroLightboxCanvas(
          "UPCOMING",
          "COMING SOON",
          "CONNECT TMDB KEY FOR LIVE POSTERS",
          "#f59e0b",
          "#1e1b4b",
          "#31102f"
        ),
        { srgb: true }
      )
    ),
    track(
      wrapTex(
        buildRetroLightboxCanvas(
          "PREMIERES",
          "COMING SOON",
          "CONNECT TMDB KEY FOR LIVE POSTERS",
          "#fb7185",
          "#0f172a",
          "#3b0764"
        ),
        { srgb: true }
      )
    ),
    track(
      wrapTex(
        buildRetroLightboxCanvas(
          "THEATRICAL",
          "COMING SOON",
          "CONNECT TMDB KEY FOR LIVE POSTERS",
          "#38bdf8",
          "#0c243b",
          "#111827"
        ),
        { srgb: true }
      )
    ),
    track(
      wrapTex(
        buildRetroLightboxCanvas(
          "NEW RELEASES",
          "COMING SOON",
          "CONNECT TMDB KEY FOR LIVE POSTERS",
          "#34d399",
          "#062820",
          "#111827"
        ),
        { srgb: true }
      )
    ),
  ];

  // 4 Landscape Placeholder Banners (800x450)
  const buildLandscapeFallback = (
    badge: string,
    title: string,
    sub: string,
    accent: string,
    bgA: string,
    bgB: string
  ) => {
    const [lc, lctx] = makeCanvas(800, 450);
    const lrand = seededRand(badge.length * 913 + 77);
    const grad = lctx.createLinearGradient(0, 0, 800, 450);
    grad.addColorStop(0, bgA);
    grad.addColorStop(1, bgB);
    lctx.fillStyle = grad;
    lctx.fillRect(0, 0, 800, 450);

    // Subtle diagonal cinema light beam
    lctx.save();
    lctx.fillStyle = accent;
    lctx.globalAlpha = 0.14;
    lctx.beginPath();
    lctx.moveTo(0, 450);
    lctx.lineTo(520, 0);
    lctx.lineTo(740, 0);
    lctx.lineTo(260, 450);
    lctx.closePath();
    lctx.fill();
    lctx.restore();

    // Film grain dots
    for (let i = 0; i < 2400; i++) {
      lctx.fillStyle = lrand() > 0.5 ? "rgba(255,255,255,0.04)" : "rgba(0,0,0,0.06)";
      lctx.fillRect(lrand() * 800, lrand() * 450, 2, 2);
    }

    lctx.strokeStyle = accent;
    lctx.lineWidth = 5;
    lctx.strokeRect(18, 18, 764, 414);

    lctx.fillStyle = accent;
    lctx.fillRect(46, 46, 220, 40);
    lctx.fillStyle = "#090b10";
    lctx.font = "bold 20px monospace";
    lctx.textAlign = "center";
    lctx.textBaseline = "middle";
    lctx.fillText(badge, 156, 67);

    lctx.fillStyle = "#f8fafc";
    lctx.font = "bold 62px sans-serif";
    lctx.textAlign = "left";
    lctx.fillText(title, 48, 228);

    lctx.fillStyle = "#cbd5e1";
    lctx.font = "bold 24px monospace";
    lctx.fillText(sub, 48, 308);
    return track(wrapTex(lc, { srgb: true }));
  };

  const landscapeFallbacks = [
    buildLandscapeFallback("UPCOMING", "COMING SOON", "CONNECT TMDB KEY FOR LIVE POSTERS", "#f59e0b", "#1e1b4b", "#31102f"),
    buildLandscapeFallback("PREMIERES", "COMING SOON", "CONNECT TMDB KEY FOR LIVE POSTERS", "#fb7185", "#0f172a", "#3b0764"),
    buildLandscapeFallback("THEATRICAL", "COMING SOON", "CONNECT TMDB KEY FOR LIVE POSTERS", "#38bdf8", "#0b2239", "#111827"),
    buildLandscapeFallback("NEW RELEASES", "COMING SOON", "CONNECT TMDB KEY FOR LIVE POSTERS", "#34d399", "#05261e", "#0f172a"),
  ];

  // ==================== 5. INFINITE HORIZON AVENUE ROAD (1024x512 = 24m x 12.8m) ====================
  const [rdMapC, rdMapCtx] = makeCanvas(1024, 512);
  const [rdRoughC, rdrCtx] = makeCanvas(1024, 512);
  const [rdHeightC, rdhCtx] = makeCanvas(1024, 512);
  const rdRand = seededRand(61209);

  rdMapCtx.fillStyle = "#22252f";
  rdMapCtx.fillRect(0, 0, 1024, 512);
  rdrCtx.fillStyle = "#dfdfdf"; // ~0.87 dry matte road
  rdrCtx.fillRect(0, 0, 1024, 512);
  rdhCtx.fillStyle = "#808080";
  rdhCtx.fillRect(0, 0, 1024, 512);

  // Gutter edge grit along top/bottom road shoulders
  for (const gy of [0, 488]) {
    const gg = rdMapCtx.createLinearGradient(0, gy, 0, gy === 0 ? 32 : 488 - 24);
    gg.addColorStop(0, "rgba(14, 16, 22, 0.55)");
    gg.addColorStop(1, "rgba(14, 16, 22, 0)");
    rdMapCtx.fillStyle = gg;
    rdMapCtx.fillRect(0, gy === 0 ? 0 : 464, 1024, 48);
  }

  // Polished tire-wear tracks along the 4 lanes
  for (const ty of [86, 194, 318, 426]) {
    const tg = rdMapCtx.createLinearGradient(0, ty - 28, 0, ty + 28);
    tg.addColorStop(0, "rgba(0,0,0,0)");
    tg.addColorStop(0.5, "rgba(62, 68, 82, 0.22)");
    tg.addColorStop(1, "rgba(0,0,0,0)");
    rdMapCtx.fillStyle = tg;
    rdMapCtx.fillRect(0, ty - 28, 1024, 56);

    const rg = rdrCtx.createLinearGradient(0, ty - 24, 0, ty + 24);
    rg.addColorStop(0, "rgba(180,180,180,0)");
    rg.addColorStop(0.5, "rgba(155,155,155,0.35)");
    rg.addColorStop(1, "rgba(180,180,180,0)");
    rdrCtx.fillStyle = rg;
    rdrCtx.fillRect(0, ty - 24, 1024, 48);
  }

  // Road asphalt aggregate grain + height/roughness speckle
  for (let i = 0; i < 36000; i++) {
    const x = Math.floor(rdRand() * 1024);
    const y = Math.floor(rdRand() * 512);
    const sz = rdRand() > 0.85 ? 2 : 1;
    const tone = Math.floor(24 + rdRand() * 40);
    rdMapCtx.fillStyle = `rgb(${tone}, ${tone + 2}, ${tone + 7})`;
    rdMapCtx.fillRect(x, y, sz, sz);
    const rv = Math.floor(196 + rdRand() * 48);
    rdrCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
    rdrCtx.fillRect(x, y, sz, sz);
    const hv = Math.floor(96 + rdRand() * 68);
    rdhCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
    rdhCtx.fillRect(x, y, sz, sz);
  }

  // Tar-sealed hairline road cracks
  for (let i = 0; i < 6; i++) {
    let cx = rdRand() * 1024;
    let cy = 36 + rdRand() * 440;
    let ang = (rdRand() - 0.5) * 0.8;
    rdMapCtx.strokeStyle = "rgba(10, 11, 16, 0.78)";
    rdMapCtx.lineWidth = 2;
    rdhCtx.strokeStyle = "#262626";
    rdhCtx.lineWidth = 2.2;
    rdMapCtx.beginPath();
    rdhCtx.beginPath();
    rdMapCtx.moveTo(cx, cy);
    rdhCtx.moveTo(cx, cy);
    for (let s = 0; s < 10; s++) {
      ang += (rdRand() - 0.5) * 0.7;
      cx += Math.cos(ang) * 28;
      cy += Math.sin(ang) * 22;
      rdMapCtx.lineTo(cx, cy);
      rdhCtx.lineTo(cx, cy);
    }
    rdMapCtx.stroke();
    rdhCtx.stroke();
  }

  // Elongated damp street sheen patches catching distant streetlights
  for (const damp of [
    { x: 220, y: 150, rx: 140, ry: 34 },
    { x: 640, y: 360, rx: 165, ry: 38 },
    { x: 860, y: 210, rx: 110, ry: 28 },
  ]) {
    rdMapCtx.save();
    rdMapCtx.translate(damp.x, damp.y);
    rdMapCtx.scale(1, damp.ry / damp.rx);
    const dg = rdMapCtx.createRadialGradient(0, 0, damp.rx * 0.15, 0, 0, damp.rx);
    dg.addColorStop(0, "rgba(14, 16, 23, 0.45)");
    dg.addColorStop(1, "rgba(14, 16, 23, 0)");
    rdMapCtx.fillStyle = dg;
    rdMapCtx.beginPath();
    rdMapCtx.arc(0, 0, damp.rx, 0, Math.PI * 2);
    rdMapCtx.fill();
    rdMapCtx.restore();

    rdrCtx.save();
    rdrCtx.translate(damp.x, damp.y);
    rdrCtx.scale(1, damp.ry / damp.rx);
    const drg = rdrCtx.createRadialGradient(0, 0, damp.rx * 0.15, 0, 0, damp.rx);
    drg.addColorStop(0, "rgba(32, 32, 32, 0.94)"); // low ~0.12 roughness sheen
    drg.addColorStop(1, "rgba(32, 32, 32, 0)");
    rdrCtx.fillStyle = drg;
    rdrCtx.beginPath();
    rdrCtx.arc(0, 0, damp.rx, 0, Math.PI * 2);
    rdrCtx.fill();
    rdrCtx.restore();
  }

  // Faded outer white shoulder fog lines
  rdMapCtx.fillStyle = "rgba(214, 212, 204, 0.82)";
  rdMapCtx.fillRect(0, 26, 1024, 7);
  rdMapCtx.fillRect(0, 479, 1024, 7);

  // Dashed white lane dividers
  for (let dx = 40; dx < 1024; dx += 256) {
    rdMapCtx.fillRect(dx, 138, 128, 6);
    rdMapCtx.fillRect(dx, 368, 128, 6);
  }

  // Slightly weathered double solid yellow centerline
  rdMapCtx.fillStyle = "rgba(218, 165, 32, 0.92)";
  rdMapCtx.fillRect(0, 246, 1024, 7);
  rdMapCtx.fillRect(0, 259, 1024, 7);
  for (let i = 0; i < 600; i++) {
    rdMapCtx.fillStyle = "rgba(34, 37, 47, 0.45)";
    rdMapCtx.fillRect(rdRand() * 1024, 245 + rdRand() * 22, 3, 2);
  }

  const rdNormC = heightCanvasToNormalCanvas(rdHeightC, 1.45);
  const createRoadVariant = (repeatX: number) => ({
    map: track(
      wrapTex(rdMapC, { srgb: true, repeatX, repeatY: 1, anisotropy: 8 })
    ),
    roughnessMap: track(
      wrapTex(rdRoughC, { srgb: false, repeatX, repeatY: 1, anisotropy: 8 })
    ),
    normalMap: track(
      wrapTex(rdNormC, { srgb: false, repeatX, repeatY: 1, anisotropy: 8 })
    ),
  });
  const defaultRoad = createRoadVariant(24);
  const roadMap = defaultRoad.map;
  const roadRoughnessMap = defaultRoad.roughnessMap;
  const roadNormalMap = defaultRoad.normalMap;

  // ==================== 6. STADIUM HATCHED MEDIAN, NO-PARKING TRIANGLES, SPEED BUMPS, TURN ARROWS ====================
  const [shC, shCtx] = makeCanvas(1024, 160);
  shCtx.clearRect(0, 0, 1024, 160);
  shCtx.save();
  shCtx.beginPath();
  shCtx.roundRect(8, 8, 1008, 144, 72);
  shCtx.clip();
  shCtx.fillStyle = "rgba(22, 25, 32, 0.35)";
  shCtx.fillRect(0, 0, 1024, 160);
  shCtx.strokeStyle = "rgba(218, 215, 206, 0.85)";
  shCtx.lineWidth = 10;
  for (let hx = -180; hx < 1200; hx += 38) {
    shCtx.beginPath();
    shCtx.moveTo(hx, 160);
    shCtx.lineTo(hx + 160, 0);
    shCtx.stroke();
  }
  shCtx.restore();
  shCtx.strokeStyle = "rgba(224, 220, 210, 0.92)";
  shCtx.lineWidth = 8;
  shCtx.beginPath();
  shCtx.roundRect(8, 8, 1008, 144, 72);
  shCtx.stroke();
  const stadiumHatchMap = track(wrapTex(shC, { srgb: true }));

  const [npC, npCtx] = makeCanvas(256, 256);
  npCtx.clearRect(0, 0, 256, 256);
  npCtx.save();
  npCtx.beginPath();
  npCtx.moveTo(14, 242);
  npCtx.lineTo(242, 242);
  npCtx.lineTo(14, 14);
  npCtx.closePath();
  npCtx.clip();
  npCtx.strokeStyle = "rgba(218, 215, 206, 0.86)";
  npCtx.lineWidth = 12;
  for (let hx = -260; hx < 520; hx += 36) {
    npCtx.beginPath();
    npCtx.moveTo(hx, 256);
    npCtx.lineTo(hx + 256, 0);
    npCtx.stroke();
  }
  npCtx.restore();
  npCtx.strokeStyle = "rgba(224, 220, 210, 0.92)";
  npCtx.lineWidth = 8;
  npCtx.beginPath();
  npCtx.moveTo(14, 242);
  npCtx.lineTo(242, 242);
  npCtx.lineTo(14, 14);
  npCtx.closePath();
  npCtx.stroke();
  const noParkingTriMap = track(wrapTex(npC, { srgb: true }));

  const [sbC, sbCtx] = makeCanvas(256, 64);
  for (let sx = 0; sx < 256; sx += 32) {
    sbCtx.fillStyle = (sx / 32) % 2 === 0 ? "#d9a018" : "#181a20";
    sbCtx.fillRect(sx, 0, 32, 64);
  }
  const speedBumpMap = track(
    wrapTex(sbC, { srgb: true, repeatX: 3, repeatY: 1 })
  );

  const [taC, taCtx] = makeCanvas(256, 256);
  taCtx.clearRect(0, 0, 256, 256);
  taCtx.strokeStyle = "rgba(216, 213, 204, 0.86)";
  taCtx.fillStyle = "rgba(216, 213, 204, 0.86)";
  taCtx.lineWidth = 26;
  taCtx.lineCap = "round";
  taCtx.beginPath();
  taCtx.moveTo(128, 220);
  taCtx.lineTo(128, 84);
  taCtx.stroke();
  taCtx.beginPath();
  taCtx.moveTo(128, 28);
  taCtx.lineTo(74, 102);
  taCtx.lineTo(182, 102);
  taCtx.closePath();
  taCtx.fill();
  // Curved right-turn branch
  taCtx.beginPath();
  taCtx.moveTo(128, 168);
  taCtx.quadraticCurveTo(132, 122, 186, 122);
  taCtx.stroke();
  taCtx.beginPath();
  taCtx.moveTo(228, 122);
  taCtx.lineTo(176, 86);
  taCtx.lineTo(176, 158);
  taCtx.closePath();
  taCtx.fill();
  const turnArrowMap = track(wrapTex(taC, { srgb: true }));

  // ==================== 6. VINYL FABRIC & WHEATPASTE PAPER TEXTURES ====================
  const [vnHeightC, vnhCtx] = makeCanvas(256, 256);
  const [vnRoughC, vnrCtx] = makeCanvas(256, 256);
  vnhCtx.fillStyle = "#808080";
  vnhCtx.fillRect(0, 0, 256, 256);
  vnrCtx.fillStyle = "#9e9e9e";
  vnrCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 4) {
    vnhCtx.fillStyle = y % 8 === 0 ? "#8a8a8a" : "#767676";
    vnhCtx.fillRect(0, y, 256, 2);
  }
  for (let x = 0; x < 256; x += 4) {
    vnhCtx.fillStyle = "rgba(155,155,155,0.22)";
    vnhCtx.fillRect(x, 0, 2, 256);
  }
  // Diagonal corner tension creases
  vnhCtx.strokeStyle = "rgba(210,210,210,0.24)";
  vnhCtx.lineWidth = 4;
  for (const [x0, y0, x1, y1] of [
    [0, 0, 72, 54],
    [256, 0, 184, 54],
    [0, 256, 72, 202],
    [256, 256, 184, 202],
  ]) {
    vnhCtx.beginPath();
    vnhCtx.moveTo(x0, y0);
    vnhCtx.lineTo(x1, y1);
    vnhCtx.stroke();
  }
  const vinylNormalMap = track(
    wrapTex(heightCanvasToNormalCanvas(vnHeightC, 1.4), { srgb: false })
  );
  const vinylRoughnessMap = track(wrapTex(vnRoughC, { srgb: false }));

  const [wpRoughC, wprCtx] = makeCanvas(256, 256);
  const wpRand = seededRand(311);
  wprCtx.fillStyle = "#dcdcdc";
  wprCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3200; i++) {
    const v = Math.floor(195 + wpRand() * 52);
    wprCtx.fillStyle = `rgb(${v},${v},${v})`;
    wprCtx.fillRect(wpRand() * 256, wpRand() * 256, 3, 2);
  }
  const wheatpasteRoughnessMap = track(wrapTex(wpRoughC, { srgb: false }));

  // ==================== 7. RUSTICATED ASHLAR STONE PIERS (512x512) ====================
  const [stMapC, stCtx] = makeCanvas(512, 512);
  const [stRoughC, strCtx] = makeCanvas(512, 512);
  const [stHeightC, sthCtx] = makeCanvas(512, 512);
  const stRand = seededRand(6401);

  stCtx.fillStyle = "#b9b09c";
  stCtx.fillRect(0, 0, 512, 512);
  strCtx.fillStyle = "#dcdcdc";
  strCtx.fillRect(0, 0, 512, 512);
  sthCtx.fillStyle = "#323232";
  sthCtx.fillRect(0, 0, 512, 512);

  const sRows = 6;
  const sRowH = 512 / sRows;
  for (let r = 0; r < sRows; r++) {
    const off = r % 2 === 0 ? 0 : 128;
    for (let c = -1; c <= 2; c++) {
      const bx = c * 256 + off + 4;
      const by = r * sRowH + 4;
      const bw = 248;
      const bh = sRowH - 8;
      const tone = Math.round((stRand() - 0.5) * 18);
      stCtx.fillStyle = `rgb(${224 + tone}, ${214 + tone}, ${194 + tone})`;
      stCtx.fillRect(bx, by, bw, bh);
      const hv = Math.round(182 + stRand() * 34);
      sthCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
      sthCtx.fillRect(bx + 2, by + 2, bw - 4, bh - 4);
      const rv = Math.round(196 + stRand() * 30);
      strCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
      strCtx.fillRect(bx, by, bw, bh);
    }
  }
  for (let i = 0; i < 6000; i++) {
    stCtx.fillStyle = stRand() > 0.5 ? "rgba(70,60,48,0.12)" : "rgba(255,250,240,0.12)";
    stCtx.fillRect(stRand() * 512, stRand() * 512, 2, 2);
  }
  const stNormC = heightCanvasToNormalCanvas(stHeightC, 2.6);
  const createStoneVariant = (repeatX: number, repeatY: number) => ({
    map: track(wrapTex(stMapC, { srgb: true, repeatX, repeatY, anisotropy: 8 })),
    roughnessMap: track(wrapTex(stRoughC, { srgb: false, repeatX, repeatY, anisotropy: 8 })),
    normalMap: track(wrapTex(stNormC, { srgb: false, repeatX, repeatY, anisotropy: 8 })),
  });

  // ==================== 8. AGED BEIGE/TAN STUCCO (512x512) ====================
  const [scMapC, scCtx] = makeCanvas(512, 512);
  const [scRoughC, scrCtx] = makeCanvas(512, 512);
  const [scHeightC, schCtx] = makeCanvas(512, 512);
  const scRand = seededRand(7721);

  scCtx.fillStyle = "#cfbda2";
  scCtx.fillRect(0, 0, 512, 512);
  scrCtx.fillStyle = "#e4e4e4";
  scrCtx.fillRect(0, 0, 512, 512);
  schCtx.fillStyle = "#888888";
  schCtx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 42; i++) {
    const px = scRand() * 512;
    const py = scRand() * 512;
    const rad = 28 + scRand() * 68;
    const g = scCtx.createRadialGradient(px, py, 4, px, py, rad);
    g.addColorStop(0, scRand() > 0.5 ? "rgba(170,152,126,0.22)" : "rgba(226,214,194,0.18)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    scCtx.fillStyle = g;
    scCtx.beginPath();
    scCtx.arc(px, py, rad, 0, Math.PI * 2);
    scCtx.fill();
  }
  for (let i = 0; i < 12000; i++) {
    const x = Math.floor(scRand() * 512);
    const y = Math.floor(scRand() * 512);
    const d = Math.round((scRand() - 0.5) * 26);
    scCtx.fillStyle = `rgb(${207 + d}, ${189 + d}, ${162 + d})`;
    scCtx.fillRect(x, y, 2, 2);
    const hv = Math.round(126 + d * 2);
    schCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
    schCtx.fillRect(x, y, 2, 2);
  }
  const scNormC = heightCanvasToNormalCanvas(scHeightC, 1.5);
  const createStuccoVariant = (repeatX: number, repeatY: number) => ({
    map: track(wrapTex(scMapC, { srgb: true, repeatX, repeatY, anisotropy: 6 })),
    roughnessMap: track(wrapTex(scRoughC, { srgb: false, repeatX, repeatY, anisotropy: 6 })),
    normalMap: track(wrapTex(scNormC, { srgb: false, repeatX, repeatY, anisotropy: 6 })),
  });

  // ==================== 9. SAGE-GREEN & OFF-WHITE STRIPED CANVAS AWNING (512x256) ====================
  const [awC, awCtx] = makeCanvas(512, 256);
  const [awHeightC, awhCtx] = makeCanvas(512, 256);
  const stripeW = 32;
  for (let x = 0; x < 512; x += stripeW) {
    const isGreen = (x / stripeW) % 2 === 0;
    awCtx.fillStyle = isGreen ? "#5b7760" : "#eee8da";
    awCtx.fillRect(x, 0, stripeW, 256);
    awhCtx.fillStyle = isGreen ? "#929292" : "#a4a4a4";
    awhCtx.fillRect(x, 0, stripeW, 256);
  }
  // Subtle canvas weave
  for (let y = 0; y < 256; y += 4) {
    awCtx.fillStyle = "rgba(0,0,0,0.045)";
    awCtx.fillRect(0, y, 512, 1.5);
    awhCtx.fillStyle = "rgba(70,70,70,0.3)";
    awhCtx.fillRect(0, y, 512, 2);
  }
  const awningMap = track(wrapTex(awC, { srgb: true, repeatX: 4, repeatY: 1, anisotropy: 6 }));
  const awningNormalMap = track(
    wrapTex(heightCanvasToNormalCanvas(awHeightC, 1.4), {
      srgb: false,
      repeatX: 4,
      repeatY: 1,
      anisotropy: 6,
    })
  );

  // ==================== 10. ADA BLUE HANDICAP STALL PAD & STRIPED ACCESS AISLE ====================
  const rand = seededRand(9317);
  const [adaC, adaCtx] = makeCanvas(512, 256);
  adaCtx.fillStyle = "#1f5b99";
  adaCtx.fillRect(0, 0, 512, 256);
  // Crisp white border
  adaCtx.strokeStyle = "#e8eef5";
  adaCtx.lineWidth = 10;
  adaCtx.strokeRect(10, 10, 492, 236);
  // Subtle asphalt grit bleed over paint
  for (let i = 0; i < 1600; i++) {
    const gx = rand() * 512;
    const gy = rand() * 256;
    adaCtx.fillStyle = rand() > 0.5 ? "rgba(18, 28, 44, 0.14)" : "rgba(255,255,255,0.06)";
    adaCtx.fillRect(gx, gy, 2, 2);
  }
  // White wheelchair icon centered (oriented horizontally across stall depth)
  adaCtx.save();
  adaCtx.translate(256, 128);
  adaCtx.strokeStyle = "#f1f5f9";
  adaCtx.fillStyle = "#f1f5f9";
  adaCtx.lineWidth = 14;
  adaCtx.lineCap = "round";
  adaCtx.lineJoin = "round";
  // Head
  adaCtx.beginPath();
  adaCtx.arc(10, -48, 12, 0, Math.PI * 2);
  adaCtx.fill();
  // Spine + seat + leg
  adaCtx.beginPath();
  adaCtx.moveTo(10, -32);
  adaCtx.lineTo(10, 10);
  adaCtx.lineTo(44, 10);
  adaCtx.lineTo(58, 46);
  adaCtx.stroke();
  // Wheel arc
  adaCtx.beginPath();
  adaCtx.arc(-6, 18, 32, 0.25, Math.PI * 1.55);
  adaCtx.stroke();
  adaCtx.restore();
  const adaStallMap = track(wrapTex(adaC, { srgb: true, anisotropy: 4 }));

  const [adaAisleC, adaAisleCtx] = makeCanvas(512, 256);
  adaAisleCtx.clearRect(0, 0, 512, 256);
  adaAisleCtx.fillStyle = "rgba(31, 91, 153, 0.35)";
  adaAisleCtx.fillRect(0, 0, 512, 256);
  adaAisleCtx.strokeStyle = "#dbeafe";
  adaAisleCtx.lineWidth = 8;
  adaAisleCtx.strokeRect(4, 4, 504, 248);
  adaAisleCtx.lineWidth = 18;
  for (let s = -256; s < 640; s += 54) {
    adaAisleCtx.beginPath();
    adaAisleCtx.moveTo(s, 256);
    adaAisleCtx.lineTo(s + 220, 0);
    adaAisleCtx.stroke();
  }
  const adaAccessAisleMap = track(wrapTex(adaAisleC, { srgb: true, anisotropy: 4 }));

  // ==================== 11. DARK BARK-MULCH & SOIL BED PBR (512x512) ====================
  const [muMapC, muMapCtx] = makeCanvas(512, 512);
  const [muRoughC, muRoughCtx] = makeCanvas(512, 512);
  const [muHeightC, muHeightCtx] = makeCanvas(512, 512);
  muMapCtx.fillStyle = "#2b1e15";
  muMapCtx.fillRect(0, 0, 512, 512);
  muRoughCtx.fillStyle = "#e8e8e8";
  muRoughCtx.fillRect(0, 0, 512, 512);
  muHeightCtx.fillStyle = "#6e6e6e";
  muHeightCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 3400; i++) {
    const cx = rand() * 512;
    const cy = rand() * 512;
    const w = 6 + rand() * 18;
    const h = 3 + rand() * 6;
    const ang = rand() * Math.PI;
    const tone = Math.round((rand() - 0.5) * 32);
    muMapCtx.save();
    muMapCtx.translate(cx, cy);
    muMapCtx.rotate(ang);
    muMapCtx.fillStyle = `rgb(${54 + tone}, ${36 + Math.round(tone * 0.7)}, ${24 + Math.round(tone * 0.5)})`;
    muMapCtx.fillRect(-w / 2, -h / 2, w, h);
    muMapCtx.restore();

    muHeightCtx.save();
    muHeightCtx.translate(cx, cy);
    muHeightCtx.rotate(ang);
    const hv = 115 + Math.round(rand() * 120);
    muHeightCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
    muHeightCtx.fillRect(-w / 2, -h / 2, w, h);
    muHeightCtx.restore();

    const rv = 212 + Math.round(rand() * 35);
    muRoughCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
    muRoughCtx.fillRect(cx - 4, cy - 4, 8, 8);
  }
  const mulchMap = track(wrapTex(muMapC, { srgb: true, repeatX: 3, repeatY: 6, anisotropy: 4 }));
  const mulchRoughnessMap = track(wrapTex(muRoughC, { srgb: false, repeatX: 3, repeatY: 6, anisotropy: 4 }));
  const mulchNormalMap = track(
    wrapTex(heightCanvasToNormalCanvas(muHeightC, 1.8), {
      srgb: false,
      repeatX: 3,
      repeatY: 6,
      anisotropy: 4,
    })
  );

  // ==================== 12. ROOF BITUMEN MEMBRANE PBR (512x512) ====================
  const [rfMapC, rfMapCtx] = makeCanvas(512, 512);
  const [rfRoughC, rfRoughCtx] = makeCanvas(512, 512);
  const [rfHeightC, rfHeightCtx] = makeCanvas(512, 512);
  rfMapCtx.fillStyle = "#20232b";
  rfMapCtx.fillRect(0, 0, 512, 512);
  rfRoughCtx.fillStyle = "#d8d8d8";
  rfRoughCtx.fillRect(0, 0, 512, 512);
  rfHeightCtx.fillStyle = "#808080";
  rfHeightCtx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 64) {
    rfMapCtx.fillStyle = "#171920";
    rfMapCtx.fillRect(0, y, 512, 3);
    rfHeightCtx.fillStyle = "#525252";
    rfHeightCtx.fillRect(0, y, 512, 3);
  }
  for (let i = 0; i < 6000; i++) {
    const gx = rand() * 512;
    const gy = rand() * 512;
    const d = Math.round((rand() - 0.5) * 18);
    rfMapCtx.fillStyle = `rgb(${33 + d}, ${36 + d}, ${43 + d})`;
    rfMapCtx.fillRect(gx, gy, 2, 2);
    const hv = 115 + Math.round(rand() * 35);
    rfHeightCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
    rfHeightCtx.fillRect(gx, gy, 2, 2);
  }
  const roofMembraneMap = track(wrapTex(rfMapC, { srgb: true, repeatX: 4, repeatY: 6, anisotropy: 4 }));
  const roofMembraneRoughnessMap = track(wrapTex(rfRoughC, { srgb: false, repeatX: 4, repeatY: 6, anisotropy: 4 }));
  const roofMembraneNormalMap = track(
    wrapTex(heightCanvasToNormalCanvas(rfHeightC, 1.3), {
      srgb: false,
      repeatX: 4,
      repeatY: 6,
      anisotropy: 4,
    })
  );

  // ==================== 13. ARCHITECTURAL PRECAST CONCRETE PANELS (512x512) ====================
  const [pcMapC, pcMapCtx] = makeCanvas(512, 512);
  const [pcRoughC, pcRoughCtx] = makeCanvas(512, 512);
  const [pcHeightC, pcHeightCtx] = makeCanvas(512, 512);
  pcMapCtx.fillStyle = "#c0c5cb";
  pcMapCtx.fillRect(0, 0, 512, 512);
  pcRoughCtx.fillStyle = "#d8d8d8"; // ~0.85 roughness
  pcRoughCtx.fillRect(0, 0, 512, 512);
  pcHeightCtx.fillStyle = "#8a8a8a";
  pcHeightCtx.fillRect(0, 0, 512, 512);
  // Subtle panel seam grooves
  pcMapCtx.strokeStyle = "#9da3ab";
  pcMapCtx.lineWidth = 4;
  pcHeightCtx.strokeStyle = "#484848";
  pcHeightCtx.lineWidth = 4;
  for (const pos of [0, 256]) {
    pcMapCtx.strokeRect(pos + 2, 2, 252, 508);
    pcHeightCtx.strokeRect(pos + 2, 2, 252, 508);
  }
  // Subtle rainwater drip tint near upper edge + fine mineral speckle
  const dripGrad = pcMapCtx.createLinearGradient(0, 0, 0, 120);
  dripGrad.addColorStop(0, "rgba(75, 82, 92, 0.12)");
  dripGrad.addColorStop(1, "rgba(75, 82, 92, 0)");
  pcMapCtx.fillStyle = dripGrad;
  pcMapCtx.fillRect(0, 0, 512, 120);
  for (let i = 0; i < 9500; i++) {
    const gx = rand() * 512;
    const gy = rand() * 512;
    const d = Math.round((rand() - 0.5) * 18);
    pcMapCtx.fillStyle = `rgb(${192 + d}, ${197 + d}, ${203 + d})`;
    pcMapCtx.fillRect(gx, gy, 2, 2);
    const hv = 132 + d;
    pcHeightCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
    pcHeightCtx.fillRect(gx, gy, 2, 2);
  }
  // Small circular formwork tie-holes
  for (const tx of [64, 192, 320, 448]) {
    for (const ty of [128, 384]) {
      pcMapCtx.fillStyle = "#8c929a";
      pcMapCtx.beginPath();
      pcMapCtx.arc(tx, ty, 4, 0, Math.PI * 2);
      pcMapCtx.fill();
      pcHeightCtx.fillStyle = "#3a3a3a";
      pcHeightCtx.beginPath();
      pcHeightCtx.arc(tx, ty, 4, 0, Math.PI * 2);
      pcHeightCtx.fill();
    }
  }
  const pcNormC = heightCanvasToNormalCanvas(pcHeightC, 1.5);
  const createPrecastConcreteVariant = (repeatX: number, repeatY: number) => ({
    map: track(wrapTex(pcMapC, { srgb: true, repeatX, repeatY, anisotropy: 6 })),
    roughnessMap: track(wrapTex(pcRoughC, { srgb: false, repeatX, repeatY, anisotropy: 6 })),
    normalMap: track(wrapTex(pcNormC, { srgb: false, repeatX, repeatY, anisotropy: 6 })),
  });

  // ==================== 14. DARK CHARCOAL ARCHITECTURAL FASCIA COMPOSITE (512x512) ====================
  const [fcMapC, fcMapCtx] = makeCanvas(512, 512);
  const [fcRoughC, fcRoughCtx] = makeCanvas(512, 512);
  const [fcHeightC, fcHeightCtx] = makeCanvas(512, 512);
  fcMapCtx.fillStyle = "#292d35";
  fcMapCtx.fillRect(0, 0, 512, 512);
  fcRoughCtx.fillStyle = "#7e7e7e"; // satin-matte ~0.49
  fcRoughCtx.fillRect(0, 0, 512, 512);
  fcHeightCtx.fillStyle = "#888888";
  fcHeightCtx.fillRect(0, 0, 512, 512);
  for (let x = 0; x < 512; x += 128) {
    fcMapCtx.fillStyle = "#1c2026";
    fcMapCtx.fillRect(x, 0, 3, 512);
    fcHeightCtx.fillStyle = "#484848";
    fcHeightCtx.fillRect(x, 0, 3, 512);
  }
  for (let i = 0; i < 6500; i++) {
    const d = Math.round((rand() - 0.5) * 12);
    fcMapCtx.fillStyle = `rgb(${41 + d}, ${45 + d}, ${53 + d})`;
    fcMapCtx.fillRect(rand() * 512, rand() * 512, 2, 2);
  }
  const fcNormC = heightCanvasToNormalCanvas(fcHeightC, 1.4);
  const createFasciaCompositeVariant = (repeatX: number, repeatY: number) => ({
    map: track(wrapTex(fcMapC, { srgb: true, repeatX, repeatY, anisotropy: 6 })),
    roughnessMap: track(wrapTex(fcRoughC, { srgb: false, repeatX, repeatY, anisotropy: 6 })),
    normalMap: track(wrapTex(fcNormC, { srgb: false, repeatX, repeatY, anisotropy: 6 })),
  });

  // ==================== 15. WARM VERTICAL CEDAR WOOD SLATS (512x512) ====================
  const [cdMapC, cdMapCtx] = makeCanvas(512, 512);
  const [cdRoughC, cdRoughCtx] = makeCanvas(512, 512);
  const [cdHeightC, cdHeightCtx] = makeCanvas(512, 512);
  cdMapCtx.fillStyle = "#1d1814";
  cdMapCtx.fillRect(0, 0, 512, 512);
  cdRoughCtx.fillStyle = "#c8c8c8";
  cdRoughCtx.fillRect(0, 0, 512, 512);
  cdHeightCtx.fillStyle = "#222222";
  cdHeightCtx.fillRect(0, 0, 512, 512);
  for (let x = 0; x < 512; x += 32) {
    const tone = Math.round((rand() - 0.5) * 26);
    cdMapCtx.fillStyle = `rgb(${182 + tone}, ${126 + Math.round(tone * 0.72)}, ${74 + Math.round(tone * 0.45)})`;
    cdMapCtx.fillRect(x + 2, 0, 22, 512);
    cdRoughCtx.fillStyle = "#a4a4a4";
    cdRoughCtx.fillRect(x + 2, 0, 22, 512);
    cdHeightCtx.fillStyle = "#d8d8d8";
    cdHeightCtx.fillRect(x + 2, 0, 22, 512);
    for (let g = 0; g < 16; g++) {
      cdMapCtx.fillStyle = "rgba(86, 46, 18, 0.2)";
      cdMapCtx.fillRect(x + 4 + rand() * 18, 0, 1.5, 512);
    }
  }
  const cdNormC = heightCanvasToNormalCanvas(cdHeightC, 2.2);
  const createCedarSlatVariant = (repeatX: number, repeatY: number) => ({
    map: track(wrapTex(cdMapC, { srgb: true, repeatX, repeatY, anisotropy: 6 })),
    roughnessMap: track(wrapTex(cdRoughC, { srgb: false, repeatX, repeatY, anisotropy: 6 })),
    normalMap: track(wrapTex(cdNormC, { srgb: false, repeatX, repeatY, anisotropy: 6 })),
  });

  return {
    asphaltMap,
    asphaltRoughnessMap,
    asphaltNormalMap,
    concreteMap,
    concreteRoughnessMap,
    concreteNormalMap,
    brickMap: defaultBrick.map,
    brickRoughnessMap: defaultBrick.roughnessMap,
    brickNormalMap: defaultBrick.normalMap,
    createBrickVariant,
    createCladdingVariant,
    createStoneVariant,
    createStuccoVariant,
    createPrecastConcreteVariant,
    createFasciaCompositeVariant,
    createCedarSlatVariant,
    awningMap,
    awningNormalMap,
    adaStallMap,
    adaAccessAisleMap,
    mulchMap,
    mulchRoughnessMap,
    mulchNormalMap,
    roofMembraneMap,
    roofMembraneRoughnessMap,
    roofMembraneNormalMap,
    stallLineMap,
    driveArrowMap,
    curbYellowMap,
    exteriorMatMap,
    exteriorMatNormalMap,
    aoStripMap,
    rectShadowMap,
    returnDropFrontMap,
    roadMap,
    roadRoughnessMap,
    roadNormalMap,
    createRoadVariant,
    stadiumHatchMap,
    noParkingTriMap,
    speedBumpMap,
    turnArrowMap,
    vinylNormalMap,
    vinylRoughnessMap,
    wheatpasteRoughnessMap,
    lightboxFallbacks,
    landscapeFallbacks,
    dispose: () => {
      for (const tex of allTextures) {
        tex.dispose();
      }
    },
  };
  } finally {
    activeExteriorMaxDim = undefined;
    activeExteriorAnisotropy = 6;
  }
}
