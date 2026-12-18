type Point = { x: number; z: number };
type Direction = { key: string; axis: 'x' | 'z'; sign: number };
type Node = Point & { parent?: Node; direction?: Direction };
const directions: Direction[] = [
  { key: 'w', axis: 'z', sign: -1 }, { key: 's', axis: 'z', sign: 1 },
  { key: 'a', axis: 'x', sign: -1 }, { key: 'd', axis: 'x', sign: 1 },
];

export function walkingLeg(start: Point, goal: Point, blocked: (x: number, z: number) => boolean) {
  const queue: Node[] = [{ x: start.x, z: start.z }];
  const keyOf = (p: Point) => `${p.x.toFixed(2)},${p.z.toFixed(2)}`;
  const seen = new Set([keyOf(start)]);
  for (let i = 0; i < queue.length; i++) {
    let node = queue[i];
    if (node.parent && Math.hypot(node.x - goal.x, node.z - goal.z) < 0.6) {
      const path: Node[] = [];
      while (node.parent) { path.unshift(node); node = node.parent; }
      const direction = path[0].direction!;
      let destination = path[0][direction.axis];
      for (const step of path) {
        if (step.direction !== direction) break;
        destination = step[direction.axis];
      }
      return { ...direction, destination };
    }
    for (const direction of directions) {
      const step = { x: node.x, z: node.z, parent: node, direction };
      step[direction.axis] += direction.sign * 0.5;
      const id = keyOf(step);
      if (seen.has(id) || blocked(step.x, step.z)) continue;
      seen.add(id);
      queue.push(step);
    }
  }
}
