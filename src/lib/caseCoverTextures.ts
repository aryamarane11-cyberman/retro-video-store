"use client";

import * as THREE from "three";
import type { MovieItem } from "@/types/movie";

const spineCache = new Map<string, THREE.Texture>();
const backCoverCache = new Map<string, THREE.Texture>();

const PALETTES: [string, string, string][] = [
  ["#17142b", "#312e81", "#fbbf24"],
  ["#24111c", "#7f1d1d", "#fb923c"],
  ["#0e1f2a", "#155e75", "#38bdf8"],
  ["#1b1429", "#581c87", "#e879f9"],
  ["#12241d", "#115e59", "#fde047"],
];

const GENRE_PALETTE_MAP: Record<string, [string, string, string]> = {
  Horror: ["#240b12", "#6b1525", "#f87171"],
  "Sci-Fi": ["#0b132b", "#1e3a5f", "#38bdf8"],
  Drama: ["#1c1530", "#4c1d95", "#fbbf24"],
  Comedy: ["#2b1a0c", "#92400e", "#fde047"],
  Crime: ["#18181b", "#3f3f46", "#fb7185"],
  Thriller: ["#0b1f26", "#164e63", "#fb923c"],
  Romance: ["#2c0c20", "#831843", "#f9a8d4"],
  Animation: ["#132433", "#1d4ed8", "#facc15"],
};

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function pickPalette(movie: MovieItem): [string, string, string] {
  const firstGenre = movie.genres?.[0] ?? "";
  return (
    GENRE_PALETTE_MAP[firstGenre] ??
    PALETTES[hashString(movie.title) % PALETTES.length]
  );
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = word;
      if (lines.length >= maxLines) break;
    } else {
      current = test;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines;
}

/**
 * Generates a crisp left-spine canvas texture (128x768) with rotated title,
 * release year, and retro VHS / Letterboxd mark.
 */
export function getSpineCanvasTexture(movie: MovieItem): THREE.Texture {
  const key = `spine:${movie.id}`;
  const cached = spineCache.get(key);
  if (cached) return cached;

  const palette = pickPalette(movie);
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 768;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = palette[0];
  ctx.fillRect(0, 0, 128, 768);

  // Spine vertical accent band
  ctx.fillStyle = palette[1];
  ctx.fillRect(10, 0, 14, 768);
  ctx.fillStyle = palette[2];
  ctx.fillRect(26, 0, 4, 768);

  // Top Letterboxd 3-dot emblem + VHS tag
  const dots = ["#ff8000", "#00e054", "#40bcf4"];
  dots.forEach((col, i) => {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(46 + i * 20, 44, 7, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  ctx.font = "bold 16px monospace";
  ctx.textAlign = "center";
  ctx.fillText("VHS", 66, 78);

  // Rating pill below VHS mark
  if (movie.memberRating !== null && movie.memberRating > 0) {
    ctx.fillStyle = "#fbbf24";
    ctx.font = "bold 16px monospace";
    ctx.fillText(`★${movie.memberRating.toFixed(1)}`, 66, 102);
  } else {
    ctx.fillStyle = "rgba(203,213,225,0.75)";
    ctx.font = "bold 14px monospace";
    ctx.fillText("NR", 66, 102);
  }

  // Vertical rotated film title
  ctx.save();
  ctx.translate(72, 405);
  ctx.rotate(-Math.PI / 2);
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 32px Georgia, serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const clippedTitle =
    movie.title.length > 28 ? `${movie.title.slice(0, 26)}…` : movie.title;
  ctx.fillText(clippedTitle.toUpperCase(), 0, 0, 520);
  ctx.restore();

  // Bottom release year
  ctx.fillStyle = palette[2];
  ctx.font = "bold 24px monospace";
  ctx.textAlign = "center";
  ctx.fillText(movie.year ? String(movie.year) : "FILM", 66, 728);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  spineCache.set(key, tex);
  return tex;
}

/**
 * Generates a high-DPI (1024x1536) non-mirrored retro VHS/DVD back cover texture
 * showing title, year, Letterboxd rating, watched date, review/synopsis, tags,
 * barcode, and HI-FI STEREO archive footer.
 */
export function getBackCoverCanvasTexture(movie: MovieItem): THREE.Texture {
  const key = `back:${movie.id}:${movie.memberRating ?? "nr"}:${movie.watchedDate ?? "nd"}:${movie.reviewSnippet ? "r" : "n"}:${movie.director ?? ""}:${movie.synopsis ? "s" : ""}`;
  const cached = backCoverCache.get(key);
  if (cached) return cached;

  const palette = pickPalette(movie);
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 1536;
  const ctx = canvas.getContext("2d")!;

  // Matte retro base gradient
  const grad = ctx.createLinearGradient(0, 0, 0, 1536);
  grad.addColorStop(0, palette[0]);
  grad.addColorStop(0.55, "#11131f");
  grad.addColorStop(1, "#090a12");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 1536);

  // Outer retro sleeve border
  ctx.strokeStyle = "rgba(255,255,255,0.16)";
  ctx.lineWidth = 6;
  ctx.strokeRect(36, 36, 952, 1464);

  // Top accent header bar
  ctx.fillStyle = palette[1];
  ctx.fillRect(36, 36, 952, 22);
  ctx.fillStyle = palette[2];
  ctx.fillRect(36, 62, 952, 8);

  // Section badge
  const sectionLabel = movie.inWatchlist
    ? "WATCHLIST"
    : movie.isLiked
      ? "LIKED & WATCHED"
      : movie.watchedDate
        ? "DIARY LOG"
        : "WATCHED";

  ctx.fillStyle = palette[2];
  ctx.font = "bold 26px monospace";
  ctx.textAlign = "left";
  ctx.fillText(sectionLabel, 76, 130);

  if (movie.year) {
    ctx.fillStyle = "rgba(226,232,240,0.85)";
    ctx.textAlign = "right";
    ctx.fillText(String(movie.year), 948, 130);
  }

  // Title header
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "left";
  ctx.font = "bold 62px Georgia, serif";
  const titleLines = wrapText(ctx, movie.title.toUpperCase(), 872, 3);
  let cursorY = 212;
  for (const line of titleLines) {
    ctx.fillText(line, 76, cursorY);
    cursorY += 72;
  }

  // Director / Runtime line
  const metaParts: string[] = [];
  if (movie.director) metaParts.push(`DIR. ${movie.director.toUpperCase()}`);
  if (movie.runtime) metaParts.push(`${movie.runtime} MIN`);
  if (movie.genres && movie.genres.length > 0) {
    metaParts.push(movie.genres.slice(0, 3).join(" / ").toUpperCase());
  }
  if (metaParts.length > 0) {
    ctx.fillStyle = "rgba(203,213,225,0.85)";
    ctx.font = "24px monospace";
    ctx.fillText(metaParts.join("  •  "), 76, cursorY + 8, 872);
    cursorY += 48;
  } else {
    cursorY += 12;
  }

  // Rating & Watched Date card
  ctx.fillStyle = "rgba(255,255,255,0.06)";
  ctx.strokeStyle = "rgba(255,255,255,0.14)";
  ctx.lineWidth = 3;
  ctx.fillRect(76, cursorY + 12, 872, 136);
  ctx.strokeRect(76, cursorY + 12, 872, 136);

  ctx.fillStyle = "#94a3b8";
  ctx.font = "bold 22px monospace";
  ctx.fillText("LETTERBOXD RATING", 108, cursorY + 54);

  if (movie.memberRating !== null && movie.memberRating > 0) {
    const full = Math.floor(movie.memberRating);
    const half = movie.memberRating - full >= 0.5 ? "½" : "";
    const stars = "★".repeat(full) + half;
    ctx.fillStyle = "#fbbf24";
    ctx.font = "bold 46px sans-serif";
    ctx.fillText(`${stars}  ${movie.memberRating.toFixed(1)}/5`, 108, cursorY + 114);
  } else {
    ctx.fillStyle = "#cbd5e1";
    ctx.font = "bold 32px monospace";
    ctx.fillText("Not rated", 108, cursorY + 112);
  }

  ctx.textAlign = "right";
  ctx.fillStyle = "#94a3b8";
  ctx.font = "bold 22px monospace";
  ctx.fillText("LOGGED DATE", 916, cursorY + 54);
  ctx.fillStyle = "#e2e8f0";
  ctx.font = "bold 32px monospace";
  ctx.fillText(movie.watchedDate ?? (movie.inWatchlist ? "WATCHLIST" : "LIBRARY"), 916, cursorY + 112);
  ctx.textAlign = "left";

  cursorY += 196;

  // Review note / Synopsis section
  const bodyHeading = movie.reviewSnippet
    ? "MEMBER REVIEW / DIARY NOTE"
    : movie.synopsis
      ? "FEATURE SYNOPSIS"
      : "COLLECTION NOTES";
  const bodyText =
    movie.reviewSnippet ??
    movie.synopsis ??
    `Cataloged from your Letterboxd library (${sectionLabel.toLowerCase()}). Flip case or open Info for full Letterboxd details.`;

  ctx.fillStyle = palette[2];
  ctx.font = "bold 24px monospace";
  ctx.fillText(bodyHeading, 76, cursorY);
  cursorY += 46;

  ctx.fillStyle = "#e2e8f0";
  ctx.font = "34px Georgia, serif";
  const bodyLines = wrapText(ctx, bodyText, 872, 11);
  for (const line of bodyLines) {
    ctx.fillText(line, 76, cursorY);
    cursorY += 46;
  }

  // Tags if present
  if (movie.tags && movie.tags.length > 0) {
    ctx.fillStyle = "#94a3b8";
    ctx.font = "22px monospace";
    ctx.fillText(
      `TAGS: ${movie.tags.slice(0, 5).map((t) => `#${t}`).join("  ")}`,
      76,
      1235,
      872
    );
  }

  // Bottom VHS stripe + Barcode + HI-FI STEREO footer
  ctx.fillStyle = palette[1];
  ctx.fillRect(36, 1280, 952, 12);
  ctx.fillStyle = palette[2];
  ctx.fillRect(36, 1298, 952, 6);

  // Retro barcode block on bottom-left
  ctx.fillStyle = "#f8fafc";
  ctx.fillRect(76, 1336, 260, 120);
  const seed = hashString(movie.title);
  let bx = 92;
  for (let i = 0; i < 36; i++) {
    const bw = ((seed >> (i % 16)) & 3) + 2;
    ctx.fillStyle = "#090a12";
    ctx.fillRect(bx, 1348, bw, 82);
    bx += bw + (((seed >> ((i + 3) % 16)) & 2) + 2);
    if (bx > 320) break;
  }
  ctx.fillStyle = "#090a12";
  ctx.font = "bold 16px monospace";
  ctx.textAlign = "center";
  ctx.fillText(movie.tmdbId ? `TMDB-${movie.tmdbId}` : "LBXD-VHS", 206, 1448);

  // Bottom-right HI-FI STEREO + LETTERBOXD COLLECTION
  ctx.textAlign = "right";
  ctx.fillStyle = "#f8fafc";
  ctx.font = "bold 30px monospace";
  ctx.fillText("HI-FI STEREO", 948, 1378);
  ctx.fillStyle = palette[2];
  ctx.font = "bold 22px monospace";
  ctx.fillText("LETTERBOXD EDITION", 948, 1418);
  ctx.fillStyle = "rgba(148,163,184,0.85)";
  ctx.font = "18px monospace";
  ctx.fillText("BE KIND • PLEASE REWIND", 948, 1452);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  backCoverCache.set(key, tex);
  return tex;
}
