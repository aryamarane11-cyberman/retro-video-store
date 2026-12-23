import { FLOOR_Y } from "@/lib/siteLayout";
import type {
  LetterboxdList,
  MovieItem,
  ShelfSection,
  ShelfTab,
} from "@/types/movie";

export const SECTION_META: Record<
  ShelfSection,
  { shortTitle: string; accent: string }
> = {
  "Diary / Recently Logged": { shortTitle: "RECENT", accent: "#fb7185" },
  "Watched — All Films": { shortTitle: "WATCHED", accent: "#38bdf8" },
  Watchlist: { shortTitle: "WATCHLIST", accent: "#34d399" },
  "Top Rated & Likes": { shortTitle: "RATED", accent: "#fbbf24" },
  Lists: { shortTitle: "UNRATED / LISTS", accent: "#a78bfa" },
};

export interface ShelfEntry {
  section: ShelfSection;
  kind: "movie" | "list";
  movie?: MovieItem;
  list?: LetterboxdList;
}

export interface SlotItem {
  id: string;
  kind: "movie" | "list";
  orientation: "front" | "spine";
  locationLabel: string;
  movie?: MovieItem;
  list?: LetterboxdList;
  position: [number, number, number];
  rotationY: number;
  outwardX: number;
  outwardZ: number;
  tiltX: number;
}

export interface BookendProp {
  id: string;
  position: [number, number, number];
  rotationY: number;
}

export interface GondolaPlan {
  id: string;
  x: number;
  z: number;
  axis: "x" | "z";
  length: number;
  width: number;
  height: number;
  frontTiers: number[];
  spineTiers: number[];
  section: ShelfSection;
  accent: string;
  label: string;
}

export interface CubbyUnitPlan {
  id: string;
  position: [number, number, number];
  rotationY: number;
  length: number;
  height: number;
  frontRows: number[];
  spineRows: number[];
  section: ShelfSection;
  accent: string;
  label: string;
}

export function buildBaseRackPlans(
  backOfHouseZ: number,
  activeSections: ShelfSection[]
): { gondolas: GondolaPlan[]; cubbyUnits: CubbyUnitPlan[] } {
  const secAt = (idx: number): ShelfSection =>
    activeSections.length > 0
      ? activeSections[idx % activeSections.length]
      : "Watched — All Films";

  const makeGondola = (
    id: string,
    x: number,
    z: number,
    section: ShelfSection
  ): GondolaPlan => ({
    id,
    x,
    z,
    axis: "z",
    length: 7.4,
    width: 0.56,
    height: 1.52,
    // Upper 2 prime tiers = full front-facing covers; bottom tier = dense readable spine-out cases
    frontTiers: [1.24, 0.8],
    spineTiers: [0.36],
    section,
    accent: SECTION_META[section].accent,
    label: SECTION_META[section].shortTitle,
  });

  const gondolas: GondolaPlan[] = [
    makeGondola("rack-1", -3.5, -14.1, secAt(0)),
    makeGondola("rack-2", -1.25, -14.1, secAt(1)),
    makeGondola("rack-3", 1.0, -14.1, secAt(2)),
    makeGondola("rack-4", 3.25, -14.1, secAt(3)),
    makeGondola("rack-5", 5.5, -14.1, secAt(4)),
  ];

  const cubbyUnits: CubbyUnitPlan[] = [
    {
      id: "wall-north-west",
      position: [-1.4, FLOOR_Y, backOfHouseZ + 0.24],
      rotationY: 0,
      length: 5.8,
      height: 2.25,
      frontRows: [1.82],
      spineRows: [0.42, 0.88, 1.34],
      section: secAt(1),
      accent: SECTION_META[secAt(1)].accent,
      label: SECTION_META[secAt(1)].shortTitle,
    },
    {
      id: "wall-north-east",
      position: [5.4, FLOOR_Y, backOfHouseZ + 0.24],
      rotationY: 0,
      length: 4.8,
      height: 2.25,
      frontRows: [1.82],
      spineRows: [0.42, 0.88, 1.34],
      section: secAt(3),
      accent: SECTION_META[secAt(3)].accent,
      label: SECTION_META[secAt(3)].shortTitle,
    },
  ];

  return { gondolas, cubbyUnits };
}

export function buildOrderedShelfEntries(
  films: MovieItem[],
  lists: LetterboxdList[],
  shelfTab: ShelfTab
): ShelfEntry[] {
  const watched = films.filter((f) => f.isWatched !== false || !f.inWatchlist);

  if (shelfTab === "RECENT") {
    return watched
      .filter((f) => Boolean(f.watchedDate))
      .sort((a, b) => (b.watchedDate ?? "").localeCompare(a.watchedDate ?? ""))
      .map((movie) => ({
        section: "Diary / Recently Logged",
        kind: "movie",
        movie,
      }));
  }

  if (shelfTab === "HIGHEST RATED") {
    return watched
      .filter((f) => f.memberRating !== null && f.memberRating > 0)
      .sort((a, b) => {
        const diff = (b.memberRating ?? 0) - (a.memberRating ?? 0);
        return diff !== 0 ? diff : a.title.localeCompare(b.title);
      })
      .map((movie) => ({
        section: "Top Rated & Likes",
        kind: "movie",
        movie,
      }));
  }

  if (shelfTab === "LIKED") {
    return watched
      .filter((f) => Boolean(f.isLiked))
      .sort((a, b) => a.title.localeCompare(b.title))
      .map((movie) => ({
        section: "Top Rated & Likes",
        kind: "movie",
        movie,
      }));
  }

  if (shelfTab === "UNRATED") {
    return watched
      .filter((f) => f.memberRating === null || f.memberRating <= 0)
      .sort((a, b) => a.title.localeCompare(b.title))
      .map((movie) => ({
        section: "Watched — All Films",
        kind: "movie",
        movie,
      }));
  }

  if (shelfTab === "A-Z") {
    return [...watched]
      .sort((a, b) => a.title.localeCompare(b.title))
      .map((movie) => ({
        section: "Watched — All Films",
        kind: "movie",
        movie,
      }));
  }

  // "ALL": every single watched film (diary recent first, then rated/likes, then ALL remaining watched rated+unrated A-Z), plus watchlist & lists
  const diary = watched
    .filter((f) => Boolean(f.watchedDate))
    .sort((a, b) => (b.watchedDate ?? "").localeCompare(a.watchedDate ?? ""));
  const topRatedLikes = watched
    .filter((f) => (f.memberRating ?? 0) >= 4 || Boolean(f.isLiked))
    .sort((a, b) => {
      const rDiff = (b.memberRating ?? 0) - (a.memberRating ?? 0);
      return rDiff !== 0 ? rDiff : a.title.localeCompare(b.title);
    });
  const watchedAll = [...watched].sort((a, b) => a.title.localeCompare(b.title));
  const watchlist = films
    .filter((f) => Boolean(f.inWatchlist) && f.isWatched === false)
    .sort((a, b) => a.title.localeCompare(b.title));

  const out: ShelfEntry[] = [];
  const seen = new Set<string>();
  const pushUnique = (sec: ShelfSection, entry: Omit<ShelfEntry, "section">) => {
    const k = entry.movie ? `m:${entry.movie.id}` : `l:${entry.list?.id}`;
    if (seen.has(k)) return;
    seen.add(k);
    out.push({ section: sec, ...entry });
  };

  for (const m of diary) pushUnique("Diary / Recently Logged", { kind: "movie", movie: m });
  for (const m of topRatedLikes) pushUnique("Top Rated & Likes", { kind: "movie", movie: m });
  for (const m of watchedAll) pushUnique("Watched — All Films", { kind: "movie", movie: m });
  for (const m of watchlist) pushUnique("Watchlist", { kind: "movie", movie: m });
  for (const l of lists) pushUnique("Lists", { kind: "list", list: l });

  return out;
}

interface RawSlotCoord {
  orientation: "front" | "spine";
  idPrefix: string;
  locationLabel: string;
  position: [number, number, number];
  rotationY: number;
  outwardX: number;
  outwardZ: number;
  tiltX: number;
  isRowEnd?: boolean;
  bookendPos?: [number, number, number];
}

function buildSlotCoordinates(
  gondolas: GondolaPlan[],
  cubbyUnits: CubbyUnitPlan[]
): { frontSlots: RawSlotCoord[]; spineSlots: RawSlotCoord[] } {
  const frontSpacing = 0.44;
  const spineSpacing = 0.068;

  const frontSlots: RawSlotCoord[] = [];
  const spineSlots: RawSlotCoord[] = [];

  for (let gIdx = 0; gIdx < gondolas.length; gIdx++) {
    const g = gondolas[gIdx];
    const rackLabel = `Rack ${gIdx + 1}`;
    const outDist = g.width / 2 - 0.03;

    // 1. Prime front-facing tiers (both sides)
    const frontCols = Math.max(2, Math.floor((g.length - 0.36) / frontSpacing));
    const frontStartAlong = -((frontCols - 1) * frontSpacing) / 2;

    for (const side of [-1, 1] as const) {
      const sideLabel = side === 1 ? "East" : "West";
      const rotY = side === 1 ? Math.PI / 2 : -Math.PI / 2;

      for (const yRel of g.frontTiers) {
        const y = FLOOR_Y + yRel;
        for (let c = 0; c < frontCols; c++) {
          const along = frontStartAlong + c * frontSpacing;
          const worldX = g.x + side * outDist;
          const worldZ = g.z + along;
          frontSlots.push({
            orientation: "front",
            idPrefix: `${g.id}-f-${side}-${yRel}-${c}`,
            locationLabel: `${rackLabel} (${sideLabel}) · Front`,
            position: [worldX, y, worldZ],
            rotationY: rotY,
            outwardX: side,
            outwardZ: 0,
            tiltX: -0.11,
            isRowEnd: c < frontCols - 1,
            bookendPos: [
              g.x + side * outDist,
              y - 0.02,
              g.z + along + frontSpacing * 0.54,
            ],
          });
        }
      }

      // 2. Dense bottom spine-out tier
      const spineCols = Math.max(12, Math.floor((g.length - 0.36) / spineSpacing));
      const spineStartAlong = -((spineCols - 1) * spineSpacing) / 2;
      for (const yRel of g.spineTiers) {
        const y = FLOOR_Y + yRel;
        for (let c = 0; c < spineCols; c++) {
          const along = spineStartAlong + c * spineSpacing;
          spineSlots.push({
            orientation: "spine",
            idPrefix: `${g.id}-s-${side}-${yRel}-${c}`,
            locationLabel: `${rackLabel} (${sideLabel}) · Spine Row`,
            position: [g.x + side * (outDist - 0.05), y, g.z + along],
            rotationY: rotY,
            outwardX: side,
            outwardZ: 0,
            tiltX: 0,
          });
        }
      }
    }
  }

  // 3. North Back-of-House Partition Wall Shelving
  for (let cIdx = 0; cIdx < cubbyUnits.length; cIdx++) {
    const cu = cubbyUnits[cIdx];
    const wallLabel = cIdx === 0 ? "North Wall Left" : "North Wall Right";
    const normalX = Math.sin(cu.rotationY);
    const normalZ = Math.cos(cu.rotationY);

    // Front-facing top display row
    const frontCols = Math.max(6, Math.floor((cu.length - 0.4) / frontSpacing));
    for (const yRel of cu.frontRows) {
      const y = FLOOR_Y + yRel;
      for (let c = 0; c < frontCols; c++) {
        const along = -((frontCols - 1) * frontSpacing) / 2 + c * frontSpacing;
        frontSlots.push({
          orientation: "front",
          idPrefix: `${cu.id}-f-${yRel}-${c}`,
          locationLabel: `${wallLabel} · Top Row`,
          position: [
            cu.position[0] + Math.cos(cu.rotationY) * along + normalX * 0.14,
            y,
            cu.position[2] - Math.sin(cu.rotationY) * along + normalZ * 0.14,
          ],
          rotationY: cu.rotationY,
          outwardX: normalX,
          outwardZ: normalZ,
          tiltX: -0.07,
        });
      }
    }

    // 3 Spine-out dense wall rows
    const spineCols = Math.max(20, Math.floor((cu.length - 0.36) / spineSpacing));
    for (const yRel of cu.spineRows) {
      const y = FLOOR_Y + yRel;
      for (let c = 0; c < spineCols; c++) {
        const along = -((spineCols - 1) * spineSpacing) / 2 + c * spineSpacing;
        spineSlots.push({
          orientation: "spine",
          idPrefix: `${cu.id}-s-${yRel}-${c}`,
          locationLabel: `${wallLabel} · Spine Bay`,
          position: [
            cu.position[0] + Math.cos(cu.rotationY) * along + normalX * 0.11,
            y,
            cu.position[2] - Math.sin(cu.rotationY) * along + normalZ * 0.11,
          ],
          rotationY: cu.rotationY,
          outwardX: normalX,
          outwardZ: normalZ,
          tiltX: 0,
        });
      }
    }
  }

  return { frontSlots, spineSlots };
}

export function buildShelfPageLayout(
  films: MovieItem[],
  lists: LetterboxdList[],
  shelfTab: ShelfTab,
  shelfPage: number,
  gondolas: GondolaPlan[],
  cubbyUnits: CubbyUnitPlan[]
): {
  placedItems: SlotItem[];
  bookends: BookendProp[];
  pinboardFilms: MovieItem[];
  totalEntries: number;
  totalPages: number;
  pageCapacity: number;
  safePage: number;
  locationByMovieId: Map<string, { page: number; locationLabel: string; orientation: "front" | "spine" }>;
} {
  const entries = buildOrderedShelfEntries(films, lists, shelfTab);
  const { frontSlots, spineSlots } = buildSlotCoordinates(gondolas, cubbyUnits);
  const orderedSlots = [...frontSlots, ...spineSlots];
  const pageCapacity = orderedSlots.length;
  const totalEntries = entries.length;
  const totalPages = Math.max(1, Math.ceil(totalEntries / pageCapacity));
  const safePage = Math.max(1, Math.min(shelfPage, totalPages));

  const locationByMovieId = new Map<
    string,
    { page: number; locationLabel: string; orientation: "front" | "spine" }
  >();
  entries.forEach((entry, idx) => {
    if (entry.movie) {
      const page = Math.floor(idx / pageCapacity) + 1;
      const slotCoord = orderedSlots[idx % pageCapacity];
      locationByMovieId.set(entry.movie.id, {
        page,
        locationLabel: slotCoord.locationLabel,
        orientation: slotCoord.orientation,
      });
    }
  });

  const startIdx = (safePage - 1) * pageCapacity;
  const pageEntries = entries.slice(startIdx, startIdx + pageCapacity);

  const placedItems: SlotItem[] = [];
  const bookends: BookendProp[] = [];
  let lastFrontSlot: RawSlotCoord | null = null;

  for (let i = 0; i < pageEntries.length; i++) {
    const entry = pageEntries[i];
    const slotCoord = orderedSlots[i];
    placedItems.push({
      id: `${slotCoord.idPrefix}-p${safePage}-${entry.movie?.id ?? entry.list?.id}`,
      kind: entry.kind,
      orientation: slotCoord.orientation,
      locationLabel: slotCoord.locationLabel,
      movie: entry.movie,
      list: entry.list,
      position: slotCoord.position,
      rotationY: slotCoord.rotationY,
      outwardX: slotCoord.outwardX,
      outwardZ: slotCoord.outwardZ,
      tiltX: slotCoord.tiltX,
    });
    if (slotCoord.orientation === "front") {
      lastFrontSlot = slotCoord;
    }
  }

  if (
    lastFrontSlot &&
    lastFrontSlot.isRowEnd &&
    lastFrontSlot.bookendPos &&
    pageEntries.length < frontSlots.length
  ) {
    bookends.push({
      id: `be-${lastFrontSlot.idPrefix}`,
      position: lastFrontSlot.bookendPos,
      rotationY: lastFrontSlot.rotationY,
    });
  }

  const allEntriesForPinboard =
    shelfTab === "ALL" ? entries : buildOrderedShelfEntries(films, lists, "ALL");
  const pinboardFilms = allEntriesForPinboard
    .filter((e): e is ShelfEntry & { kind: "movie"; movie: MovieItem } =>
      Boolean(e.kind === "movie" && e.movie)
    )
    .slice(0, 8)
    .map((e) => e.movie);

  return {
    placedItems,
    bookends,
    pinboardFilms,
    totalEntries,
    totalPages,
    pageCapacity,
    safePage,
    locationByMovieId,
  };
}
