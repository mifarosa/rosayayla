// Board topology: hexes, vertices (corners) and edges derived purely from the
// row layout in the config. Hexes use axial coordinates (q, r) with pointy-top
// orientation. Every vertex is canonically identified as the top ("N") or
// bottom ("S") corner of exactly one (possibly off-board) hex.
//
// The topology is derived data, so it is not stored in GameState; it is
// memoized per layout key instead.

export interface HexCoord {
  q: number;
  r: number;
}

export interface TopologyVertex {
  key: string;
  x: number;
  y: number;
  hexes: number[];
  edges: number[];
  /** Adjacent vertices (via edges). */
  neighbors: number[];
}

export interface TopologyEdge {
  vertices: [number, number];
  hexes: number[];
}

export interface Topology {
  key: string;
  hexes: HexCoord[];
  /** Pixel-space center of each hex for a hex of size (circumradius) 1. */
  hexCenters: { x: number; y: number }[];
  /** Six vertex indices per hex, clockwise from the top corner (N, NE, SE, S, SW, NW). */
  hexVertices: number[][];
  /** Six edge indices per hex, edge i joins corner i and corner i+1. */
  hexEdges: number[][];
  hexNeighbors: number[][];
  vertices: TopologyVertex[];
  edges: TopologyEdge[];
  /** Coastal edges (belonging to one hex) ordered as a closed loop. */
  coast: number[];
  bounds: { minX: number; maxX: number; minY: number; maxY: number };
}

const SQRT3 = Math.sqrt(3);

export const AXIAL_DIRECTIONS: readonly HexCoord[] = [
  { q: 1, r: 0 },
  { q: 1, r: -1 },
  { q: 0, r: -1 },
  { q: -1, r: 0 },
  { q: -1, r: 1 },
  { q: 0, r: 1 },
];

export function hexCenter(c: HexCoord): { x: number; y: number } {
  return { x: SQRT3 * (c.q + c.r / 2), y: 1.5 * c.r };
}

/** Generates axial coordinates for a board described by row lengths (top to bottom). */
export function layoutHexes(rowLengths: readonly number[]): HexCoord[] {
  for (let i = 1; i < rowLengths.length; i++) {
    if (Math.abs(rowLengths[i] - rowLengths[i - 1]) !== 1) {
      throw new Error('Adjacent board rows must differ in length by exactly 1');
    }
  }
  const mid = Math.floor(rowLengths.length / 2);
  const out: HexCoord[] = [];
  rowLengths.forEach((len, i) => {
    const r = i - mid;
    // Centers every row on the same x so the board is symmetric.
    const qMin = Math.ceil((-(len - 1) - r) / 2);
    for (let k = 0; k < len; k++) out.push({ q: qMin + k, r });
  });
  return out;
}

/** Canonical vertex keys of a hex's six corners (N, NE, SE, S, SW, NW). */
function cornerKeys({ q, r }: HexCoord): string[] {
  return [
    `${q},${r},N`,
    `${q + 1},${r - 1},S`,
    `${q},${r + 1},N`,
    `${q},${r},S`,
    `${q - 1},${r + 1},N`,
    `${q},${r - 1},S`,
  ];
}

function vertexPosition(key: string): { x: number; y: number } {
  const [qs, rs, side] = key.split(',');
  const c = hexCenter({ q: Number(qs), r: Number(rs) });
  return { x: c.x, y: side === 'N' ? c.y - 1 : c.y + 1 };
}

const cache = new Map<string, Topology>();

export function getTopology(rowLengths: readonly number[]): Topology {
  const key = rowLengths.join('-');
  const cached = cache.get(key);
  if (cached) return cached;
  const topo = buildTopology(rowLengths, key);
  cache.set(key, topo);
  return topo;
}

function buildTopology(rowLengths: readonly number[], key: string): Topology {
  const hexes = layoutHexes(rowLengths);
  const hexIndex = new Map<string, number>();
  hexes.forEach((h, i) => hexIndex.set(`${h.q},${h.r}`, i));

  const vertexIndex = new Map<string, number>();
  const vertices: TopologyVertex[] = [];
  const edgeIndex = new Map<string, number>();
  const edges: TopologyEdge[] = [];
  const hexVertices: number[][] = [];
  const hexEdges: number[][] = [];

  const getVertex = (k: string): number => {
    let idx = vertexIndex.get(k);
    if (idx === undefined) {
      idx = vertices.length;
      const pos = vertexPosition(k);
      vertices.push({ key: k, x: pos.x, y: pos.y, hexes: [], edges: [], neighbors: [] });
      vertexIndex.set(k, idx);
    }
    return idx;
  };

  hexes.forEach((h, hi) => {
    const vs = cornerKeys(h).map(getVertex);
    hexVertices.push(vs);
    for (const v of vs) vertices[v].hexes.push(hi);
    const es: number[] = [];
    for (let i = 0; i < 6; i++) {
      const a = vs[i];
      const b = vs[(i + 1) % 6];
      const ek = a < b ? `${a}-${b}` : `${b}-${a}`;
      let ei = edgeIndex.get(ek);
      if (ei === undefined) {
        ei = edges.length;
        edges.push({ vertices: a < b ? [a, b] : [b, a], hexes: [] });
        edgeIndex.set(ek, ei);
        vertices[a].edges.push(ei);
        vertices[b].edges.push(ei);
        vertices[a].neighbors.push(b);
        vertices[b].neighbors.push(a);
      }
      edges[ei].hexes.push(hi);
      es.push(ei);
    }
    hexEdges.push(es);
  });

  const hexNeighbors = hexes.map((h) =>
    AXIAL_DIRECTIONS.map((d) => hexIndex.get(`${h.q + d.q},${h.r + d.r}`)).filter(
      (n): n is number => n !== undefined,
    ),
  );

  // Order coastal edges into a loop by walking shared vertices.
  const coastal = edges.map((e, i) => (e.hexes.length === 1 ? i : -1)).filter((i) => i >= 0);
  const coastalSet = new Set(coastal);
  const coast: number[] = [];
  if (coastal.length > 0) {
    // Start at the coastal edge with the smallest (y, x) midpoint for stable ordering.
    const mid = (e: number) => {
      const [a, b] = edges[e].vertices;
      return { x: (vertices[a].x + vertices[b].x) / 2, y: (vertices[a].y + vertices[b].y) / 2 };
    };
    let start = coastal[0];
    for (const e of coastal) {
      const m = mid(e);
      const s = mid(start);
      if (m.y < s.y - 1e-9 || (Math.abs(m.y - s.y) < 1e-9 && m.x < s.x)) start = e;
    }
    const visited = new Set<number>();
    let cur = start;
    let atVertex = edges[start].vertices[1];
    // Walk clockwise: choose the direction whose next vertex is to the right.
    if (vertices[edges[start].vertices[0]].x > vertices[edges[start].vertices[1]].x) {
      atVertex = edges[start].vertices[0];
    }
    while (!visited.has(cur)) {
      visited.add(cur);
      coast.push(cur);
      const next = vertices[atVertex].edges.find((e) => coastalSet.has(e) && !visited.has(e));
      if (next === undefined) break;
      const [a, b] = edges[next].vertices;
      atVertex = a === atVertex ? b : a;
      cur = next;
    }
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const v of vertices) {
    minX = Math.min(minX, v.x);
    maxX = Math.max(maxX, v.x);
    minY = Math.min(minY, v.y);
    maxY = Math.max(maxY, v.y);
  }

  return {
    key,
    hexes,
    hexCenters: hexes.map(hexCenter),
    hexVertices,
    hexEdges,
    hexNeighbors,
    vertices,
    edges,
    coast,
    bounds: { minX, maxX, minY, maxY },
  };
}
