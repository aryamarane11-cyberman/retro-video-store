import type { AABB } from "@/lib/collision";

// ==================== 1. MODERN STORE SHELL DIMENSIONS ====================
export const STORE_FRONT_Z = -6.8;
export const FLOOR_Y = 0.08;
export const CEILING_Y = 4.4; // Exact ONE interior ceiling underside plane at y = 4.40m
export const INTERIOR_CEILING_HEIGHT = CEILING_Y - FLOOR_Y; // 4.32m
export const ROOF_BOTTOM_Y = 4.46; // Strict 6cm gap above CEILING_Y prevents Z-fighting
export const ROOF_TOP_Y = 4.85;
export const FASCIA_BOTTOM_Y = 4.45; // Dark charcoal composite fascia band
export const FACADE_TOP_Y = 5.95;
export const GLASS_TOP_Y = 3.25;
export const DOOR_CENTER_X = 0;
export const DOOR_HALF_W = 1.3; // 2.6m unobstructed matte-black aluminum double doors
export const DOOR_HEIGHT = 2.75;
export const PLAYER_EYE_HEIGHT = 1.64;

export const STORE_BASE_WIDTH = 18.5; // x = -9.25 .. +9.25
export const STORE_BASE_DEPTH = 17.5; // z = -24.3 .. -6.8

// ==================== 2. L-SHAPED CORNER-LOT SITE BOUNDS ====================
export const LOT_MIN_X = -23.5; // North & West mowed turf lawns extend cleanly to -23.5m
export const LOT_MAX_X = 33.0; // East avenue curb line
export const LOT_MIN_Z = -31.0; // North mowed turf edge
export const LOT_MAX_Z = 17.6; // South avenue curb line

// Storefront concrete apron + East window concrete apron
export const APRON_FRONT_Z = -2.5;
export const EAST_APRON_MAX_X = 12.2;

// Central front pedestrian walkway / apron spine
export const FRONT_WALK_HALF_W = 2.2; // x = -2.2 .. +2.2

// Front Stall Row (z = -2.5 .. +2.7, 5.2m deep facing South)
export const FRONT_STD_STALL_XS = [-11.7, -9.0, -6.3, -3.6] as const;
export const FRONT_STD_LINE_XS = [-13.05, -10.35, -7.65, -4.95, -2.25] as const;

export const FRONT_ADA_STALL_XS = [3.75, 8.15] as const;
export const FRONT_ADA_AISLE_X = 5.95;
export const FRONT_ADA_LINE_XS = [2.35, 5.15, 6.75, 9.55] as const;

// Horizontal South Drive Lane (z = +2.7 .. +8.7, 6.0m wide)
export const HORIZ_LANE_MIN_Z = 2.7;
export const HORIZ_LANE_MAX_Z = 8.7;

// South-West Two-Way Driveway Entrance (x = -16.8 .. -10.8, z = +8.7 .. +17.6)
export const SW_DRIVEWAY_MIN_X = -16.8;
export const SW_DRIVEWAY_MAX_X = -10.8;
export const SW_DRIVEWAY_CENTER_X = (SW_DRIVEWAY_MIN_X + SW_DRIVEWAY_MAX_X) / 2; // -13.8

// Bottom Perimeter Stall Row (z = +8.7 .. +13.9, 5.2m deep facing North toward horizontal lane)
export const SOUTH_STALL_XS = [-8.85, -6.15, -3.45, -0.75, 1.95, 4.65, 7.35] as const;
export const SOUTH_LINE_XS = [-10.2, -7.5, -4.8, -2.1, 0.6, 3.3, 6.0, 8.7] as const;

// South Grass Parkway & Concrete Sidewalk bordering South Avenue
export const SOUTH_VERGE_MIN_Z = 14.0;
export const SOUTH_VERGE_MAX_Z = 16.2;
export const SOUTH_SIDEWALK_MIN_Z = 16.2;
export const SOUTH_SIDEWALK_MAX_Z = 17.6;
export const SOUTH_BARRIER_Z = 17.65;

// Rounded Center-South-East Landscaped Island
export const SE_ISLAND_BOUNDS = {
  minX: 9.6,
  maxX: 16.6,
  minZ: 9.0,
  maxZ: 13.8,
  centerX: 13.1,
  centerZ: 11.4,
} as const;

// Inner East Bay (x = +12.2 .. +17.5, 5.3m deep facing East lane): 4 standard + 2 centered ADA
export const INNER_EAST_BAY_MIN_X = 12.2;
export const INNER_EAST_BAY_MAX_X = 17.5;
export const INNER_EAST_STD_TOP_ZS = [-19.2, -16.2] as const;
export const INNER_EAST_ADA_ZS = [-13.2, -8.8] as const;
export const INNER_EAST_ADA_AISLE_Z = -11.0;
export const INNER_EAST_STD_BOT_ZS = [-5.8, -2.8] as const;
export const INNER_EAST_LINE_ZS = [-20.7, -17.7, -14.7, -11.8, -10.2, -7.3, -4.3, -1.3] as const;

// East Vertical Drive Lane (x = +17.5 .. +23.5, 6.0m wide)
export const EAST_LANE_MIN_X = 17.5;
export const EAST_LANE_MAX_X = 23.5;

// Outer East Bay (x = +23.5 .. +28.8, 5.3m deep facing West into East lane): 6 perpendicular stalls
export const OUTER_EAST_BAY_MIN_X = 23.5;
export const OUTER_EAST_BAY_MAX_X = 28.8;
export const OUTER_EAST_STALL_ZS = [-13.0, -10.0, -7.0, -4.0, -1.0, 2.0] as const;
export const OUTER_EAST_LINE_ZS = [-14.5, -11.5, -8.5, -5.5, -2.5, 0.5, 3.5] as const;

// Single parked yellow taxi cleanly inside Outer East Bay Stall #5 (mid-to-lower East bay, out of front sightline)
// Nose (-Z local) points West (+90° yaw -> -X) outward into East drive lane with >= 0.45m rear curb clearance
export const EAST_TAXI_STALL_POSITION: [number, number, number] = [26.35, 0, -1.0];
export const EAST_TAXI_STALL_YAW = Math.PI / 2;
export const DEFAULT_EAST_TAXI_COLLIDER: AABB = {
  label: "yellow-taxi",
  minX: 23.9,
  maxX: 28.7,
  minZ: -2.15,
  maxZ: 0.15,
};

// East Grass Verge & Sidewalk bordering East Avenue
export const EAST_VERGE_MIN_X = 28.8;
export const EAST_VERGE_MAX_X = 31.4;
export const EAST_SIDEWALK_MIN_X = 31.4;
export const EAST_SIDEWALK_MAX_X = 33.0;
export const EAST_BARRIER_X = 33.05;

// 2-Sided Infinite Horizon Corner Roads (South + East meeting at SE 90° intersection)
export const SOUTH_ROAD_MIN_Z = 17.8;
export const SOUTH_ROAD_MAX_Z = 30.4;
export const SOUTH_ROAD_CENTER_Z = (SOUTH_ROAD_MIN_Z + SOUTH_ROAD_MAX_Z) / 2; // 24.1

export const EAST_ROAD_MIN_X = 33.2;
export const EAST_ROAD_MAX_X = 45.8;
export const EAST_ROAD_CENTER_X = (EAST_ROAD_MIN_X + EAST_ROAD_MAX_X) / 2; // 39.5

// Hero Spawn on central front concrete apron facing straight North (-Z) toward entrance canopy & doors
export const INITIAL_PLAYER_SPAWN: [number, number, number] = [0, PLAYER_EYE_HEIGHT, 0.2];

// Symmetrical minimalist dark-steel streetlamps
export const LOT_STREETLAMP_SPECS: {
  id: string;
  position: [number, number, number];
  rotationY: number;
  hasFlag?: boolean;
  flagSide?: -1 | 1;
}[] = [
  { id: "lamp-apron-w", position: [-10.4, FLOOR_Y, -3.2], rotationY: 0, hasFlag: true, flagSide: -1 },
  { id: "lamp-apron-e", position: [10.4, FLOOR_Y, -3.2], rotationY: Math.PI, hasFlag: true, flagSide: -1 },
  { id: "lamp-se-island", position: [13.1, 0.14, 10.1], rotationY: Math.PI / 2, hasFlag: true, flagSide: -1 },
  { id: "lamp-south-w", position: [-8.5, 0.1, 15.1], rotationY: -Math.PI / 2, hasFlag: true, flagSide: 1 },
  { id: "lamp-south-e", position: [5.2, 0.1, 15.1], rotationY: -Math.PI / 2, hasFlag: true, flagSide: -1 },
  { id: "lamp-east-n", position: [30.1, 0.1, -13.5], rotationY: Math.PI, hasFlag: true, flagSide: -1 },
  { id: "lamp-east-s", position: [30.1, 0.1, 5.5], rotationY: Math.PI },
];

// Zone C Dedicated Movie Collage Monolith on open West/SW lawn edge left of front building corner
export const ZONE_C_MONOLITH_POS: [number, number, number] = [-14.8, FLOOR_Y, -4.8];
export const ZONE_C_MONOLITH_ROT_Y = 0.42;

// Zone A Road-Edge Mini-Billboards (South & East grass parkways, clear of SW driveway & SE intersection)
export const ZONE_A_BOARDS = [
  {
    id: "zone-a-1",
    pos: [-20.2, 0.04, 15.1] as [number, number, number],
    rotY: Math.PI,
    w: 2.25,
    h: 1.32,
    poleH: 1.2,
    landscape: true,
    heroBacklit: false,
  },
  {
    id: "zone-a-2",
    pos: [-3.5, 0.04, 15.1] as [number, number, number],
    rotY: Math.PI,
    w: 2.95,
    h: 1.68,
    poleH: 1.4,
    landscape: true,
    heroBacklit: true,
  },
  {
    id: "zone-a-3",
    pos: [30.1, 0.04, -5.2] as [number, number, number],
    rotY: -Math.PI / 2,
    w: 2.85,
    h: 1.64,
    poleH: 1.38,
    landscape: true,
    heroBacklit: true,
  },
  {
    id: "zone-a-4",
    pos: [30.1, 0.04, 9.2] as [number, number, number],
    rotY: -Math.PI / 2 + 0.12,
    w: 2.25,
    h: 1.32,
    poleH: 1.22,
    landscape: true,
    heroBacklit: false,
  },
] as const;
