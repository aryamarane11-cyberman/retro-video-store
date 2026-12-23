"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import {
  createBotanicalTextureBundle,
  createTaperedBranchGeometry,
} from "@/lib/foliageBotanical";
import {
  EAST_VERGE_MAX_X,
  EAST_VERGE_MIN_X,
  FLOOR_Y,
  LOT_MIN_X,
  LOT_MIN_Z,
  SE_ISLAND_BOUNDS,
  SOUTH_VERGE_MAX_Z,
  SOUTH_VERGE_MIN_Z,
  SW_DRIVEWAY_MAX_X,
  SW_DRIVEWAY_MIN_X,
} from "@/lib/siteLayout";

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function makeRoundedRectShape(
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
  r: number
): THREE.Shape {
  const s = new THREE.Shape();
  const yTop = -minZ;
  const yBot = -maxZ;
  const radius = Math.min(r, (maxX - minX) / 2, (maxZ - minZ) / 2);

  s.moveTo(minX + radius, yBot);
  s.lineTo(maxX - radius, yBot);
  s.quadraticCurveTo(maxX, yBot, maxX, yBot + radius);
  s.lineTo(maxX, yTop - radius);
  s.quadraticCurveTo(maxX, yTop, maxX - radius, yTop);
  s.lineTo(minX + radius, yTop);
  s.quadraticCurveTo(minX, yTop, minX, yTop - radius);
  s.lineTo(minX, yBot + radius);
  s.quadraticCurveTo(minX, yBot, minX + radius, yBot);
  return s;
}

function createCurvedLeafCardGeometry(size = 1.0): THREE.PlaneGeometry {
  const geo = new THREE.PlaneGeometry(size, size, 2, 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const distSq = x * x + y * y;
    pos.setZ(i, -distSq * 0.22);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

interface LeafInstanceDatum {
  basePos: THREE.Vector3;
  baseRot: THREE.Euler;
  scale: THREE.Vector3;
  phase: number;
}

interface TreeSpec {
  center: [number, number, number];
  treeH: number;
  crownSpread: number;
  leafCount: number;
}

export function LotFoliage({
  concreteMap,
  concreteNormalMap,
  mulchMap,
  mulchRoughnessMap,
  mulchNormalMap,
  mobilePerf = false,
}: {
  concreteMap: THREE.Texture;
  concreteNormalMap: THREE.Texture;
  mulchMap: THREE.Texture;
  mulchRoughnessMap: THREE.Texture;
  mulchNormalMap: THREE.Texture;
  mobilePerf?: boolean;
}) {
  const bot = useMemo(() => createBotanicalTextureBundle(), []);
  useEffect(() => () => bot.dispose(), [bot]);

  // 1. Expansive North & West Mowed Lawns + Parkways + Curbed Mulch Planting Beds
  const islandMeshes = useMemo(() => {
    // Mowed turf lawn planes (West flank + North rear flank wrapping building + South & East grass parkways)
    const turfRects = [
      // Wide West turf campus (x = -23.5 .. -11.2, z = -31.0 .. -2.5)
      { x: -17.35, z: -16.75, w: 12.3, d: 28.5 },
      // West edge south of front stalls & left of SW driveway (x = -23.5 .. -16.8, z = -2.5 .. 14.0)
      { x: -20.15, z: 5.75, w: 6.7, d: 16.5 },
      // Wide North turf campus behind store (x = -11.2 .. +28.8, z = -31.0 .. -24.3)
      { x: 8.8, z: -27.65, w: 40.0, d: 6.7 },
      // North-East turf above East bays (x = +12.2 .. +28.8, z = -24.3 .. -14.5)
      { x: 20.5, z: -19.4, w: 16.6, d: 9.8 },
    ];

    // Curbed green grass parkway borders along South & East streets
    const parkwayPairs = [
      // South parkway West of SW driveway (x = -23.5 .. -16.8, z = 14.0 .. 16.2)
      {
        outer: makeRoundedRectShape(LOT_MIN_X, SW_DRIVEWAY_MIN_X - 0.15, SOUTH_VERGE_MIN_Z, SOUTH_VERGE_MAX_Z, 0.45),
        inner: makeRoundedRectShape(LOT_MIN_X + 0.2, SW_DRIVEWAY_MIN_X - 0.35, SOUTH_VERGE_MIN_Z + 0.2, SOUTH_VERGE_MAX_Z - 0.2, 0.28),
      },
      // South parkway East of SW driveway wrapping to East corner (x = -10.4 .. +31.4, z = 14.0 .. 16.2)
      {
        outer: makeRoundedRectShape(SW_DRIVEWAY_MAX_X + 0.3, EAST_VERGE_MAX_X, SOUTH_VERGE_MIN_Z, SOUTH_VERGE_MAX_Z, 0.52),
        inner: makeRoundedRectShape(SW_DRIVEWAY_MAX_X + 0.5, EAST_VERGE_MAX_X - 0.22, SOUTH_VERGE_MIN_Z + 0.2, SOUTH_VERGE_MAX_Z - 0.2, 0.35),
      },
      // East parkway verge along East Avenue (x = 28.8 .. 31.4, z = -31.0 .. 14.0)
      {
        outer: makeRoundedRectShape(EAST_VERGE_MIN_X, EAST_VERGE_MAX_X, LOT_MIN_Z, SOUTH_VERGE_MIN_Z, 0.52),
        inner: makeRoundedRectShape(EAST_VERGE_MIN_X + 0.2, EAST_VERGE_MAX_X - 0.22, LOT_MIN_Z + 0.24, SOUTH_VERGE_MIN_Z - 0.18, 0.35),
      },
    ];

    // Curbed dark bark-mulch planting beds (SE Rounded Island, Front Foundation, Front Curb Caps, East Window Strip)
    const mulchPairs = [
      // Rounded Center-South-East Landscaped Island (x = 9.6..16.6, z = 9.0..13.8)
      {
        outer: makeRoundedRectShape(SE_ISLAND_BOUNDS.minX, SE_ISLAND_BOUNDS.maxX, SE_ISLAND_BOUNDS.minZ, SE_ISLAND_BOUNDS.maxZ, 2.15),
        inner: makeRoundedRectShape(SE_ISLAND_BOUNDS.minX + 0.22, SE_ISLAND_BOUNDS.maxX - 0.22, SE_ISLAND_BOUNDS.minZ + 0.22, SE_ISLAND_BOUNDS.maxZ - 0.22, 1.95),
      },
      // Front-Left curved end-cap bed beside front stalls (x = -15.6 .. -13.15, z = -2.4 .. +2.5)
      {
        outer: makeRoundedRectShape(-15.6, -13.15, -2.4, 2.5, 1.1),
        inner: makeRoundedRectShape(-15.38, -13.37, -2.18, 2.28, 0.9),
      },
      // Front-Right rounded curb end-cap beside front ADA stalls (x = +9.65 .. +11.85, z = -2.4 .. +2.5)
      {
        outer: makeRoundedRectShape(9.65, 11.85, -2.4, 2.5, 1.05),
        inner: makeRoundedRectShape(9.87, 11.63, -2.18, 2.28, 0.86),
      },
      // Front-Left Foundation Bed (x = -10.6 .. -6.5, z = -6.72 .. -5.68)
      {
        outer: makeRoundedRectShape(-10.6, -6.5, -6.72, -5.68, 0.28),
        inner: makeRoundedRectShape(-10.44, -6.66, -6.56, -5.84, 0.18),
      },
      // Front-Right Foundation Bed (x = 2.6 .. 9.1, z = -6.72 .. -5.68)
      {
        outer: makeRoundedRectShape(2.6, 9.1, -6.72, -5.68, 0.28),
        inner: makeRoundedRectShape(2.76, 8.94, -6.56, -5.84, 0.18),
      },
      // East Window-Side Planting Strip (between East apron & Inner East Bay: x = 11.25 .. 12.15, z = -20.6 .. -4.2)
      {
        outer: makeRoundedRectShape(11.25, 12.15, -20.6, -4.2, 0.36),
        inner: makeRoundedRectShape(11.4, 12.0, -20.44, -4.36, 0.24),
      },
    ];

    const curbGeos: THREE.ExtrudeGeometry[] = [];
    const lawnGeos: THREE.ExtrudeGeometry[] = [];
    const mulchCurbGeos: THREE.ExtrudeGeometry[] = [];
    const mulchBedGeos: THREE.ExtrudeGeometry[] = [];

    for (const pair of parkwayPairs) {
      curbGeos.push(
        new THREE.ExtrudeGeometry(pair.outer, {
          depth: 0.12,
          bevelEnabled: true,
          bevelThickness: 0.025,
          bevelSize: 0.035,
          bevelSegments: 2,
          curveSegments: 10,
        })
      );
      lawnGeos.push(
        new THREE.ExtrudeGeometry(pair.inner, {
          depth: 0.135,
          bevelEnabled: false,
          curveSegments: 10,
        })
      );
    }

    for (const pair of mulchPairs) {
      mulchCurbGeos.push(
        new THREE.ExtrudeGeometry(pair.outer, {
          depth: 0.14,
          bevelEnabled: true,
          bevelThickness: 0.03,
          bevelSize: 0.04,
          bevelSegments: 2,
          curveSegments: 12,
        })
      );
      mulchBedGeos.push(
        new THREE.ExtrudeGeometry(pair.inner, {
          depth: 0.152,
          bevelEnabled: false,
          curveSegments: 12,
        })
      );
    }

    return { turfRects, curbGeos, lawnGeos, mulchCurbGeos, mulchBedGeos };
  }, []);

  useEffect(() => {
    return () => {
      islandMeshes.curbGeos.forEach((g) => g.dispose());
      islandMeshes.lawnGeos.forEach((g) => g.dispose());
      islandMeshes.mulchCurbGeos.forEach((g) => g.dispose());
      islandMeshes.mulchBedGeos.forEach((g) => g.dispose());
    };
  }, [islandMeshes]);

  // 2. Realistic Broad-Canopy Deciduous Trees across North/West Lawns, SE Island & Parkways
  const deciduousData = useMemo(() => {
    const specs: TreeSpec[] = [
      // Hero Tree inside Rounded Center-South-East Landscaped Island
      { center: [13.1, 0.14, 11.4], treeH: 2.95, crownSpread: 1.45, leafCount: 165 },
      // West Turf Campus Trees (clear of Zone C monolith at [-14.8, -4.8])
      { center: [-19.4, 0.08, -24.2], treeH: 3.3, crownSpread: 1.65, leafCount: 160 },
      { center: [-18.8, 0.08, -14.2], treeH: 3.15, crownSpread: 1.55, leafCount: 155 },
      { center: [-20.4, 0.08, 3.8], treeH: 3.2, crownSpread: 1.55, leafCount: 155 },
      { center: [-20.2, 0.08, 11.6], treeH: 3.05, crownSpread: 1.45, leafCount: 145 },
      // North Turf Campus Trees
      { center: [-7.5, 0.08, -27.8], treeH: 3.35, crownSpread: 1.65, leafCount: 160 },
      { center: [4.2, 0.08, -27.6], treeH: 3.25, crownSpread: 1.6, leafCount: 155 },
      { center: [17.8, 0.08, -25.4], treeH: 3.2, crownSpread: 1.55, leafCount: 150 },
      // South Parkway Trees (clear of Zone A-1 [-20.2], lamp [-8.5], Zone A-2 [-3.5], lamp [5.2])
      { center: [1.5, 0.12, 15.1], treeH: 2.8, crownSpread: 1.25, leafCount: 135 },
      { center: [21.8, 0.12, 15.1], treeH: 2.9, crownSpread: 1.35, leafCount: 140 },
      // East Parkway Trees (clear of Zone A-3 [-5.2], Zone A-4 [9.2], lamps [-13.5, 5.5])
      { center: [30.1, 0.12, -19.5], treeH: 3.0, crownSpread: 1.35, leafCount: 140 },
      { center: [30.1, 0.12, -0.5], treeH: 2.85, crownSpread: 1.25, leafCount: 135 },
    ];
    const centers = specs.map((s) => s.center);

    const rand = seededRand(8821);
    const branchGeos: THREE.TubeGeometry[] = [];
    const leafInstances: LeafInstanceDatum[] = [];

    specs.forEach((sp, treeIdx) => {
      const [cx, cy, cz] = sp.center;
      const treeH = sp.treeH;
      const spreadScale = sp.crownSpread;
      const trunkBaseR = 0.22;
      const trunkTopR = 0.12;

      branchGeos.push(
        createTaperedBranchGeometry(
          [
            new THREE.Vector3(cx, cy - 0.05, cz),
            new THREE.Vector3(cx + (rand() - 0.5) * 0.14, cy + treeH * 0.48, cz + (rand() - 0.5) * 0.14),
            new THREE.Vector3(cx + (rand() - 0.5) * 0.2, cy + treeH * 0.92, cz + (rand() - 0.5) * 0.2),
          ],
          9,
          trunkBaseR,
          trunkTopR,
          8,
          0.15
        )
      );

      for (let r = 0; r < 4; r++) {
        const ra = (r / 4) * Math.PI * 2 + treeIdx * 0.7;
        branchGeos.push(
          createTaperedBranchGeometry(
            [
              new THREE.Vector3(cx + Math.cos(ra) * 0.36, cy - 0.04, cz + Math.sin(ra) * 0.36),
              new THREE.Vector3(cx + Math.cos(ra) * 0.16, cy + 0.32, cz + Math.sin(ra) * 0.16),
              new THREE.Vector3(cx, cy + 0.8, cz),
            ],
            4,
            0.08,
            0.035,
            5,
            0
          )
        );
      }

      const crownAnchors: THREE.Vector3[] = [];
      for (let b = 0; b < 5; b++) {
        const ba = (b / 5) * Math.PI * 2 + rand() * 0.45;
        const reach = spreadScale * (0.72 + rand() * 0.28);
        const tipY = cy + treeH + 0.65 + rand() * 0.65;
        const forkBase = new THREE.Vector3(cx, cy + treeH * 0.78, cz);
        const midPt = new THREE.Vector3(
          cx + Math.cos(ba) * reach * 0.52,
          cy + treeH + 0.22,
          cz + Math.sin(ba) * reach * 0.52
        );
        const tipPt = new THREE.Vector3(cx + Math.cos(ba) * reach, tipY, cz + Math.sin(ba) * reach);
        branchGeos.push(createTaperedBranchGeometry([forkBase, midPt, tipPt], 6, 0.1, 0.028, 6, 0));
        crownAnchors.push(tipPt);

        for (const subSign of [-1, 1] as const) {
          const sa = ba + subSign * (0.45 + rand() * 0.22);
          const sReach = reach + spreadScale * 0.28;
          const sTip = new THREE.Vector3(
            cx + Math.cos(sa) * sReach,
            tipY + 0.3 + rand() * 0.36,
            cz + Math.sin(sa) * sReach
          );
          branchGeos.push(createTaperedBranchGeometry([midPt, sTip], 4, 0.05, 0.016, 5, 0));
          crownAnchors.push(sTip);
        }
      }
      crownAnchors.push(new THREE.Vector3(cx, cy + treeH + 1.65, cz));

      const cardJitter = spreadScale * 0.46;
      const targetLeafCount = mobilePerf
        ? Math.max(48, Math.round(sp.leafCount * 0.5))
        : sp.leafCount;
      for (let i = 0; i < targetLeafCount; i++) {
        const anchor = crownAnchors[i % crownAnchors.length];
        const phi = rand() * Math.PI * 2;
        const theta = (rand() - 0.35) * Math.PI * 0.75;
        const rad = 0.18 + rand() * cardJitter;
        const lx = anchor.x + Math.cos(phi) * Math.cos(theta) * rad;
        const ly = anchor.y + Math.sin(theta) * rad * 0.72 + (rand() - 0.4) * 0.3;
        const lz = anchor.z + Math.sin(phi) * Math.cos(theta) * rad;

        const outVec = new THREE.Vector3(lx - cx, ly - (cy + treeH + 0.4), lz - cz).normalize();
        const dummy = new THREE.Object3D();
        dummy.position.set(lx, ly, lz);
        dummy.lookAt(lx + outVec.x, ly + outVec.y + 0.25, lz + outVec.z);
        dummy.rotateZ((rand() - 0.5) * Math.PI * 0.8);
        dummy.rotateX((rand() - 0.5) * 0.55);

        const s = 0.78 + rand() * 0.42;
        leafInstances.push({
          basePos: new THREE.Vector3(lx, ly, lz),
          baseRot: dummy.rotation.clone(),
          scale: new THREE.Vector3(s, s, s),
          phase: rand() * Math.PI * 2,
        });
      }
    });

    const leafCardGeo = createCurvedLeafCardGeometry(1.0);
    return { centers, branchGeos, leafInstances, leafCardGeo };
  }, [mobilePerf]);

  useEffect(() => {
    return () => {
      deciduousData.branchGeos.forEach((g) => g.dispose());
      deciduousData.leafCardGeo.dispose();
    };
  }, [deciduousData]);

  // 3. Layered Boxwood Hedges & Foundation Shrubs (zero spheres/boxes showing)
  const hedgeData = useMemo(() => {
    const rand = seededRand(3318);
    const cores: { pos: [number, number, number]; size: [number, number, number] }[] = [
      // Rounded SE Island low clipped hedges flanking the hero tree
      { pos: [11.3, 0.44, 11.4], size: [1.1, 0.58, 2.3] },
      { pos: [14.9, 0.44, 11.4], size: [1.1, 0.58, 2.3] },
      // Front-left curved end-cap bed shrubs
      { pos: [-14.4, 0.44, 0.1], size: [1.15, 0.56, 2.4] },
      // Front-right rounded curb end-cap shrubs
      { pos: [10.75, 0.44, 0.1], size: [1.05, 0.54, 2.2] },
      // Front foundation hedges flanking concrete/cedar storefront bases
      { pos: [-8.55, 0.42, -6.2], size: [2.8, 0.52, 0.68] },
      { pos: [5.85, 0.42, -6.2], size: [4.6, 0.52, 0.68] },
      // East window planting strip low hedges
      { pos: [11.7, 0.42, -16.8], size: [0.58, 0.5, 4.2] },
      { pos: [11.7, 0.42, -8.2], size: [0.58, 0.5, 4.4] },
      // South parkway low manicured hedges
      { pos: [-19.2, 0.42, 15.1], size: [1.4, 0.52, 0.72] },
      { pos: [-6.1, 0.42, 15.1], size: [2.0, 0.52, 0.72] },
      { pos: [10.5, 0.42, 15.1], size: [4.2, 0.52, 0.72] },
      { pos: [17.8, 0.42, 15.1], size: [3.2, 0.52, 0.72] },
      // East parkway low manicured hedges
      { pos: [30.1, 0.42, -10.0], size: [0.78, 0.54, 3.0] },
      { pos: [30.1, 0.42, 2.6], size: [0.78, 0.54, 2.8] },
      // West & North perimeter foundation/corner shrub groupings
      { pos: [-11.8, 0.44, -22.2], size: [1.2, 0.62, 2.2] },
      { pos: [-11.8, 0.44, -9.5], size: [1.1, 0.58, 2.0] },
    ];

    const twigTransforms: THREE.Matrix4[] = [];
    const dummy = new THREE.Object3D();

    for (const core of cores) {
      const [cx, cy, cz] = core.pos;
      const [sx, sy, sz] = core.size;
      const volumeCount = Math.max(
        mobilePerf ? 24 : 42,
        Math.round(sx * sy * sz * (mobilePerf ? 28 : 52))
      );

      for (let i = 0; i < volumeCount; i++) {
        const face = i % 5;
        let px = cx + (rand() - 0.5) * sx;
        let py = cy + (rand() - 0.4) * sy;
        let pz = cz + (rand() - 0.5) * sz;

        if (face === 0) py = cy + sy * 0.46 + rand() * 0.12;
        else if (face === 1) px = cx - sx * 0.48 - rand() * 0.06;
        else if (face === 2) px = cx + sx * 0.48 + rand() * 0.06;
        else if (face === 3) pz = cz - sz * 0.48 - rand() * 0.06;
        else pz = cz + sz * 0.48 + rand() * 0.06;

        dummy.position.set(px, py, pz);
        dummy.rotation.set(
          (rand() - 0.5) * 1.4,
          rand() * Math.PI * 2,
          (rand() - 0.5) * 1.4
        );
        const sc = 0.42 + rand() * 0.24;
        dummy.scale.set(sc, sc, sc);
        dummy.updateMatrix();
        twigTransforms.push(dummy.matrix.clone());
      }
    }

    const twigGeo = createCurvedLeafCardGeometry(0.95);
    return { cores, twigTransforms, twigGeo };
  }, [mobilePerf]);

  useEffect(() => {
    return () => hedgeData.twigGeo.dispose();
  }, [hedgeData]);

  // 4. Tall Wispy Ornamental Grasses (signature modern blueprint landscaping!)
  const ornamentalGrassData = useMemo(() => {
    const rand = seededRand(7204);
    const anchors: [number, number, number][] = [
      // SE Rounded Island corners
      [10.7, 0.15, 10.1],
      [10.7, 0.15, 12.7],
      [15.5, 0.15, 10.1],
      [15.5, 0.15, 12.7],
      // Front-left & Front-right curb end-caps
      [-14.4, 0.15, -1.6],
      [-14.4, 0.15, 1.8],
      [10.75, 0.15, -1.6],
      [10.75, 0.15, 1.8],
      // Front foundation ends
      [-6.8, 0.15, -6.15],
      [3.1, 0.15, -6.15],
      [8.6, 0.15, -6.15],
      // East window planting strip
      [11.7, 0.15, -19.8],
      [11.7, 0.15, -12.6],
      [11.7, 0.15, -5.0],
      // South & East parkway accents
      [-14.8, 0.08, -7.2],
      [25.6, 0.12, 15.1],
      [29.8, 0.12, 11.8],
      [30.1, 0.12, -16.2],
    ];
    const transforms: THREE.Matrix4[] = [];
    const dummy = new THREE.Object3D();

    const clusterCount = mobilePerf ? 2 : 3;
    for (const [ax, ay, az] of anchors) {
      // Crossed triple-plane fan per grass clump for crisp 360-degree wispy volume
      for (let cluster = 0; cluster < clusterCount; cluster++) {
        const ox = ax + (rand() - 0.5) * 0.45;
        const oz = az + (rand() - 0.5) * 0.45;
        const s = 0.65 + rand() * 0.3;
        for (let card = 0; card < 3; card++) {
          dummy.position.set(ox, ay + 0.38 * s, oz);
          dummy.rotation.set(0.08, (card / 3) * Math.PI + rand() * 0.35, 0);
          dummy.scale.set(s * 1.1, s * 0.95, s * 1.1);
          dummy.updateMatrix();
          transforms.push(dummy.matrix.clone());
        }
      }
    }
    const geo = new THREE.PlaneGeometry(1.0, 0.95);
    return { transforms, geo };
  }, [mobilePerf]);

  useEffect(() => () => ornamentalGrassData.geo.dispose(), [ornamentalGrassData]);

  const leavesMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const hedgesMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const grassMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const canopyGroupRef = useRef<THREE.Group | null>(null);

  useEffect(() => {
    const mesh = leavesMeshRef.current;
    if (mesh) {
      const dummy = new THREE.Object3D();
      deciduousData.leafInstances.forEach((d, i) => {
        dummy.position.copy(d.basePos);
        dummy.rotation.copy(d.baseRot);
        dummy.scale.copy(d.scale);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    }

    const hMesh = hedgesMeshRef.current;
    if (hMesh) {
      hedgeData.twigTransforms.forEach((mat, i) => {
        hMesh.setMatrixAt(i, mat);
      });
      hMesh.instanceMatrix.needsUpdate = true;
    }

    const gMesh = grassMeshRef.current;
    if (gMesh) {
      ornamentalGrassData.transforms.forEach((mat, i) => {
        gMesh.setMatrixAt(i, mat);
      });
      gMesh.instanceMatrix.needsUpdate = true;
    }
  }, [deciduousData.leafInstances, hedgeData.twigTransforms, ornamentalGrassData.transforms]);

  // Subtle organic wind sway on group (zero React setState, delta clamped <= 0.05)
  const windTimeRef = useRef(0);
  useFrame((_, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);
    windTimeRef.current += delta;
    const t = windTimeRef.current;
    if (canopyGroupRef.current) {
      canopyGroupRef.current.rotation.z = Math.sin(t * 0.9) * 0.0028;
      canopyGroupRef.current.rotation.x = Math.cos(t * 0.7) * 0.002;
    }
  });

  return (
    <group>
      {/* Expansive North & West Mowed Turf Lawns wrapping the building */}
      {islandMeshes.turfRects.map((tr, idx) => (
        <mesh
          key={`turf-${idx}`}
          rotation={[-Math.PI / 2, 0, 0]}
          position={[tr.x, 0.015, tr.z]}
          receiveShadow
        >
          <planeGeometry args={[tr.w, tr.d]} />
          <meshStandardMaterial
            map={bot.lawnMap}
            roughnessMap={bot.lawnRoughnessMap}
            normalMap={bot.lawnNormalMap}
            normalScale={new THREE.Vector2(0.75, 0.75)}
            roughness={1.0}
          />
        </mesh>
      ))}

      {/* Concrete Curbs & Mowed Turf along South & East Parkways */}
      {islandMeshes.curbGeos.map((geo, idx) => (
        <mesh
          key={`curb-${idx}`}
          geometry={geo}
          rotation={[-Math.PI / 2, 0, 0]}
          position={[0, 0.015, 0]}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial
            map={concreteMap}
            normalMap={concreteNormalMap}
            color="#949aa6"
            roughness={0.86}
          />
        </mesh>
      ))}
      {islandMeshes.lawnGeos.map((geo, idx) => (
        <mesh
          key={`lawn-${idx}`}
          geometry={geo}
          rotation={[-Math.PI / 2, 0, 0]}
          position={[0, 0.018, 0]}
          receiveShadow
        >
          <meshStandardMaterial
            map={bot.lawnMap}
            roughnessMap={bot.lawnRoughnessMap}
            normalMap={bot.lawnNormalMap}
            normalScale={new THREE.Vector2(0.75, 0.75)}
            roughness={1.0}
          />
        </mesh>
      ))}

      {/* Curbed Dark Bark-Mulch Planting Islands & Storefront Foundation Beds */}
      {islandMeshes.mulchCurbGeos.map((geo, idx) => (
        <mesh
          key={`mcurb-${idx}`}
          geometry={geo}
          rotation={[-Math.PI / 2, 0, 0]}
          position={[0, idx >= 3 ? FLOOR_Y - 0.01 : 0.015, 0]}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial
            map={concreteMap}
            normalMap={concreteNormalMap}
            color="#8b929e"
            roughness={0.86}
          />
        </mesh>
      ))}
      {islandMeshes.mulchBedGeos.map((geo, idx) => (
        <mesh
          key={`mbed-${idx}`}
          geometry={geo}
          rotation={[-Math.PI / 2, 0, 0]}
          position={[0, idx >= 3 ? FLOOR_Y - 0.005 : 0.02, 0]}
          receiveShadow
        >
          <meshStandardMaterial
            map={mulchMap}
            roughnessMap={mulchRoughnessMap}
            normalMap={mulchNormalMap}
            normalScale={new THREE.Vector2(0.95, 0.95)}
            roughness={1.0}
          />
        </mesh>
      ))}

      {/* Dappled Canopy Contact Shadow Decals + Dark Soil Root Rings */}
      {deciduousData.centers.map(([tx, ty, tz], idx) => (
        <group key={`tshadow-${idx}`} position={[tx, ty + 0.032, tz]}>
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[5.0, 5.0]} />
            <meshBasicMaterial
              map={bot.canopyShadowMap}
              transparent
              opacity={0.72}
              depthWrite={false}
            />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.002, 0]}>
            <circleGeometry args={[0.64, 16]} />
            <meshStandardMaterial color="#271f18" roughness={0.96} />
          </mesh>
        </group>
      ))}

      {/* Deciduous Trunks & Forked Limbs */}
      {deciduousData.branchGeos.map((geo, idx) => (
        <mesh key={`branch-${idx}`} geometry={geo} castShadow receiveShadow>
          <meshStandardMaterial
            map={bot.barkMap}
            roughnessMap={bot.barkRoughnessMap}
            normalMap={bot.barkNormalMap}
            normalScale={new THREE.Vector2(1.1, 1.1)}
            roughness={1.0}
          />
        </mesh>
      ))}

      {/* Glitch-Free InstancedMesh Alpha-Cutout Leaf Canopy */}
      <group ref={canopyGroupRef}>
        <instancedMesh
          ref={leavesMeshRef}
          args={[deciduousData.leafCardGeo, undefined, deciduousData.leafInstances.length]}
          castShadow={false}
          receiveShadow
        >
          <meshStandardMaterial
            map={bot.leafClusterMap}
            transparent={false}
            alphaTest={0.48}
            depthWrite={true}
            vertexColors={false}
            side={THREE.DoubleSide}
            roughness={0.82}
            metalness={0.02}
          />
        </instancedMesh>
      </group>

      {/* Dark Woody Inner Cores + Batched Alpha-Tested Boxwood Hedge & Foundation Shrub Cards */}
      {hedgeData.cores.map((core, idx) => (
        <group key={`hcore-${idx}`} position={core.pos}>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -core.pos[1] + 0.16, 0]}>
            <planeGeometry args={[core.size[0] + 0.35, core.size[2] + 0.35]} />
            <meshBasicMaterial
              map={bot.canopyShadowMap}
              transparent
              opacity={0.56}
              depthWrite={false}
            />
          </mesh>
          <mesh castShadow receiveShadow>
            <boxGeometry args={[core.size[0] * 0.72, core.size[1] * 0.7, core.size[2] * 0.84]} />
            <meshStandardMaterial color="#182b16" roughness={0.94} />
          </mesh>
        </group>
      ))}
      <instancedMesh
        ref={hedgesMeshRef}
        args={[hedgeData.twigGeo, undefined, hedgeData.twigTransforms.length]}
        castShadow={false}
        receiveShadow
      >
        <meshStandardMaterial
          map={bot.hedgeTwigMap}
          transparent={false}
          alphaTest={0.48}
          depthWrite={true}
          vertexColors={false}
          side={THREE.DoubleSide}
          roughness={0.84}
        />
      </instancedMesh>

      {/* Tall Wispy Golden-Sage Ornamental Grasses */}
      <instancedMesh
        ref={grassMeshRef}
        args={[ornamentalGrassData.geo, undefined, ornamentalGrassData.transforms.length]}
        castShadow={false}
        receiveShadow
      >
        <meshStandardMaterial
          map={bot.ornamentalGrassMap}
          transparent={false}
          alphaTest={0.48}
          depthWrite={true}
          vertexColors={false}
          side={THREE.DoubleSide}
          roughness={0.84}
        />
      </instancedMesh>
    </group>
  );
}
