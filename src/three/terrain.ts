import { TerrainStyle } from '../types/campaign';

export const MAP_SIZE = 34;

export function getTerrainHeight(style: TerrainStyle, x: number, z: number): number {
  const nx = x / (MAP_SIZE * 0.5);
  const nz = z / (MAP_SIZE * 0.5);
  const dist = Math.sqrt(nx * nx + nz * nz);
  const edgeFalloff = Math.max(0, 1 - Math.pow(dist * 0.92, 3.2));

  let h = 0;
  switch (style) {
    case 'twin-shores': {
      const channel = Math.exp(-Math.pow((nx + nz * 0.35) * 3.8, 2)) * 1.45;
      h =
        (1.65 +
          Math.sin(nx * 3.1) * 0.55 +
          Math.cos(nz * 2.8) * 0.5 -
          channel) *
        edgeFalloff;
      break;
    }
    case 'orchard-valley': {
      const raw =
        1.55 + Math.sin(nx * 2.4 + 0.5) * 0.7 + Math.cos(nz * 2.6) * 0.65;
      h = (Math.floor(raw * 3.2) / 3.2) * edgeFalloff;
      break;
    }
    case 'lantern-archipelago': {
      const islands =
        Math.sin(nx * 4.2) * Math.cos(nz * 3.8) * 1.15 +
        Math.cos((nx - nz) * 2.4) * 0.55 +
        0.95;
      h = Math.max(0.08, islands) * edgeFalloff;
      break;
    }
    case 'iron-peaks': {
      const ascent = (nx - nz) * 0.95 + 1.45;
      const ridges = Math.abs(Math.sin(nx * 4.5 + nz * 2.1)) * 0.85;
      h = (ascent + ridges) * edgeFalloff;
      break;
    }
    case 'observatory-isles': {
      const rings = Math.cos(dist * 7.5) * 0.45 + 1.35;
      const steps = Math.round(rings * 2.5) / 2.5;
      h = (steps + Math.sin(nx * 2.5) * 0.35) * edgeFalloff;
      break;
    }
    case 'alpine-sanctuary': {
      const basin = Math.exp(-dist * dist * 4.8) * 1.3;
      const peaks =
        Math.pow(Math.max(0, dist - 0.25), 1.4) * 2.8 +
        Math.sin(nx * 4.2) * Math.cos(nz * 4.2) * 0.45;
      h = Math.max(0.05, 1.15 + peaks - basin) * edgeFalloff;
      break;
    }
    case 'beacon-coast': {
      const headland = (nx * 0.7 - nz * 0.7 + 1.2) * 0.95;
      h = (headland + Math.sin(nx * 3.5) * 0.35) * edgeFalloff;
      break;
    }
    case 'watchtower-straits': {
      const fortress =
        1.55 +
        Math.abs(Math.cos(nx * 3.6) * Math.sin(nz * 3.6)) * 1.15 -
        Math.exp(-Math.pow((nx - nz * 0.6) * 4.2, 2)) * 1.15;
      h = fortress * edgeFalloff;
      break;
    }
  }

  return Math.max(0.05, h);
}
