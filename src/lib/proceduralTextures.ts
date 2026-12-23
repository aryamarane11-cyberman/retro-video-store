"use client";

import * as THREE from "three";
import type { LetterboxdList, MovieItem } from "@/types/movie";

const textureCache = new Map<string, THREE.Texture>();
const coverCache = new Map<string, THREE.Texture>();
const posterLoadingSet = new Set<string>();

function createCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  options: {
    srgb?: boolean;
    repeatX?: number;
    repeatY?: number;
  } = {}
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 4;
  tex.colorSpace = options.srgb === false ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  if (options.repeatX || options.repeatY) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(options.repeatX ?? 1, options.repeatY ?? 1);
  }
  tex.needsUpdate = true;
  return tex;
}

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function getAsphaltTextures(): {
  map: THREE.Texture;
  roughnessMap: THREE.Texture;
} {
  const key = "asphalt-v1";
  const cachedMap = textureCache.get(`${key}-map`);
  const cachedRough = textureCache.get(`${key}-rough`);
  if (cachedMap && cachedRough) {
    return { map: cachedMap, roughnessMap: cachedRough };
  }

  const [canvas, ctx] = createCanvas(256, 256);
  const [rCanvas, rCtx] = createCanvas(256, 256);
  const rand = seededRand(4049);

  ctx.fillStyle = "#292d38";
  ctx.fillRect(0, 0, 256, 256);
  rCtx.fillStyle = "#b8b8b8";
  rCtx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 4200; i++) {
    const x = Math.floor(rand() * 256);
    const y = Math.floor(rand() * 256);
    const size = rand() > 0.85 ? 2 : 1;
    const tone = Math.floor(32 + rand() * 34);
    ctx.fillStyle = `rgb(${tone}, ${tone + 4}, ${tone + 12})`;
    ctx.fillRect(x, y, size, size);

    const rTone = Math.floor(155 + rand() * 75);
    rCtx.fillStyle = `rgb(${rTone}, ${rTone}, ${rTone})`;
    rCtx.fillRect(x, y, size, size);
  }

  const map = finalizeTexture(canvas, { srgb: true, repeatX: 9, repeatY: 9 });
  const roughnessMap = finalizeTexture(rCanvas, {
    srgb: false,
    repeatX: 9,
    repeatY: 9,
  });

  textureCache.set(`${key}-map`, map);
  textureCache.set(`${key}-rough`, roughnessMap);
  return { map, roughnessMap };
}

export function getRadialShadowTexture(): THREE.Texture {
  const key = "radial-contact-shadow-v1";
  const cached = textureCache.get(key);
  if (cached) return cached;

  const [canvas, ctx] = createCanvas(256, 256);
  const grad = ctx.createRadialGradient(128, 128, 18, 128, 128, 124);
  grad.addColorStop(0, "rgba(0, 0, 0, 0.72)");
  grad.addColorStop(0.55, "rgba(0, 0, 0, 0.42)");
  grad.addColorStop(0.85, "rgba(0, 0, 0, 0.12)");
  grad.addColorStop(1, "rgba(0, 0, 0, 0.0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  const tex = finalizeTexture(canvas, { srgb: true });
  textureCache.set(key, tex);
  return tex;
}

export function getConcreteTexture(): THREE.Texture {
  const key = "concrete-v1";
  const cached = textureCache.get(key);
  if (cached) return cached;

  const [canvas, ctx] = createCanvas(256, 256);
  const rand = seededRand(9911);
  ctx.fillStyle = "#8a909b";
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 3000; i++) {
    const x = Math.floor(rand() * 256);
    const y = Math.floor(rand() * 256);
    const v = Math.floor(118 + rand() * 44);
    ctx.fillStyle = `rgb(${v}, ${v + 2}, ${v + 6})`;
    ctx.fillRect(x, y, 2, 2);
  }

  ctx.strokeStyle = "rgba(65,70,78,0.35)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 128);
  ctx.lineTo(256, 128);
  ctx.stroke();

  const tex = finalizeTexture(canvas, { srgb: true, repeatX: 6, repeatY: 2 });
  textureCache.set(key, tex);
  return tex;
}

export function getBrickTextures(): {
  map: THREE.Texture;
  bumpMap: THREE.Texture;
} {
  const key = "brick-v1";
  const cachedMap = textureCache.get(`${key}-map`);
  const cachedBump = textureCache.get(`${key}-bump`);
  if (cachedMap && cachedBump) {
    return { map: cachedMap, bumpMap: cachedBump };
  }

  const [canvas, ctx] = createCanvas(256, 256);
  const [bCanvas, bCtx] = createCanvas(256, 256);
  const rand = seededRand(1994);

  // Mortar base
  ctx.fillStyle = "#91877d";
  ctx.fillRect(0, 0, 256, 256);
  bCtx.fillStyle = "#303030";
  bCtx.fillRect(0, 0, 256, 256);

  const rows = 8;
  const cols = 4;
  const rowH = 256 / rows;
  const colW = 256 / cols;

  for (let r = 0; r < rows; r++) {
    const offset = r % 2 === 0 ? 0 : colW / 2;
    for (let c = -1; c <= cols; c++) {
      const x = c * colW + offset + 2;
      const y = r * rowH + 2;
      const w = colW - 4;
      const h = rowH - 4;
      const red = Math.floor(110 + rand() * 44);
      const green = Math.floor(50 + rand() * 22);
      const blue = Math.floor(42 + rand() * 18);
      ctx.fillStyle = `rgb(${red}, ${green}, ${blue})`;
      ctx.fillRect(x, y, w, h);

      const bump = Math.floor(175 + rand() * 55);
      bCtx.fillStyle = `rgb(${bump}, ${bump}, ${bump})`;
      bCtx.fillRect(x, y, w, h);
    }
  }

  const map = finalizeTexture(canvas, { srgb: true, repeatX: 4, repeatY: 2.2 });
  const bumpMap = finalizeTexture(bCanvas, {
    srgb: false,
    repeatX: 4,
    repeatY: 2.2,
  });

  textureCache.set(`${key}-map`, map);
  textureCache.set(`${key}-bump`, bumpMap);
  return { map, bumpMap };
}

export function getCinemaCarpetTextures(): {
  map: THREE.Texture;
  bumpMap: THREE.Texture;
} {
  const key = "carpet-v1";
  const cachedMap = textureCache.get(`${key}-map`);
  const cachedBump = textureCache.get(`${key}-bump`);
  if (cachedMap && cachedBump) {
    return { map: cachedMap, bumpMap: cachedBump };
  }

  const [canvas, ctx] = createCanvas(256, 256);
  const [bCanvas, bCtx] = createCanvas(256, 256);
  const rand = seededRand(1998);

  // Deep indigo/burgundy cinema carpet base
  ctx.fillStyle = "#191c3a";
  ctx.fillRect(0, 0, 256, 256);

  // Subtle burgundy diamond grid
  ctx.strokeStyle = "rgba(138, 32, 66, 0.55)";
  ctx.lineWidth = 3;
  for (let i = -256; i < 512; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 256, 256);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(i + 256, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();
  }

  // Retro 90s arcade/cinema speckles & chevrons
  const accents = ["#e11d48", "#f59e0b", "#38bdf8", "#a855f7"];
  for (let i = 0; i < 90; i++) {
    const x = rand() * 240 + 8;
    const y = rand() * 240 + 8;
    ctx.strokeStyle = accents[Math.floor(rand() * accents.length)];
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, 4 + rand() * 5, rand() * Math.PI, rand() * Math.PI + 1.8);
    ctx.stroke();
  }

  bCtx.fillStyle = "#808080";
  bCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4000; i++) {
    const x = Math.floor(rand() * 256);
    const y = Math.floor(rand() * 256);
    const v = Math.floor(95 + rand() * 75);
    bCtx.fillStyle = `rgb(${v},${v},${v})`;
    bCtx.fillRect(x, y, 2, 2);
  }

  const map = finalizeTexture(canvas, { srgb: true, repeatX: 7, repeatY: 8 });
  const bumpMap = finalizeTexture(bCanvas, {
    srgb: false,
    repeatX: 7,
    repeatY: 8,
  });

  textureCache.set(`${key}-map`, map);
  textureCache.set(`${key}-bump`, bumpMap);
  return { map, bumpMap };
}

export function getWalnutWoodTextures(): {
  map: THREE.Texture;
  bumpMap: THREE.Texture;
} {
  const key = "walnut-v1";
  const cachedMap = textureCache.get(`${key}-map`);
  const cachedBump = textureCache.get(`${key}-bump`);
  if (cachedMap && cachedBump) {
    return { map: cachedMap, bumpMap: cachedBump };
  }

  const [canvas, ctx] = createCanvas(256, 256);
  const [bCanvas, bCtx] = createCanvas(256, 256);
  const rand = seededRand(7722);

  ctx.fillStyle = "#56321e";
  ctx.fillRect(0, 0, 256, 256);
  bCtx.fillStyle = "#808080";
  bCtx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y += 2) {
    const delta = Math.sin(y * 0.14) * 10 + (rand() - 0.5) * 12;
    const r = Math.max(45, Math.min(115, Math.floor(86 + delta)));
    const g = Math.max(25, Math.min(72, Math.floor(50 + delta * 0.6)));
    const b = Math.max(15, Math.min(48, Math.floor(30 + delta * 0.4)));
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.fillRect(0, y, 256, 2);

    const bv = Math.floor(128 + delta * 2);
    bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bCtx.fillRect(0, y, 256, 2);
  }

  // Plank seams
  ctx.strokeStyle = "rgba(28, 15, 8, 0.55)";
  ctx.lineWidth = 2;
  for (let x = 64; x < 256; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 256);
    ctx.stroke();
  }

  const map = finalizeTexture(canvas, { srgb: true, repeatX: 3, repeatY: 2 });
  const bumpMap = finalizeTexture(bCanvas, {
    srgb: false,
    repeatX: 3,
    repeatY: 2,
  });

  textureCache.set(`${key}-map`, map);
  textureCache.set(`${key}-bump`, bumpMap);
  return { map, bumpMap };
}

export function getCeilingTileTexture(): THREE.Texture {
  const key = "ceiling-v1";
  const cached = textureCache.get(key);
  if (cached) return cached;

  const [canvas, ctx] = createCanvas(256, 256);
  const rand = seededRand(5150);
  ctx.fillStyle = "#d9d4ca";
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 2400; i++) {
    const x = Math.floor(rand() * 256);
    const y = Math.floor(rand() * 256);
    const v = Math.floor(185 + rand() * 35);
    ctx.fillStyle = `rgb(${v},${v - 3},${v - 8})`;
    ctx.fillRect(x, y, 1, 1);
  }

  ctx.strokeStyle = "#a39e93";
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 252, 252);
  ctx.beginPath();
  ctx.moveTo(128, 0);
  ctx.lineTo(128, 256);
  ctx.moveTo(0, 128);
  ctx.lineTo(256, 128);
  ctx.stroke();

  const tex = finalizeTexture(canvas, { srgb: true, repeatX: 6, repeatY: 7 });
  textureCache.set(key, tex);
  return tex;
}

export function getRetroPosterTexture(index: number): THREE.Texture {
  const key = `retro-poster-${index}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const themes = [
    { bg1: "#1e1b4b", bg2: "#701a75", accent: "#f59e0b", title: "MIDNIGHT REEL", sub: "35MM EDITION" },
    { bg1: "#0f172a", bg2: "#155e75", accent: "#38bdf8", title: "NEON TAXI", sub: "LATE NIGHT VHS" },
    { bg1: "#3b0764", bg2: "#881337", accent: "#fb7185", title: "ANALOG DREAMS", sub: "DIRECTOR'S CUT" },
    { bg1: "#14532d", bg2: "#1e293b", accent: "#facc15", title: "BE KIND REWIND", sub: "90S VIDEO CLUB" },
  ];
  const t = themes[Math.abs(index) % themes.length];
  const [canvas, ctx] = createCanvas(256, 384);

  const grad = ctx.createLinearGradient(0, 0, 0, 384);
  grad.addColorStop(0, t.bg1);
  grad.addColorStop(1, t.bg2);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 384);

  ctx.strokeStyle = t.accent;
  ctx.lineWidth = 6;
  ctx.strokeRect(14, 14, 228, 356);

  // Abstract sun / film reel motif
  ctx.fillStyle = t.accent;
  ctx.beginPath();
  ctx.arc(128, 160, 56, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = t.bg1;
  for (let y = 128; y <= 204; y += 14) {
    ctx.fillRect(65, y, 126, 5);
  }

  ctx.fillStyle = "#fff7ed";
  ctx.font = "bold 22px monospace";
  ctx.textAlign = "center";
  ctx.fillText(t.title, 128, 285);

  ctx.fillStyle = t.accent;
  ctx.font = "bold 13px monospace";
  ctx.fillText(t.sub, 128, 315);

  const tex = finalizeTexture(canvas, { srgb: true });
  textureCache.set(key, tex);
  return tex;
}

const GENRE_PALETTES: Record<string, [string, string, string]> = {
  Horror: ["#2b0b12", "#7f1d1d", "#f87171"],
  "Sci-Fi": ["#0b132b", "#1d3557", "#38bdf8"],
  Drama: ["#1f1633", "#4c1d95", "#f59e0b"],
  Comedy: ["#3f2209", "#b45309", "#fde047"],
  Crime: ["#18181b", "#3f3f46", "#fb7185"],
  Thriller: ["#091f24", "#155e75", "#f97316"],
  Romance: ["#3b0a28", "#9d174d", "#fbcfe8"],
  Animation: ["#132a13", "#2563eb", "#facc15"],
};

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, 4);
}

export function getFallbackCoverTexture(movie: MovieItem): THREE.Texture {
  const cacheKey = `fallback:${movie.id}`;
  const existing = coverCache.get(cacheKey);
  if (existing) return existing;

  const firstGenre = movie.genres?.[0] ?? "";
  const fallbackPalettes: [string, string, string][] = [
    ["#181830", "#4338ca", "#fbbf24"],
    ["#2a1126", "#9f1239", "#fb923c"],
    ["#0c2330", "#0f766e", "#fde047"],
    ["#24162b", "#6d28d9", "#38bdf8"],
  ];
  const palette =
    GENRE_PALETTES[firstGenre] ??
    fallbackPalettes[hashString(movie.title) % fallbackPalettes.length];

  const [canvas, ctx] = createCanvas(256, 384);
  const grad = ctx.createLinearGradient(0, 0, 256, 384);
  grad.addColorStop(0, palette[0]);
  grad.addColorStop(1, palette[1]);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 384);

  // Retro VHS horizontal stripe bands
  ctx.fillStyle = palette[2];
  ctx.fillRect(0, 258, 256, 10);
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  ctx.fillRect(0, 272, 256, 5);
  ctx.fillStyle = "rgba(255,255,255,0.35)";
  ctx.fillRect(0, 281, 256, 3);

  // Outer frame
  ctx.strokeStyle = "rgba(255,255,255,0.28)";
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 10, 236, 364);

  // Top rental badge
  ctx.fillStyle = "rgba(0,0,0,0.45)";
  ctx.fillRect(20, 22, 118, 24);
  ctx.fillStyle = palette[2];
  ctx.font = "bold 11px monospace";
  ctx.textAlign = "left";
  ctx.fillText("HI-FI STEREO", 28, 38);

  if (movie.year) {
    ctx.fillStyle = "#e2e8f0";
    ctx.textAlign = "right";
    ctx.fillText(String(movie.year), 234, 38);
  }

  // Title
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  ctx.font = "bold 24px Georgia, serif";
  const lines = wrapLines(ctx, movie.title.toUpperCase(), 212);
  const startY = 128 - (lines.length - 1) * 14;
  lines.forEach((line, idx) => {
    ctx.fillText(line, 128, startY + idx * 30);
  });

  // Director or genre subtitle
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  ctx.font = "13px monospace";
  const meta =
    movie.director ?? movie.genres?.slice(0, 2).join(" • ") ?? "FEATURE PRESENTATION";
  ctx.fillText(meta.slice(0, 26), 128, 235);

  // Rating stars at bottom
  if (movie.memberRating !== null && movie.memberRating > 0) {
    const full = Math.floor(movie.memberRating);
    const half = movie.memberRating - full >= 0.5 ? "½" : "";
    const stars = "★".repeat(full) + half;
    ctx.fillStyle = "#fbbf24";
    ctx.font = "bold 20px sans-serif";
    ctx.fillText(stars, 128, 326);
  } else {
    ctx.fillStyle = "rgba(226,232,240,0.78)";
    ctx.font = "bold 14px monospace";
    ctx.fillText("Not rated", 128, 324);
  }

  ctx.fillStyle = "rgba(255,255,255,0.45)";
  ctx.font = "10px monospace";
  ctx.fillText("BE KIND • REWIND", 128, 356);

  const tex = finalizeTexture(canvas, { srgb: true });
  coverCache.set(cacheKey, tex);
  return tex;
}

export function getListBinderTexture(list: LetterboxdList): THREE.Texture {
  const key = `list-binder:${list.id}:${list.title}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const [canvas, ctx] = createCanvas(256, 384);
  const grad = ctx.createLinearGradient(0, 0, 256, 384);
  grad.addColorStop(0, "#1e1b4b");
  grad.addColorStop(1, "#4c1d95");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 384);

  ctx.strokeStyle = "#a78bfa";
  ctx.lineWidth = 5;
  ctx.strokeRect(12, 12, 232, 360);

  ctx.fillStyle = "#c4b5fd";
  ctx.font = "bold 12px monospace";
  ctx.textAlign = "center";
  ctx.fillText("CURATED LIST BINDER", 128, 46);

  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 21px Georgia, serif";
  const lines = wrapLines(ctx, list.title.toUpperCase(), 204);
  lines.forEach((line, i) => {
    ctx.fillText(line, 128, 150 + i * 28);
  });

  const count = list.films.length || list.filmCount || 0;
  ctx.fillStyle = "#fde68a";
  ctx.font = "bold 14px monospace";
  ctx.fillText(count > 0 ? `${count} FILMS` : "OPEN LIST", 128, 326);

  const tex = finalizeTexture(canvas, { srgb: true });
  textureCache.set(key, tex);
  return tex;
}

export function getMovieCaseTexture(
  movie: MovieItem,
  onUpgrade?: (tex: THREE.Texture) => void
): THREE.Texture {
  const realKey = `real:${movie.id}:${movie.posterUrl ?? "none"}`;
  const cachedReal = coverCache.get(realKey);
  if (cachedReal) {
    return cachedReal;
  }

  const fallback = getFallbackCoverTexture(movie);

  if (!movie.posterUrl) {
    return fallback;
  }

  if (!posterLoadingSet.has(realKey)) {
    posterLoadingSet.add(realKey);
    const proxyUrl = `/api/image-proxy?url=${encodeURIComponent(
      movie.posterUrl
    )}&title=${encodeURIComponent(movie.title)}`;

    fetch(proxyUrl)
      .then(async (res) => {
        if (!res.ok || res.headers.get("X-Poster-Fallback") === "1") {
          return;
        }
        const blob = await res.blob();
        const objectUrl = URL.createObjectURL(blob);
        const img = new Image();
        img.onload = () => {
          const [canvas, ctx] = createCanvas(256, 384);
          ctx.drawImage(img, 0, 0, 256, 384);
          URL.revokeObjectURL(objectUrl);
          const tex = finalizeTexture(canvas, { srgb: true });
          coverCache.set(realKey, tex);
          onUpgrade?.(tex);
        };
        img.onerror = () => {
          URL.revokeObjectURL(objectUrl);
        };
        img.src = objectUrl;
      })
      .catch(() => {
        // Keep crisp procedural VHS fallback silently
      });
  }

  return fallback;
}
