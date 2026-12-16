export type Landmark = [number, number, number];

export function computeAngle(a: Landmark, b: Landmark, c: Landmark): number {
  const abx = a[0] - b[0];
  const aby = a[1] - b[1];
  const cbx = c[0] - b[0];
  const cby = c[1] - b[1];
  const dot = abx * cbx + aby * cby;
  const magAB = Math.hypot(abx, aby);
  const magCB = Math.hypot(cbx, cby);
  if (magAB === 0 || magCB === 0) return 0;
  const cos = Math.max(-1, Math.min(1, dot / (magAB * magCB)));
  return (Math.acos(cos) * 180) / Math.PI;
}

export function midpoint(a: Landmark, b: Landmark): Landmark {
  return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
}

export function distance(a: Landmark, b: Landmark): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

/** Normalize to hip-centered, shoulder-width-scaled coordinates. Translation + scale invariant. */
export function normalizeLandmarks(lm: Landmark[]): Landmark[] {
  if (lm.length < 25) return lm;
  const hipMid = midpoint(lm[23], lm[24]);
  const shoulderWidth = Math.max(distance(lm[11], lm[12]), 0.01);
  return lm.map(([x, y, z]) => [
    (x - hipMid[0]) / shoulderWidth,
    (y - hipMid[1]) / shoulderWidth,
    z / shoulderWidth,
  ]);
}
