import type { PartialCounts } from './config';
import { RESOURCES, type Resource, type ResourceCounts } from './types';

export function emptyCounts(): ResourceCounts {
  return { lumber: 0, brick: 0, sheep: 0, wheat: 0, copper: 0 };
}

export function filledCounts(n: number): ResourceCounts {
  return { lumber: n, brick: n, sheep: n, wheat: n, copper: n };
}

export function toCounts(partial: PartialCounts | undefined): ResourceCounts {
  const c = emptyCounts();
  if (partial) for (const r of RESOURCES) c[r] = partial[r] ?? 0;
  return c;
}

export function totalCount(c: ResourceCounts): number {
  return c.lumber + c.brick + c.sheep + c.wheat + c.copper;
}

export function hasAtLeast(have: ResourceCounts, need: ResourceCounts): boolean {
  for (const r of RESOURCES) if (have[r] < need[r]) return false;
  return true;
}

export function addCounts(a: ResourceCounts, b: ResourceCounts): ResourceCounts {
  const c = emptyCounts();
  for (const r of RESOURCES) c[r] = a[r] + b[r];
  return c;
}

export function subCounts(a: ResourceCounts, b: ResourceCounts): ResourceCounts {
  const c = emptyCounts();
  for (const r of RESOURCES) c[r] = a[r] - b[r];
  return c;
}

export function isValidCounts(c: unknown): c is ResourceCounts {
  if (typeof c !== 'object' || c === null) return false;
  const rec = c as Record<string, unknown>;
  for (const r of RESOURCES) {
    const v = rec[r];
    if (typeof v !== 'number' || !Number.isInteger(v) || v < 0) return false;
  }
  return true;
}

export function isResource(r: unknown): r is Resource {
  return typeof r === 'string' && (RESOURCES as readonly string[]).includes(r);
}

/** Expands counts into a flat list (deterministic order). */
export function countsToList(c: ResourceCounts): Resource[] {
  const out: Resource[] = [];
  for (const r of RESOURCES) for (let i = 0; i < c[r]; i++) out.push(r);
  return out;
}
