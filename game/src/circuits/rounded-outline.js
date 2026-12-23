// Turns a silhouette drawn as a few corner points into a closed racing line: straight edges joined by true
// arcs, so every bend has exactly the radius the drawing asks for.

const STEP = 0.5;

const mix = (a, b, t) => a + (b - a) * t;

// Where the arc of a corner begins and ends on its two edges, and the turn it makes.
function roundCorner(before, corner, after) {
  const [x, y] = corner.at;
  const into = Math.atan2(y - before.at[1], x - before.at[0]);
  const out = Math.atan2(after.at[1] - y, after.at[0] - x);
  const turn = Math.atan2(Math.sin(out - into), Math.cos(out - into));
  const radius = corner.bend ?? 0;
  const cut = radius * Math.tan(Math.abs(turn) / 2);
  return { corner, into, turn, radius, cut, start: [x - Math.cos(into) * cut, y - Math.sin(into) * cut] };
}

function addPoint(path, x, y, w) {
  const last = path.at(-1);
  const s = last ? last.s + Math.hypot(x - last.x, y - last.y) : 0;
  if (!last || s - last.s > 1e-6) path.push({ x, y, w, s });
}

// Walks the outline once. `marks` holds the distance of the middle of each corner, in outline order.
export function walkOutline(outline, halfWidth) {
  const count = outline.length;
  const bends = outline.map((corner, i) => roundCorner(outline[(i + count - 1) % count], corner, outline[(i + 1) % count]));
  bends.forEach((bend, i) => {
    const next = bends[(i + 1) % count];
    const edge = Math.hypot(next.corner.at[0] - bend.corner.at[0], next.corner.at[1] - bend.corner.at[1]);
    if (bend.cut + next.cut > edge + 0.01) throw new Error(`corner ${i} and the next need ${(bend.cut + next.cut).toFixed(1)} m of a ${edge.toFixed(1)} m edge`);
  });

  const path = [];
  const marks = [];
  for (const { corner, into, turn, radius, start } of bends) {
    const w = corner.w ?? halfWidth;
    const from = path.at(-1);
    if (from) {
      const edge = Math.hypot(start[0] - from.x, start[1] - from.y);
      for (let d = STEP; d < edge; d += STEP) addPoint(path, mix(from.x, start[0], d / edge), mix(from.y, start[1], d / edge), mix(from.w, w, d / edge));
    }
    addPoint(path, ...start, w);
    const arcStart = path.at(-1).s;
    const side = Math.sign(turn);
    const [cx, cy] = [start[0] - Math.sin(into) * radius * side, start[1] + Math.cos(into) * radius * side];
    const steps = Math.ceil((Math.abs(turn) * radius) / STEP);
    for (let i = 1; i <= steps; i++) {
      const facing = into + (turn * i) / steps;
      addPoint(path, cx + Math.sin(facing) * radius * side, cy - Math.cos(facing) * radius * side, w);
    }
    marks.push((arcStart + path.at(-1).s) / 2);
  }
  const [last, first] = [path.at(-1), path[0]];
  const edge = Math.hypot(first.x - last.x, first.y - last.y);
  for (let d = STEP; d <= edge; d += STEP) addPoint(path, mix(last.x, first.x, d / edge), mix(last.y, first.y, d / edge), mix(last.w, first.w, d / edge));
  return { path, marks, length: last.s + edge };
}

// The same loop as evenly spaced points, about `spacing` metres apart.
export function spreadEvenly({ path, length }, spacing) {
  const count = Math.round(length / spacing);
  const points = [];
  let i = 0;
  for (let k = 0; k < count; k++) {
    const s = (k / count) * length;
    while (i < path.length - 1 && path[i + 1].s <= s) i += 1;
    points.push(path[i]);
  }
  return points;
}
