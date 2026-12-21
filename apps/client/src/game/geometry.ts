// Pure board geometry helpers (no React), shared by the board and its tests.

import type { Topology } from '@rosayayla/game-core';

/** Pixels per hex radius in SVG user space. */
export const UNIT = 50;

export interface ViewBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function boardViewBox(topo: Topology, pad = 1.1): ViewBox {
  const { minX, maxX, minY, maxY } = topo.bounds;
  return {
    x: (minX - pad) * UNIT,
    y: (minY - pad) * UNIT,
    w: (maxX - minX + 2 * pad) * UNIT,
    h: (maxY - minY + 2 * pad) * UNIT,
  };
}

export interface Transform {
  scale: number;
  tx: number;
  ty: number;
}

/**
 * Maps a point inside the board container (px) to SVG user coordinates, given
 * the container size, the SVG viewBox (meet/centered) and the pan/zoom transform
 * (scale around the container center, then translate).
 */
export function containerToBoard(
  px: number,
  py: number,
  width: number,
  height: number,
  vb: ViewBox,
  t: Transform,
): { x: number; y: number } {
  const cx = width / 2;
  const cy = height / 2;
  const ux = (px - cx - t.tx) / t.scale + cx;
  const uy = (py - cy - t.ty) / t.scale + cy;
  const k = Math.min(width / vb.w, height / vb.h);
  const ox = (width - vb.w * k) / 2;
  const oy = (height - vb.h * k) / 2;
  return { x: vb.x + (ux - ox) / k, y: vb.y + (uy - oy) / k };
}

export type TargetKind = 'vertex' | 'edge' | 'hex';
export interface Target {
  kind: TargetKind;
  id: number;
}

export function targetPosition(topo: Topology, target: Target): { x: number; y: number } {
  if (target.kind === 'vertex') {
    const v = topo.vertices[target.id];
    return { x: v.x * UNIT, y: v.y * UNIT };
  }
  if (target.kind === 'edge') {
    const [a, b] = topo.edges[target.id].vertices;
    return {
      x: ((topo.vertices[a].x + topo.vertices[b].x) / 2) * UNIT,
      y: ((topo.vertices[a].y + topo.vertices[b].y) / 2) * UNIT,
    };
  }
  const c = topo.hexCenters[target.id];
  return { x: c.x * UNIT, y: c.y * UNIT };
}

/** Closest target within `maxDist` (SVG units), or null. */
export function nearestTarget(
  topo: Topology,
  targets: Target[],
  x: number,
  y: number,
  maxDist = UNIT * 0.6,
): Target | null {
  let best: Target | null = null;
  let bestD = maxDist;
  for (const t of targets) {
    const p = targetPosition(topo, t);
    // Hexes are big: measure relative to their radius.
    const d = Math.hypot(p.x - x, p.y - y) * (t.kind === 'hex' ? 0.6 : 1);
    if (d < bestD) {
      bestD = d;
      best = t;
    }
  }
  return best;
}

export function hexPolygon(cx: number, cy: number, r: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 6; i++) {
    const a = ((60 * i - 90) * Math.PI) / 180;
    pts.push(`${(cx + r * Math.cos(a)).toFixed(2)},${(cy + r * Math.sin(a)).toFixed(2)}`);
  }
  return pts.join(' ');
}

/** Outward position for a harbor marker: from the edge midpoint away from the hex center. */
export function harborAnchor(
  topo: Topology,
  edge: number,
): { x: number; y: number; ax: number; ay: number; bx: number; by: number } {
  const e = topo.edges[edge];
  const [a, b] = e.vertices;
  const hex = topo.hexCenters[e.hexes[0]];
  const mx = (topo.vertices[a].x + topo.vertices[b].x) / 2;
  const my = (topo.vertices[a].y + topo.vertices[b].y) / 2;
  const dx = mx - hex.x;
  const dy = my - hex.y;
  const len = Math.hypot(dx, dy) || 1;
  return {
    x: (mx + (dx / len) * 0.55) * UNIT,
    y: (my + (dy / len) * 0.55) * UNIT,
    ax: topo.vertices[a].x * UNIT,
    ay: topo.vertices[a].y * UNIT,
    bx: topo.vertices[b].x * UNIT,
    by: topo.vertices[b].y * UNIT,
  };
}

/** Inverse of containerToBoard: SVG user coordinates to container pixels. */
export function boardToContainer(
  x: number,
  y: number,
  width: number,
  height: number,
  vb: ViewBox,
  t: Transform,
): { x: number; y: number } {
  const k = Math.min(width / vb.w, height / vb.h);
  const ox = (width - vb.w * k) / 2;
  const oy = (height - vb.h * k) / 2;
  const ux = (x - vb.x) * k + ox;
  const uy = (y - vb.y) * k + oy;
  const cx = width / 2;
  const cy = height / 2;
  return { x: (ux - cx) * t.scale + cx + t.tx, y: (uy - cy) * t.scale + cy + t.ty };
}
