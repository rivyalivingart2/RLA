/**
 * How pictures of any shape hang on a wall: in rows that fill the whole width,
 * each picture as wide as its own shape asks for. Worked out from the shapes
 * alone, so the server can do it and nothing moves when the page opens.
 */

/** One to three pictures that hang together. `ratio` is the width of all of them divided by their height. */
export type Group = {
  /** "two": side by side. "large-left": one large, and beside it two small ones, one above the other. "large-right": the same, mirrored. */
  kind: "one" | "two" | "large-left" | "large-right";
  /** The place of its first picture in the list, and how many it holds, in the order of the list. */
  from: number;
  count: number;
  ratio: number;
  /** The same of the two small ones together. 0 without them. */
  pair: number;
};
/** A row of a wide screen; on a tablet and a phone each group is a row of its own. `open`: it does not fill the width, so the closing words stand in it. */
export type Row = { ratio: number; groups: Group[]; open: boolean };

/** How many times wider than high a row must be to fill the width of the page without becoming too high. */
const fullRow = 1.75;

/** A picture's width divided by its height. Very tall and very wide ones are cut a little. Square when it is not known. */
export const shapeOf = ({ width, height }: { width?: number; height?: number }) => (width && height ? Math.min(2.2, Math.max(0.5, width / height)) : 1);

/** Two one above the other. The last number leaves room for the words and the space between them. */
const stacked = (a: number, b: number) => (0.88 * a * b) / (a + b);

/** The places of a list whose pictures never hang as one of two small ones. */
export type NeverSmall = ReadonlySet<number>;

/** The ways to hang the next pictures as one group. */
function groupsAt(shapes: readonly number[], from: number, neverSmall?: NeverSmall): Group[] {
  const [a, b, c] = shapes.slice(from, from + 3);
  const maySmall = (one: number) => !neverSmall?.has(from + one) && !neverSmall?.has(from + one + 1);
  return [
    ...(a ? [{ kind: "one" as const, from, count: 1, ratio: a, pair: 0 }] : []),
    ...(a && b ? [{ kind: "two" as const, from, count: 2, ratio: a + b, pair: 0 }] : []),
    ...(a && b && c
      ? [
          ...(maySmall(1) ? [{ kind: "large-left" as const, from, count: 3, ratio: a + stacked(b, c), pair: stacked(b, c) }] : []),
          ...(maySmall(0) ? [{ kind: "large-right" as const, from, count: 3, ratio: stacked(a, b) + c, pair: stacked(a, b) }] : []),
        ]
      : []),
  ];
}

/** How far a ratio is from the wanted one. Twice as wide counts the same as half as wide. */
const off = (ratio: number, wanted: number) => Math.log(ratio / wanted) ** 2;

/** The part of a group's width that its two small ones should have at least, so that their words have room. */
const fewestPart = 0.25;

/** A group is a row of its own on a tablet, where a narrow one would be taller than the screen and a wide one low. */
const groupCost = ({ kind, ratio, pair }: Group, odd: boolean) =>
  off(ratio, 1.45) * 1.2 +
  (ratio < 1 ? 1.5 : ratio > 2.4 ? 1 : 0) +
  (pair && pair / ratio < fewestPart ? 0.4 : 0) +
  (kind === (odd ? "large-left" : "large-right") ? 0.12 : 0) +
  (kind === "two" ? 0.06 : 0);

type Hung = { cost: number; rows: Row[] };

/** The best rows for every picture from `start` on. A film that is played where it hangs belongs in `neverSmall`: it has no larger view. */
export function rowsOf(shapes: readonly number[], start = 0, neverSmall?: NeverSmall): Hung {
  const known = new Map<string, Hung>();
  const from = (place: number, odd: boolean): Hung => {
    if (place >= shapes.length) return { cost: 0, rows: [] };
    const key = `${place} ${odd}`;
    const before = known.get(key);
    if (before) return before;
    let best: Hung = { cost: Infinity, rows: [] };
    for (const first of groupsAt(shapes, place, neverSmall)) {
      for (const groups of [[first], ...groupsAt(shapes, place + first.count, neverSmall).map((second) => [first, second])]) {
        const ratio = groups.reduce((sum, group) => sum + group.ratio, 0);
        const next = groups[groups.length - 1].from + groups[groups.length - 1].count;
        const open = next === shapes.length && ratio < fullRow;
        const after = from(next, !odd);
        const cost =
          after.cost +
          groups.reduce((sum, group) => sum + groupCost(group, odd), 0) +
          (open ? 0.15 : off(ratio, 2.25) * 6 + (ratio < fullRow ? 4 : ratio > 3.1 ? 3 : 0)) +
          (groups.length === 2 && groups[0].kind === groups[1].kind ? 0.15 : 0) +
          // Small ones stay wide enough for their words.
          (groups.some(({ pair }) => pair && pair / Math.max(ratio, fullRow) < 0.13) ? 1 : 0) +
          // An upright film is watched where it hangs, so it gets a fifth of the row at least.
          (shapes.slice(place, next).some((shape, index) => neverSmall?.has(place + index) && shape / Math.max(ratio, fullRow) < 0.2) ? 2 : 0);
        if (cost < best.cost) best = { cost, rows: [{ ratio, groups, open }, ...after.rows] };
      }
    }
    known.set(key, best);
    return best;
  };
  return from(start, false);
}

/** One group that stands beside words, and the rows under it. Nothing for an empty list. */
export function wallOf(shapes: readonly number[]): { first: Group; rows: Row[] } | null {
  let best: { cost: number; first: Group; rows: Row[] } | null = null;
  for (const first of groupsAt(shapes, 0)) {
    if (first.kind === "large-right") continue; // the newest is the large one
    const rest = rowsOf(shapes, first.count);
    const cost = rest.cost + off(first.ratio, 1.25) * 2 + (first.ratio > 2 ? 1 : 0) + (first.count === 1 && first.ratio < 1 && shapes.length > 1 ? 0.5 : 0);
    if (!best || cost < best.cost) best = { cost, first, rows: rest.rows };
  }
  return best && { first: best.first, rows: best.rows };
}

/**
 * Up to three pictures as one group, for the home page. The first is the large
 * one, unless that leaves the two others too narrow, as a wide photograph
 * beside two upright ones does: then the last is, where that clearly gives
 * them more.
 */
export function groupOf(shapes: readonly number[]): Group | undefined {
  const groups = groupsAt(shapes.slice(0, 3), 0);
  const part = ({ pair, ratio }: Group) => pair / ratio;
  const [left, right] = (["large-left", "large-right"] as const).map((kind) => groups.find((group) => group.kind === kind));
  if (!left || !right) return groups.at(-1);
  return part(left) < fewestPart && part(right) > part(left) + 0.01 ? right : left;
}
