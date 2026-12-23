"use client";

import * as THREE from "three";

export interface BotanicalTextureBundle {
  barkMap: THREE.CanvasTexture;
  barkRoughnessMap: THREE.CanvasTexture;
  barkNormalMap: THREE.CanvasTexture;

  palmBarkMap: THREE.CanvasTexture;
  palmBarkRoughnessMap: THREE.CanvasTexture;
  palmBarkNormalMap: THREE.CanvasTexture;

  leafClusterMap: THREE.CanvasTexture;
  palmFrondMap: THREE.CanvasTexture;
  hedgeTwigMap: THREE.CanvasTexture;
  grassTuftMap: THREE.CanvasTexture;
  ornamentalGrassMap: THREE.CanvasTexture;
  ficusLeafMap: THREE.CanvasTexture;

  lawnMap: THREE.CanvasTexture;
  lawnRoughnessMap: THREE.CanvasTexture;
  lawnNormalMap: THREE.CanvasTexture;

  canopyShadowMap: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(
  w: number,
  h: number
): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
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

function bleedTransparentEdges(
  canvas: HTMLCanvasElement,
  r: number,
  g: number,
  b: number
) {
  const ctx = canvas.getContext("2d")!;
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] === 0) {
      d[i] = r;
      d[i + 1] = g;
      d[i + 2] = b;
    }
  }
  ctx.putImageData(img, 0, 0);
}

function wrapTex(
  canvas: HTMLCanvasElement,
  opts: {
    srgb: boolean;
    repeatX?: number;
    repeatY?: number;
    anisotropy?: number;
  }
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = opts.anisotropy ?? 4;
  tex.colorSpace = opts.srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (opts.repeatX !== undefined || opts.repeatY !== undefined) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(opts.repeatX ?? 1, opts.repeatY ?? 1);
  }
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates an organically tapered TubeGeometry along a 3D spline so tree trunks
 * flare naturally at the roots and narrow smoothly toward the crown tips.
 */
export function createTaperedBranchGeometry(
  points: THREE.Vector3[],
  tubularSegments: number,
  radiusStart: number,
  radiusEnd: number,
  radialSegments = 8,
  rootFlare = 0.25
): THREE.TubeGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const geo = new THREE.TubeGeometry(
    curve,
    tubularSegments,
    1.0,
    radialSegments,
    false
  );
  const posAttr = geo.attributes.position as THREE.BufferAttribute;
  const ringVerts = radialSegments + 1;
  const center = new THREE.Vector3();
  const v = new THREE.Vector3();

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    curve.getPointAt(t, center);
    const flare = rootFlare > 0 ? Math.exp(-t * 10) * rootFlare : 0;
    const radius = radiusStart * (1 - t) + radiusEnd * t + flare;

    for (let j = 0; j < ringVerts; j++) {
      const idx = i * ringVerts + j;
      v.fromBufferAttribute(posAttr, idx);
      v.sub(center).multiplyScalar(radius).add(center);
      posAttr.setXYZ(idx, v.x, v.y, v.z);
    }
  }

  posAttr.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

function drawSerratedLeaf(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  len: number,
  wid: number,
  angle: number,
  colorA: string,
  colorB: string
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);

  const grad = ctx.createLinearGradient(0, 0, len, 0);
  grad.addColorStop(0, colorA);
  grad.addColorStop(1, colorB);
  ctx.fillStyle = grad;

  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(len * 0.35, -wid, len, 0);
  ctx.quadraticCurveTo(len * 0.35, wid, 0, 0);
  ctx.closePath();
  ctx.fill();

  // Subtle central leaf vein
  ctx.strokeStyle = "rgba(180, 215, 130, 0.35)";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(2, 0);
  ctx.lineTo(len * 0.82, 0);
  ctx.stroke();

  ctx.restore();
}

export function createBotanicalTextureBundle(): BotanicalTextureBundle {
  const allTextures: THREE.CanvasTexture[] = [];
  const track = (t: THREE.CanvasTexture) => {
    allTextures.push(t);
    return t;
  };

  // ==================== 1. FURROWED DECIDUOUS BARK PBR ====================
  const [bkC, bkCtx] = makeCanvas(256, 512);
  const [bkrC, bkrCtx] = makeCanvas(256, 512);
  const [bkhC, bkhCtx] = makeCanvas(256, 512);
  const bkRand = seededRand(4109);

  bkCtx.fillStyle = "#3f3229";
  bkCtx.fillRect(0, 0, 256, 512);
  bkrCtx.fillStyle = "#e4e4e4";
  bkrCtx.fillRect(0, 0, 256, 512);
  bkhCtx.fillStyle = "#808080";
  bkhCtx.fillRect(0, 0, 256, 512);

  for (let i = 0; i < 420; i++) {
    const x = bkRand() * 256;
    const y = bkRand() * 512;
    const w = 2 + bkRand() * 7;
    const h = 18 + bkRand() * 75;
    const dark = bkRand() > 0.42;
    bkCtx.fillStyle = dark ? "rgba(28,21,16,0.55)" : "rgba(96,79,64,0.38)";
    bkCtx.fillRect(x, y, w, h);
    bkhCtx.fillStyle = dark ? "#383838" : "#c8c8c8";
    bkhCtx.fillRect(x, y, w, h);
    bkrCtx.fillStyle = dark ? "#f2f2f2" : "#cfcfcf";
    bkrCtx.fillRect(x, y, w, h);
  }
  const barkMap = track(
    wrapTex(bkC, { srgb: true, repeatX: 2, repeatY: 4 })
  );
  const barkRoughnessMap = track(
    wrapTex(bkrC, { srgb: false, repeatX: 2, repeatY: 4 })
  );
  const barkNormalMap = track(
    wrapTex(heightToNormalCanvas(bkhC, 2.4), { srgb: false, repeatX: 2, repeatY: 4 })
  );

  // ==================== 2. RINGED PALM BARK PBR ====================
  const [pbC, pbCtx] = makeCanvas(256, 512);
  const [pbrC, pbrCtx] = makeCanvas(256, 512);
  const [pbhC, pbhCtx] = makeCanvas(256, 512);
  const pbRand = seededRand(7123);

  pbCtx.fillStyle = "#5c4a3d";
  pbCtx.fillRect(0, 0, 256, 512);
  pbrCtx.fillStyle = "#dedede";
  pbrCtx.fillRect(0, 0, 256, 512);
  pbhCtx.fillStyle = "#888888";
  pbhCtx.fillRect(0, 0, 256, 512);

  for (let y = 0; y < 512; y += 22) {
    // Horizontal ringed leaf-base scars
    const shade = Math.floor(68 + pbRand() * 24);
    pbCtx.fillStyle = `rgb(${shade}, ${shade - 12}, ${shade - 22})`;
    pbCtx.fillRect(0, y, 256, 7);
    pbCtx.fillStyle = "rgba(32, 24, 18, 0.55)";
    pbCtx.fillRect(0, y + 6, 256, 3);
    pbhCtx.fillStyle = "#cbcbcb";
    pbhCtx.fillRect(0, y, 256, 6);
    pbhCtx.fillStyle = "#2d2d2d";
    pbhCtx.fillRect(0, y + 6, 256, 4);
  }
  for (let i = 0; i < 900; i++) {
    pbCtx.fillStyle = pbRand() > 0.5 ? "rgba(38,28,20,0.28)" : "rgba(125,105,88,0.2)";
    pbCtx.fillRect(pbRand() * 256, pbRand() * 512, 2, 10);
  }
  const palmBarkMap = track(
    wrapTex(pbC, { srgb: true, repeatX: 1, repeatY: 6 })
  );
  const palmBarkRoughnessMap = track(
    wrapTex(pbrC, { srgb: false, repeatX: 1, repeatY: 6 })
  );
  const palmBarkNormalMap = track(
    wrapTex(heightToNormalCanvas(pbhC, 2.5), { srgb: false, repeatX: 1, repeatY: 6 })
  );

  // ==================== 3. ALPHA-TESTED DECIDUOUS LEAF-CLUSTER CARD (512x512) ====================
  const [lcC, lcCtx] = makeCanvas(512, 512);
  const lcRand = seededRand(8441);
  lcCtx.clearRect(0, 0, 512, 512);

  // Woody branchlet stems
  lcCtx.strokeStyle = "#3f2e20";
  lcCtx.lineWidth = 6;
  lcCtx.lineCap = "round";
  const twigs: [number, number, number, number][] = [
    [256, 460, 256, 175],
    [256, 355, 130, 230],
    [256, 320, 385, 205],
    [256, 240, 165, 115],
    [256, 215, 348, 105],
  ];
  for (const [x0, y0, x1, y1] of twigs) {
    lcCtx.beginPath();
    lcCtx.moveTo(x0, y0);
    lcCtx.lineTo(x1, y1);
    lcCtx.stroke();
  }

  // Dense serrated leaf cluster (~46 varied individual leaves)
  const leafColors = [
    ["#274923", "#3e6b31"],
    ["#31572a", "#4e803c"],
    ["#213f1e", "#38602c"],
    ["#3d6630", "#618f48"],
  ];
  for (let i = 0; i < 46; i++) {
    const t = twigs[i % twigs.length];
    const u = 0.25 + lcRand() * 0.85;
    const bx = t[0] + (t[2] - t[0]) * u + (lcRand() - 0.5) * 34;
    const by = t[1] + (t[3] - t[1]) * u + (lcRand() - 0.5) * 34;
    const ang = -Math.PI * 0.85 + lcRand() * Math.PI * 1.4;
    const len = 48 + lcRand() * 44;
    const wid = 17 + lcRand() * 14;
    const [ca, cb] = leafColors[i % leafColors.length];
    drawSerratedLeaf(lcCtx, bx, by, len, wid, ang, ca, cb);
  }
  bleedTransparentEdges(lcC, 42, 74, 34);
  const leafClusterMap = track(wrapTex(lcC, { srgb: true }));

  // ==================== 4. ALPHA-TESTED PINNATE PALM FROND (512x512) ====================
  const [pfC, pfCtx] = makeCanvas(512, 512);
  const pfRand = seededRand(5301);
  pfCtx.clearRect(0, 0, 512, 512);

  // Central rachis rib along Y (bottom=stem base at y=500, tip at y=16)
  const rGrad = pfCtx.createLinearGradient(256, 500, 256, 16);
  rGrad.addColorStop(0, "#4c5f2b");
  rGrad.addColorStop(1, "#6b8538");
  pfCtx.strokeStyle = rGrad;
  pfCtx.lineWidth = 9;
  pfCtx.lineCap = "round";
  pfCtx.beginPath();
  pfCtx.moveTo(256, 500);
  pfCtx.lineTo(256, 20);
  pfCtx.stroke();

  // ~44 individual pointed palm leaflets fanning out cleanly from rachis
  for (let i = 0; i < 23; i++) {
    const frac = i / 22; // 0 = base, 1 = tip
    const py = 468 - frac * 430;
    const span = Math.sin(frac * Math.PI * 0.88 + 0.22) * 212;
    const droop = 18 + frac * 16;

    for (const side of [-1, 1] as const) {
      const tipX = 256 + side * (span * (0.9 + pfRand() * 0.16));
      const tipY = py - droop - pfRand() * 14;
      const g = pfCtx.createLinearGradient(256, py, tipX, tipY);
      g.addColorStop(0, "#2f5724");
      g.addColorStop(0.75, "#467532");
      g.addColorStop(1, pfRand() > 0.72 ? "#7a8540" : "#5a8b3d");
      pfCtx.fillStyle = g;
      pfCtx.beginPath();
      pfCtx.moveTo(256, py + 4);
      pfCtx.quadraticCurveTo(
        256 + side * span * 0.45,
        py - droop * 0.85 - 8,
        tipX,
        tipY
      );
      pfCtx.quadraticCurveTo(
        256 + side * span * 0.45,
        py - droop * 0.25 + 6,
        256,
        py - 5
      );
      pfCtx.closePath();
      pfCtx.fill();
    }
  }
  bleedTransparentEdges(pfC, 48, 82, 36);
  const palmFrondMap = track(wrapTex(pfC, { srgb: true }));

  // ==================== 5. HEDGE & SHRUB TWIG CARD (256x256) ====================
  const [hgC, hgCtx] = makeCanvas(256, 256);
  const hgRand = seededRand(2904);
  hgCtx.clearRect(0, 0, 256, 256);
  for (let i = 0; i < 42; i++) {
    const cx = 42 + hgRand() * 172;
    const cy = 42 + hgRand() * 172;
    const ang = hgRand() * Math.PI * 2;
    const len = 28 + hgRand() * 24;
    const wid = 12 + hgRand() * 8;
    const shade = hgRand() > 0.45 ? "#294d26" : "#3a6632";
    const tip = hgRand() > 0.5 ? "#4a7a3e" : "#345c2c";
    drawSerratedLeaf(hgCtx, cx, cy, len, wid, ang, shade, tip);
  }
  bleedTransparentEdges(hgC, 40, 72, 34);
  const hedgeTwigMap = track(wrapTex(hgC, { srgb: true }));

  // ==================== 6. GRASS TUFT CARD (128x128) ====================
  const [gtC, gtCtx] = makeCanvas(128, 128);
  const gtRand = seededRand(611);
  gtCtx.clearRect(0, 0, 128, 128);
  for (let i = 0; i < 16; i++) {
    const bx = 28 + gtRand() * 72;
    const tx = bx + (bx - 64) * 0.55 + (gtRand() - 0.5) * 14;
    const ty = 14 + gtRand() * 42;
    gtCtx.strokeStyle = gtRand() > 0.4 ? "#3b612e" : "#51783c";
    gtCtx.lineWidth = 3.5;
    gtCtx.lineCap = "round";
    gtCtx.beginPath();
    gtCtx.moveTo(bx, 122);
    gtCtx.quadraticCurveTo((bx + tx) / 2, (122 + ty) / 2 - 8, tx, ty);
    gtCtx.stroke();
  }
  bleedTransparentEdges(gtC, 54, 86, 40);
  const grassTuftMap = track(wrapTex(gtC, { srgb: true }));

  // ==================== 6b. WISPY ORNAMENTAL GRASS FAN CARD (256x256) ====================
  const [ogC, ogCtx] = makeCanvas(256, 256);
  const ogRand = seededRand(8391);
  ogCtx.clearRect(0, 0, 256, 256);
  for (let i = 0; i < 34; i++) {
    const bx = 94 + ogRand() * 68;
    const spread = (bx - 128) * 1.45 + (ogRand() - 0.5) * 44;
    const tx = bx + spread;
    const ty = 18 + ogRand() * 88;
    const grad = ogCtx.createLinearGradient(bx, 248, tx, ty);
    grad.addColorStop(0, "#354e28");
    grad.addColorStop(0.55, ogRand() > 0.45 ? "#697e48" : "#5b713d");
    grad.addColorStop(1, ogRand() > 0.5 ? "#b5ab68" : "#96a05d");
    ogCtx.strokeStyle = grad;
    ogCtx.lineWidth = 2.6 + ogRand() * 1.6;
    ogCtx.lineCap = "round";
    ogCtx.beginPath();
    ogCtx.moveTo(bx, 248);
    ogCtx.quadraticCurveTo(bx + spread * 0.45, 118 + ogRand() * 28, tx, ty);
    ogCtx.stroke();
  }
  bleedTransparentEdges(ogC, 90, 108, 60);
  const ornamentalGrassMap = track(wrapTex(ogC, { srgb: true }));

  // ==================== 6c. INDOOR FIDDLE-LEAF / FICUS LEAF CARD (256x256) ====================
  const [flC, flCtx] = makeCanvas(256, 256);
  const flRand = seededRand(4192);
  flCtx.clearRect(0, 0, 256, 256);
  for (let i = 0; i < 7; i++) {
    const cx = 62 + flRand() * 132;
    const cy = 58 + flRand() * 136;
    const ang = flRand() * Math.PI * 2;
    const len = 54 + flRand() * 32;
    const wid = 34 + flRand() * 16;
    const shade = flRand() > 0.4 ? "#224c30" : "#2f643e";
    const tip = "#3d7a4c";
    drawSerratedLeaf(flCtx, cx, cy, len, wid, ang, shade, tip);
  }
  bleedTransparentEdges(flC, 38, 76, 48);
  const ficusLeafMap = track(wrapTex(flC, { srgb: true }));

  // ==================== 7. MOWED TURF LAWN PBR (512x512) ====================
  const [lwC, lwCtx] = makeCanvas(512, 512);
  const [lwrC, lwrCtx] = makeCanvas(512, 512);
  const [lwhC, lwhCtx] = makeCanvas(512, 512);
  const lwRand = seededRand(9021);

  lwCtx.fillStyle = "#2b4725";
  lwCtx.fillRect(0, 0, 512, 512);
  lwrCtx.fillStyle = "#eaeaea"; // matte ~0.92
  lwrCtx.fillRect(0, 0, 512, 512);
  lwhCtx.fillStyle = "#7e7e7e";
  lwhCtx.fillRect(0, 0, 512, 512);

  // Subtle mowed turf striping
  for (let x = 0; x < 512; x += 64) {
    lwCtx.fillStyle =
      (x / 64) % 2 === 0 ? "rgba(62, 102, 48, 0.14)" : "rgba(22, 38, 18, 0.14)";
    lwCtx.fillRect(x, 0, 64, 512);
  }
  for (let i = 0; i < 24000; i++) {
    const x = Math.floor(lwRand() * 512);
    const y = Math.floor(lwRand() * 512);
    const r = Math.floor(32 + lwRand() * 34);
    const g = Math.floor(58 + lwRand() * 48);
    const b = Math.floor(26 + lwRand() * 24);
    lwCtx.fillStyle = `rgb(${r},${g},${b})`;
    lwCtx.fillRect(x, y, 2, 3);

    const hv = Math.floor(92 + lwRand() * 76);
    lwhCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
    lwhCtx.fillRect(x, y, 2, 2);
  }

  const lawnMap = track(
    wrapTex(lwC, { srgb: true, repeatX: 0.25, repeatY: 0.25, anisotropy: 6 })
  );
  const lawnRoughnessMap = track(
    wrapTex(lwrC, { srgb: false, repeatX: 0.25, repeatY: 0.25, anisotropy: 6 })
  );
  const lawnNormalMap = track(
    wrapTex(heightToNormalCanvas(lwhC, 1.4), {
      srgb: false,
      repeatX: 0.25,
      repeatY: 0.25,
      anisotropy: 6,
    })
  );

  // ==================== 8. DAPPLED CANOPY GROUND SHADOW DECAL ====================
  const [csC, csCtx] = makeCanvas(256, 256);
  const csRand = seededRand(114);
  const csGrad = csCtx.createRadialGradient(128, 128, 16, 128, 128, 122);
  csGrad.addColorStop(0, "rgba(0, 0, 0, 0.56)");
  csGrad.addColorStop(0.65, "rgba(0, 0, 0, 0.34)");
  csGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
  csCtx.fillStyle = csGrad;
  csCtx.fillRect(0, 0, 256, 256);
  // Subtle dappled light gaps through foliage
  csCtx.globalCompositeOperation = "destination-out";
  for (let i = 0; i < 42; i++) {
    const a = csRand() * Math.PI * 2;
    const rad = 20 + csRand() * 72;
    const px = 128 + Math.cos(a) * rad;
    const py = 128 + Math.sin(a) * rad;
    csCtx.fillStyle = "rgba(0,0,0,0.38)";
    csCtx.beginPath();
    csCtx.arc(px, py, 4 + csRand() * 7, 0, Math.PI * 2);
    csCtx.fill();
  }
  csCtx.globalCompositeOperation = "source-over";
  const canopyShadowMap = track(wrapTex(csC, { srgb: true }));

  return {
    barkMap,
    barkRoughnessMap,
    barkNormalMap,
    palmBarkMap,
    palmBarkRoughnessMap,
    palmBarkNormalMap,
    leafClusterMap,
    palmFrondMap,
    hedgeTwigMap,
    grassTuftMap,
    ornamentalGrassMap,
    ficusLeafMap,
    lawnMap,
    lawnRoughnessMap,
    lawnNormalMap,
    canopyShadowMap,
    dispose: () => {
      for (const tex of allTextures) {
        tex.dispose();
      }
    },
  };
}
