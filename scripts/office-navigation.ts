import { STATIONS } from '../src/data';
import colliders from './office-colliders.json';

// Half-unit grid; the office footprint comes from OfficeWorld's debug colliders.
const width = 109, height = 79;
export function point(cell: number) {
  return { x: (cell % width) / 2 - 27, z: Math.floor(cell / width) / 2 - 19.5 };
}
export function cellAt(x: number, z: number) {
  return Math.round((z + 19.5) * 2) * width + Math.round((x + 27) * 2);
}
const open = Array.from({ length: width * height }, (_, cell) => {
  const { x, z } = point(cell);
  return !colliders.some(b => Math.abs(x - b.x) <= b.w / 2 + 0.55 && Math.abs(z - b.z) <= b.d / 2 + 0.55);
});

// One reverse breadth-first search per station gives every bot a shortest
// next step from any connected cell. Seed walkable interaction spots only.
export const routes = new Map(STATIONS.map(station => {
  const next = new Int32Array(open.length).fill(-1);
  const queue: number[] = [];
  open.forEach((walkable, cell) => {
    const { x, z } = point(cell);
    if (walkable && Math.hypot(x - station.x, z - station.z) <= 1.5) {
      next[cell] = cell;
      queue.push(cell);
    }
  });
  for (let i = 0; i < queue.length; i++) {
    const cell = queue[i];
    const neighbors = [cell - width, cell + width];
    if (cell % width > 0) neighbors.push(cell - 1);
    if (cell % width < width - 1) neighbors.push(cell + 1);
    for (const neighbor of neighbors) {
      if (open[neighbor] && next[neighbor] === -1) {
        next[neighbor] = cell;
        queue.push(neighbor);
      }
    }
  }
  return [station.id, next] as const;
}));
