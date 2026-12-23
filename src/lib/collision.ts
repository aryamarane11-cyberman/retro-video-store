export interface AABB {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  label?: string;
}

function resolveCircleVsBoxes(
  startX: number,
  startZ: number,
  radius: number,
  colliders: AABB[],
  bounds: AABB,
  extraBox: AABB | null,
  onHit?: (box: AABB) => void
): { x: number; z: number } {
  let x = Math.max(bounds.minX + radius, Math.min(bounds.maxX - radius, startX));
  let z = Math.max(bounds.minZ + radius, Math.min(bounds.maxZ - radius, startZ));

  const checkBox = (box: AABB) => {
    const closestX = Math.max(box.minX, Math.min(x, box.maxX));
    const closestZ = Math.max(box.minZ, Math.min(z, box.maxZ));
    const dx = x - closestX;
    const dz = z - closestZ;
    const distSq = dx * dx + dz * dz;

    if (distSq < radius * radius) {
      onHit?.(box);
      if (distSq > 1e-6) {
        const dist = Math.sqrt(distSq);
        const overlap = radius - dist;
        x += (dx / dist) * overlap;
        z += (dz / dist) * overlap;
      } else {
        const penLeft = Math.abs(x - box.minX);
        const penRight = Math.abs(box.maxX - x);
        const penTop = Math.abs(z - box.minZ);
        const penBottom = Math.abs(box.maxZ - z);
        const minPen = Math.min(penLeft, penRight, penTop, penBottom);

        if (minPen === penLeft) x = box.minX - radius;
        else if (minPen === penRight) x = box.maxX + radius;
        else if (minPen === penTop) z = box.minZ - radius;
        else z = box.maxZ + radius;
      }

      x = Math.max(bounds.minX + radius, Math.min(bounds.maxX - radius, x));
      z = Math.max(bounds.minZ + radius, Math.min(bounds.maxZ - radius, z));
    }
  };

  for (let pass = 0; pass < 2; pass++) {
    for (const box of colliders) {
      checkBox(box);
    }
    if (extraBox) {
      checkBox(extraBox);
    }
  }

  return { x, z };
}

/**
 * Resolves X and Z movement independently so brushing shelves, counters,
 * or doorframes slides smoothly instead of bouncing or corner-snagging.
 */
export function resolveHorizontalCollision(
  nextX: number,
  nextZ: number,
  radius: number,
  colliders: AABB[],
  bounds: AABB,
  prevX?: number,
  prevZ?: number,
  extraBox: AABB | null = null,
  onHit?: (box: AABB) => void
): { x: number; z: number } {
  if (prevX === undefined || prevZ === undefined) {
    return resolveCircleVsBoxes(
      nextX,
      nextZ,
      radius,
      colliders,
      bounds,
      extraBox,
      onHit
    );
  }

  const afterX = resolveCircleVsBoxes(
    nextX,
    prevZ,
    radius,
    colliders,
    bounds,
    extraBox,
    onHit
  );
  const afterZ = resolveCircleVsBoxes(
    afterX.x,
    nextZ,
    radius,
    colliders,
    bounds,
    extraBox,
    onHit
  );
  return afterZ;
}
