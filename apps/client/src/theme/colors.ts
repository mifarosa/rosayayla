// Earthy kilim palette.
import type { Resource, Terrain } from '@rosayayla/game-core';

export const colors = {
  bg: '#F4E9D8',
  bgDark: '#E8D7BC',
  panel: '#FBF5EA',
  ink: '#3B2418',
  inkSoft: '#6E5443',
  madder: '#8E2C1F',
  madderDark: '#6B1F15',
  indigo: '#2E4A6B',
  saffron: '#D9A43B',
  olive: '#6F7A3A',
  sea: '#7FA7B5',
  seaDark: '#5D8796',
  line: '#C9B08E',
  white: '#FFFDF8',
  danger: '#B03A2E',
  ok: '#4E7A3A',
  highlight: '#FFE08A',
};

export const terrainColors: Record<Terrain, string> = {
  forest: '#4F6B3A',
  clay: '#B8643E',
  pasture: '#9DBF6B',
  field: '#E2BE5A',
  mountain: '#8C8478',
  steppe: '#D8C49A',
};

export const resourceColors: Record<Resource, string> = {
  lumber: '#4F6B3A',
  brick: '#B8643E',
  sheep: '#8FB35E',
  wheat: '#D9A43B',
  copper: '#A8552B',
};

/** Player colors: chosen for contrast with each other and the terrain. */
export const playerColors = ['#C0392B', '#2E5C9A', '#F2F2F2', '#5E3A87'];
export const playerStroke = ['#6B1F15', '#183456', '#6E5443', '#33204D'];
