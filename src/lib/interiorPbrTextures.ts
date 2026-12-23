"use client";

import * as THREE from "three";

export interface InteriorTextureBundle {
  tileFloorMap: THREE.CanvasTexture;
  tileFloorRoughnessMap: THREE.CanvasTexture;
  tileFloorNormalMap: THREE.CanvasTexture;

  honeyWoodMap: THREE.CanvasTexture;
  honeyWoodRoughnessMap: THREE.CanvasTexture;
  honeyWoodNormalMap: THREE.CanvasTexture;

  darkWoodMap: THREE.CanvasTexture;
  darkWoodRoughnessMap: THREE.CanvasTexture;
  darkWoodNormalMap: THREE.CanvasTexture;

  cedarWallMap: THREE.CanvasTexture;
  cedarWallRoughnessMap: THREE.CanvasTexture;
  cedarWallNormalMap: THREE.CanvasTexture;

  createCreamWallVariant: (repeatX: number, repeatY: number) => {
    map: THREE.CanvasTexture;
    roughnessMap: THREE.CanvasTexture;
    normalMap: THREE.CanvasTexture;
  };

  ceilingMap: THREE.CanvasTexture;
  ceilingRoughnessMap: THREE.CanvasTexture;
  ceilingBumpMap: THREE.CanvasTexture;

  corkMap: THREE.CanvasTexture;
  clockFaceMap: THREE.CanvasTexture;
  chalkBoardMap: THREE.CanvasTexture;
  noticeSheetMap: THREE.CanvasTexture;

  matMap: THREE.CanvasTexture;
  matBumpMap: THREE.CanvasTexture;

  rectShadowMap: THREE.CanvasTexture;
  aoStripMap: THREE.CanvasTexture;
  neonHaloMap: THREE.CanvasTexture;
  dustSpriteMap: THREE.CanvasTexture;
  crtScreenMap: THREE.CanvasTexture;

  dispose: () => void;
}

let activeInteriorMaxDim: number | undefined;
let activeInteriorAnisotropy = 6;

function makeCanvas(
  w: number,
  h: number
): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const maxDim = activeInteriorMaxDim;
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

function heightToNormalCanvas(
  heightCanvas: HTMLCanvasElement,
  strength: number
): HTMLCanvasElement {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const src = heightCanvas.getContext("2d")!.getImageData(0, 0, w, h).data;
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
    opts.anisotropy ?? activeInteriorAnisotropy,
    activeInteriorAnisotropy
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

function buildWoodGrainSet(
  seed: number,
  baseRgb: [number, number, number],
  darkAlpha: string,
  lightAlpha: string,
  roughBase: number,
  track: (t: THREE.CanvasTexture) => THREE.CanvasTexture
) {
  const [mC, mCtx] = makeCanvas(512, 512);
  const [rC, rCtx] = makeCanvas(512, 512);
  const [hC, hCtx] = makeCanvas(512, 512);
  const rand = seededRand(seed);

  mCtx.fillStyle = `rgb(${baseRgb[0]},${baseRgb[1]},${baseRgb[2]})`;
  mCtx.fillRect(0, 0, 512, 512);
  rCtx.fillStyle = `rgb(${roughBase},${roughBase},${roughBase})`;
  rCtx.fillRect(0, 0, 512, 512);
  hCtx.fillStyle = "#8a8a8a";
  hCtx.fillRect(0, 0, 512, 512);

  for (let y = 0; y < 512; y += 2) {
    const wave = Math.sin(y * 0.065) * 7 + (rand() - 0.5) * 10;
    const r = Math.max(30, Math.min(242, Math.round(baseRgb[0] + wave)));
    const g = Math.max(24, Math.min(220, Math.round(baseRgb[1] + wave * 0.78)));
    const b = Math.max(18, Math.min(185, Math.round(baseRgb[2] + wave * 0.58)));
    mCtx.fillStyle = `rgb(${r},${g},${b})`;
    mCtx.fillRect(0, y, 512, 2);

    const hv = Math.round(134 + wave * 1.8);
    hCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
    hCtx.fillRect(0, y, 512, 2);

    const rv = Math.max(95, Math.min(220, Math.round(roughBase - wave * 1.3)));
    rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
    rCtx.fillRect(0, y, 512, 2);
  }

  for (let i = 0; i < 65; i++) {
    const gy = rand() * 512;
    mCtx.fillStyle = rand() > 0.4 ? darkAlpha : lightAlpha;
    mCtx.fillRect(0, gy, 512, 1 + rand() * 2.2);
  }

  return {
    map: track(wrapTex(mC, { srgb: true, repeatX: 2, repeatY: 2 })),
    roughnessMap: track(wrapTex(rC, { srgb: false, repeatX: 2, repeatY: 2 })),
    normalMap: track(
      wrapTex(heightToNormalCanvas(hC, 1.8), { srgb: false, repeatX: 2, repeatY: 2 })
    ),
  };
}

/**
 * Classic cozy video-store interior PBR textures matching download (2).jpg:
 * - Sage-grey & slate-blue checkered square floor tiles
 * - Honey-walnut / oak shelving & curved counter + darker East wall racks
 * - Off-white matte plaster walls, cork movie pinboard, chalk wallboard, clock & CRT
 */
export function createInteriorTextureBundle(
  roomWidth: number,
  roomDepth: number,
  options?: { maxTextureSize?: number }
): InteriorTextureBundle {
  activeInteriorMaxDim = options?.maxTextureSize;
  activeInteriorAnisotropy =
    options?.maxTextureSize && options.maxTextureSize <= 512 ? 2 : 6;
  try {
  const allTextures: THREE.CanvasTexture[] = [];
  const track = (t: THREE.CanvasTexture) => {
    allTextures.push(t);
    return t;
  };

  // ==================== 1. LARGE-FORMAT PALE CONCRETE-TERRAZZO FLOOR (1024x1024) ====================
  const [tfC, tfCtx] = makeCanvas(1024, 1024);
  const [tfrC, tfrCtx] = makeCanvas(1024, 1024);
  const [tfhC, tfhCtx] = makeCanvas(1024, 1024);
  const tfRand = seededRand(2044);

  // Razor-thin recessed neutral stone grout
  tfCtx.fillStyle = "#a3a19b";
  tfCtx.fillRect(0, 0, 1024, 1024);
  tfrCtx.fillStyle = "#c8c8c8";
  tfrCtx.fillRect(0, 0, 1024, 1024);
  tfhCtx.fillStyle = "#363636";
  tfhCtx.fillRect(0, 0, 1024, 1024);

  const tiles = 2; // 2x2 grid per 2.4m repeat => clean ~1.2m large-format architectural tiles
  const tileSz = 1024 / tiles;
  const grout = 5;

  for (let r = 0; r < tiles; r++) {
    for (let c = 0; c < tiles; c++) {
      const x = c * tileSz + grout / 2;
      const y = r * tileSz + grout / 2;
      const sz = tileSz - grout;
      const shift = Math.round((tfRand() - 0.5) * 9);

      // Warm pale concrete-terrazzo slab (#d8d4cb)
      tfCtx.fillStyle = `rgb(${216 + shift}, ${212 + shift}, ${204 + shift})`;
      tfCtx.fillRect(x, y, sz, sz);

      // Satin concrete-terrazzo sheen (0.46..0.62)
      const rVal = Math.round(122 + tfRand() * 34);
      tfrCtx.fillStyle = `rgb(${rVal},${rVal},${rVal})`;
      tfrCtx.fillRect(x, y, sz, sz);

      const hVal = Math.round(168 + tfRand() * 10);
      tfhCtx.fillStyle = `rgb(${hVal},${hVal},${hVal})`;
      tfhCtx.fillRect(x, y, sz, sz);

      // Delicate terrazzo mineral chips & soft specular aggregate
      for (let k = 0; k < 520; k++) {
        const fx = x + 6 + tfRand() * (sz - 12);
        const fy = y + 6 + tfRand() * (sz - 12);
        const cs = 1.5 + tfRand() * 3.5;
        const chipPick = tfRand();
        tfCtx.fillStyle =
          chipPick > 0.68
            ? "rgba(255,253,248,0.34)"
            : chipPick > 0.34
              ? "rgba(138,134,126,0.22)"
              : "rgba(176,154,128,0.18)";
        tfCtx.fillRect(fx, fy, cs, cs);
      }
    }
  }

  const tileRepeatX = roomWidth / 2.4;
  const tileRepeatY = roomDepth / 2.4;
  const tileFloorMap = track(
    wrapTex(tfC, { srgb: true, repeatX: tileRepeatX, repeatY: tileRepeatY, anisotropy: 8 })
  );
  const tileFloorRoughnessMap = track(
    wrapTex(tfrC, { srgb: false, repeatX: tileRepeatX, repeatY: tileRepeatY, anisotropy: 8 })
  );
  const tileFloorNormalMap = track(
    wrapTex(heightToNormalCanvas(tfhC, 1.8), {
      srgb: false,
      repeatX: tileRepeatX,
      repeatY: tileRepeatY,
      anisotropy: 8,
    })
  );

  // ==================== 2. WARM HONEY-OAK, DARK WALNUT & VERTICAL CEDAR SLATS ====================
  const honey = buildWoodGrainSet(
    4412,
    [182, 134, 82],
    "rgba(104, 62, 26, 0.22)",
    "rgba(226, 184, 130, 0.16)",
    142,
    track
  );
  const darkWood = buildWoodGrainSet(
    7719,
    [104, 68, 42],
    "rgba(42, 24, 12, 0.30)",
    "rgba(148, 102, 66, 0.16)",
    162,
    track
  );

  // Vertical cedar/oak feature wall slats (behind curved Corian counter)
  const [cwSlatC, cwSlatCtx] = makeCanvas(512, 512);
  const [cwSlatRC, cwSlatRCtx] = makeCanvas(512, 512);
  const [cwSlatHC, cwSlatHCtx] = makeCanvas(512, 512);
  const cwSlatRand = seededRand(6114);
  cwSlatCtx.fillStyle = "#191512";
  cwSlatCtx.fillRect(0, 0, 512, 512);
  cwSlatRCtx.fillStyle = "#e0e0e0";
  cwSlatRCtx.fillRect(0, 0, 512, 512);
  cwSlatHCtx.fillStyle = "#1e1e1e";
  cwSlatHCtx.fillRect(0, 0, 512, 512);
  for (let x = 0; x < 512; x += 32) {
    const tone = Math.round((cwSlatRand() - 0.5) * 24);
    cwSlatCtx.fillStyle = `rgb(${178 + tone}, ${124 + Math.round(tone * 0.7)}, ${74 + Math.round(tone * 0.45)})`;
    cwSlatCtx.fillRect(x + 2, 0, 22, 512);
    cwSlatRCtx.fillStyle = "#a2a2a2";
    cwSlatRCtx.fillRect(x + 2, 0, 22, 512);
    cwSlatHCtx.fillStyle = "#d4d4d4";
    cwSlatHCtx.fillRect(x + 2, 0, 22, 512);
    for (let g = 0; g < 18; g++) {
      cwSlatCtx.fillStyle = "rgba(82,45,18,0.16)";
      cwSlatCtx.fillRect(x + 4 + cwSlatRand() * 18, 0, 1.5, 512);
    }
  }
  const cedarWallMap = track(wrapTex(cwSlatC, { srgb: true, repeatX: 3, repeatY: 1, anisotropy: 6 }));
  const cedarWallRoughnessMap = track(wrapTex(cwSlatRC, { srgb: false, repeatX: 3, repeatY: 1, anisotropy: 6 }));
  const cedarWallNormalMap = track(
    wrapTex(heightToNormalCanvas(cwSlatHC, 2.2), { srgb: false, repeatX: 3, repeatY: 1, anisotropy: 6 })
  );

  // ==================== 3. OFF-WHITE CREAM MATTE PLASTER WALLS (512x512) ====================
  const [cwC, cwCtx] = makeCanvas(512, 512);
  const [cwrC, cwrCtx] = makeCanvas(512, 512);
  const [cwhC, cwhCtx] = makeCanvas(512, 512);
  const cwRand = seededRand(8022);

  cwCtx.fillStyle = "#efeae0";
  cwCtx.fillRect(0, 0, 512, 512);
  cwrCtx.fillStyle = "#e6e6e6"; // matte ~0.90
  cwrCtx.fillRect(0, 0, 512, 512);
  cwhCtx.fillStyle = "#929292";
  cwhCtx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 6500; i++) {
    const x = Math.floor(cwRand() * 512);
    const y = Math.floor(cwRand() * 512);
    const v = Math.floor(230 + cwRand() * 16);
    cwCtx.fillStyle = `rgb(${v}, ${v - 4}, ${v - 11})`;
    cwCtx.fillRect(x, y, 2, 2);
    const hv = Math.floor(136 + cwRand() * 22);
    cwhCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
    cwhCtx.fillRect(x, y, 2, 2);
  }

  const cwNormC = heightToNormalCanvas(cwhC, 1.3);
  const createCreamWallVariant = (repeatX: number, repeatY: number) => ({
    map: track(wrapTex(cwC, { srgb: true, repeatX, repeatY, anisotropy: 6 })),
    roughnessMap: track(wrapTex(cwrC, { srgb: false, repeatX, repeatY, anisotropy: 6 })),
    normalMap: track(wrapTex(cwNormC, { srgb: false, repeatX, repeatY, anisotropy: 6 })),
  });

  // ==================== 4. SMOOTH MATTE OFF-WHITE ARCHITECTURAL CEILING (ZERO FLICKER) ====================
  const [ceMap, ceCtx] = makeCanvas(256, 256);
  const [ceRough, cerCtx] = makeCanvas(256, 256);
  const [ceBump, cebCtx] = makeCanvas(256, 256);
  const ceRand = seededRand(5150);

  ceCtx.fillStyle = "#ecebe7";
  ceCtx.fillRect(0, 0, 256, 256);
  cerCtx.fillStyle = "#e4e4e4";
  cerCtx.fillRect(0, 0, 256, 256);
  cebCtx.fillStyle = "#888888";
  cebCtx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 1800; i++) {
    const v = Math.floor(230 + ceRand() * 14);
    ceCtx.fillStyle = `rgb(${v},${v},${v - 2})`;
    ceCtx.fillRect(ceRand() * 256, ceRand() * 256, 2, 2);
  }

  const repeatCeilX = Math.max(6, Math.round(roomWidth * 0.75));
  const repeatCeilY = Math.max(6, Math.round(roomDepth * 0.75));
  const ceilingMap = track(
    wrapTex(ceMap, { srgb: true, repeatX: repeatCeilX, repeatY: repeatCeilY })
  );
  const ceilingRoughnessMap = track(
    wrapTex(ceRough, { srgb: false, repeatX: repeatCeilX, repeatY: repeatCeilY })
  );
  const ceilingBumpMap = track(
    wrapTex(ceBump, { srgb: false, repeatX: repeatCeilX, repeatY: repeatCeilY })
  );

  // ==================== 5. CORK PINBOARD, BACK CHALKBOARD & WALL CLOCK ====================
  const [ckC, ckCtx] = makeCanvas(256, 256);
  const ckRand = seededRand(9941);
  ckCtx.fillStyle = "#b07f4c";
  ckCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 5200; i++) {
    const r = Math.round(146 + ckRand() * 52);
    const g = Math.round(102 + ckRand() * 38);
    const b = Math.round(58 + ckRand() * 26);
    ckCtx.fillStyle = `rgb(${r},${g},${b})`;
    ckCtx.fillRect(ckRand() * 256, ckRand() * 256, 3, 2);
  }
  const corkMap = track(wrapTex(ckC, { srgb: true, repeatX: 2, repeatY: 2 }));

  const [clC, clCtx] = makeCanvas(256, 256);
  clCtx.fillStyle = "#f4f2eb";
  clCtx.beginPath();
  clCtx.arc(128, 128, 120, 0, Math.PI * 2);
  clCtx.fill();
  clCtx.strokeStyle = "#1f2937";
  clCtx.lineWidth = 14;
  clCtx.stroke();
  for (let h = 0; h < 12; h++) {
    const a = (h / 12) * Math.PI * 2 - Math.PI / 2;
    clCtx.strokeStyle = "#1e293b";
    clCtx.lineWidth = h % 3 === 0 ? 5 : 2.5;
    clCtx.beginPath();
    clCtx.moveTo(128 + Math.cos(a) * 86, 128 + Math.sin(a) * 86);
    clCtx.lineTo(128 + Math.cos(a) * 102, 128 + Math.sin(a) * 102);
    clCtx.stroke();
  }
  clCtx.strokeStyle = "#0f172a";
  clCtx.lineWidth = 6;
  clCtx.lineCap = "round";
  clCtx.beginPath();
  clCtx.moveTo(128, 128);
  clCtx.lineTo(128 - 44, 128 - 28);
  clCtx.stroke();
  clCtx.lineWidth = 4;
  clCtx.beginPath();
  clCtx.moveTo(128, 128);
  clCtx.lineTo(128 + 18, 128 - 76);
  clCtx.stroke();
  clCtx.fillStyle = "#b91c1c";
  clCtx.beginPath();
  clCtx.arc(128, 128, 7, 0, Math.PI * 2);
  clCtx.fill();
  const clockFaceMap = track(wrapTex(clC, { srgb: true }));

  const [cbC, cbCtx] = makeCanvas(512, 256);
  cbCtx.fillStyle = "#1f4232";
  cbCtx.fillRect(0, 0, 512, 256);
  cbCtx.fillStyle = "rgba(255,255,255,0.05)";
  for (let i = 0; i < 180; i++) {
    cbCtx.fillRect((i * 37) % 512, (i * 53) % 256, 22, 4);
  }
  cbCtx.fillStyle = "#e2e8f0";
  cbCtx.font = "bold 24px monospace";
  cbCtx.fillText("VIDEO STORE STAFF PICKS", 36, 56);
  cbCtx.fillStyle = "#fde68a";
  cbCtx.font = "17px monospace";
  cbCtx.fillText("• 3-NIGHT RENTAL SPECIAL", 42, 108);
  cbCtx.fillText("• ALL LETTERBOXD WATCHED TAPES", 42, 146);
  cbCtx.fillText("• CLICK MONITOR OR [E] TO IMPORT", 42, 184);
  const chalkBoardMap = track(wrapTex(cbC, { srgb: true }));

  const [nsC, nsCtx] = makeCanvas(256, 320);
  nsCtx.fillStyle = "#f4f2ec";
  nsCtx.fillRect(0, 0, 256, 320);
  nsCtx.fillStyle = "#1e293b";
  nsCtx.fillRect(24, 28, 208, 22);
  nsCtx.fillStyle = "#64748b";
  for (let y = 74; y < 275; y += 22) {
    nsCtx.fillRect(26, y, 140 + ((y * 19) % 60), 8);
  }
  const noticeSheetMap = track(wrapTex(nsC, { srgb: true }));

  // ==================== 6. WELCOME MAT, CONTACT SHADOW, AO STRIP, CRT ====================
  const [mMap, mCtx] = makeCanvas(256, 128);
  const [mBump, mbCtx] = makeCanvas(256, 128);
  mCtx.fillStyle = "#181a20";
  mCtx.fillRect(0, 0, 256, 128);
  mbCtx.fillStyle = "#505050";
  mbCtx.fillRect(0, 0, 256, 128);
  for (let y = 8; y < 120; y += 10) {
    mCtx.fillStyle = "#262932";
    mCtx.fillRect(8, y, 240, 4);
    mbCtx.fillStyle = "#dcdcdc";
    mbCtx.fillRect(8, y, 240, 4);
  }
  const matMap = track(wrapTex(mMap, { srgb: true }));
  const matBumpMap = track(wrapTex(mBump, { srgb: false }));

  const [rsCanvas, rsCtx] = makeCanvas(128, 128);
  const rsGrad = rsCtx.createRadialGradient(64, 64, 14, 64, 64, 62);
  rsGrad.addColorStop(0, "rgba(0, 0, 0, 0.72)");
  rsGrad.addColorStop(0.65, "rgba(0, 0, 0, 0.34)");
  rsGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
  rsCtx.fillStyle = rsGrad;
  rsCtx.fillRect(0, 0, 128, 128);
  const rectShadowMap = track(wrapTex(rsCanvas, { srgb: true }));

  const [aoCanvas, aoCtx] = makeCanvas(64, 128);
  const aoGrad = aoCtx.createLinearGradient(0, 0, 0, 128);
  aoGrad.addColorStop(0, "rgba(0, 0, 0, 0.36)");
  aoGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
  aoCtx.fillStyle = aoGrad;
  aoCtx.fillRect(0, 0, 64, 128);
  const aoStripMap = track(wrapTex(aoCanvas, { srgb: true }));

  const [nhCanvas, nhCtx] = makeCanvas(256, 128);
  const nhGrad = nhCtx.createRadialGradient(128, 64, 8, 128, 64, 124);
  nhGrad.addColorStop(0, "rgba(255, 255, 255, 0.85)");
  nhGrad.addColorStop(0.45, "rgba(255, 255, 255, 0.25)");
  nhGrad.addColorStop(1, "rgba(255, 255, 255, 0)");
  nhCtx.fillStyle = nhGrad;
  nhCtx.fillRect(0, 0, 256, 128);
  const neonHaloMap = track(wrapTex(nhCanvas, { srgb: true }));

  const [dsCanvas, dsCtx] = makeCanvas(64, 64);
  const dsGrad = dsCtx.createRadialGradient(32, 32, 1, 32, 32, 30);
  dsGrad.addColorStop(0, "rgba(255, 244, 214, 0.95)");
  dsGrad.addColorStop(0.45, "rgba(255, 244, 214, 0.35)");
  dsGrad.addColorStop(1, "rgba(255, 244, 214, 0)");
  dsCtx.fillStyle = dsGrad;
  dsCtx.fillRect(0, 0, 64, 64);
  const dustSpriteMap = track(wrapTex(dsCanvas, { srgb: true }));

  const [crtCanvas, crtCtx] = makeCanvas(512, 384);
  crtCtx.fillStyle = "#061412";
  crtCtx.fillRect(0, 0, 512, 384);
  const crtGrad = crtCtx.createRadialGradient(256, 192, 40, 256, 192, 260);
  crtGrad.addColorStop(0, "rgba(16, 185, 129, 0.24)");
  crtGrad.addColorStop(1, "rgba(0, 0, 0, 0.55)");
  crtCtx.fillStyle = crtGrad;
  crtCtx.fillRect(0, 0, 512, 384);
  crtCtx.strokeStyle = "rgba(52, 211, 153, 0.55)";
  crtCtx.lineWidth = 4;
  crtCtx.strokeRect(20, 20, 472, 344);
  crtCtx.fillStyle = "#6ee7b7";
  crtCtx.font = "bold 24px monospace";
  crtCtx.fillText("VIDEO STORE OS v2.5", 44, 72);
  crtCtx.fillStyle = "#a7f3d0";
  crtCtx.font = "18px monospace";
  crtCtx.fillText("> LETTERBOXD LIBRARY ONLINE", 44, 128);
  crtCtx.fillText("> PRESS [E] OR CLICK MONITOR", 44, 166);
  crtCtx.fillStyle = "#fde68a";
  crtCtx.fillText("> SEARCH • FILTER • IMPORT ZIP", 44, 212);
  crtCtx.fillStyle = "#34d399";
  crtCtx.fillText("READY_", 44, 292);
  crtCtx.fillStyle = "rgba(0, 0, 0, 0.34)";
  for (let y = 0; y < 384; y += 6) {
    crtCtx.fillRect(0, y, 512, 2);
  }
  const crtScreenMap = track(wrapTex(crtCanvas, { srgb: true }));

  return {
    tileFloorMap,
    tileFloorRoughnessMap,
    tileFloorNormalMap,
    honeyWoodMap: honey.map,
    honeyWoodRoughnessMap: honey.roughnessMap,
    honeyWoodNormalMap: honey.normalMap,
    darkWoodMap: darkWood.map,
    darkWoodRoughnessMap: darkWood.roughnessMap,
    darkWoodNormalMap: darkWood.normalMap,
    cedarWallMap,
    cedarWallRoughnessMap,
    cedarWallNormalMap,
    createCreamWallVariant,
    ceilingMap,
    ceilingRoughnessMap,
    ceilingBumpMap,
    corkMap,
    clockFaceMap,
    chalkBoardMap,
    noticeSheetMap,
    matMap,
    matBumpMap,
    rectShadowMap,
    aoStripMap,
    neonHaloMap,
    dustSpriteMap,
    crtScreenMap,
    dispose: () => {
      for (const tex of allTextures) {
        tex.dispose();
      }
    },
  };
  } finally {
    activeInteriorMaxDim = undefined;
    activeInteriorAnisotropy = 6;
  }
}
