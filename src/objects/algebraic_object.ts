import { readCas } from "../cas";
import type { construction } from "../construction";
import { casTree } from "../import/cas_formula";
import type { Vec3 } from "../vec";
import type { DgoContext } from "./construction_object";
import {
    dgoEquation,
    equationParents,
    equationValue,
    type Equation,
} from "./equation_conic_object";
import type { expression_object } from "./expression_object";
import { locus_object } from "./locus_object";
import type { point_object } from "./point_object";
import type { point_on_object } from "./point_on_object";
import type { primitive_line_object } from "./primitive_line_object";

// The side, in pixels, of the cells of its window where its sign is read, and
// in units, down to which a cell is halved where needed: 1/64 pixel.
const PIXELS = 8;
const CELL = 512;
const UNITS = CELL / PIXELS;
// Halved cells, at most: a fast oscillation would halve them all.
const HALVED = 1000;
const XY = ["x", "y"];

// A plane algebraic curve, drawn where it crosses its window, which it
// follows: typed `left = right` (EqA), or Giac's equation of the locus of a
// point or of the envelope of a line as the driver moves (LocE, see
// locus_equation.ts), until which, or without Giac, it is the swept locus.
export class algebraic_object extends locus_object {
    equation: Equation | null;

    constructor(
        c: construction,
        name: string | null | undefined,
        equation: Equation | null,
        target?: point_object | primitive_line_object,
        driver?: point_on_object | expression_object,
    ) {
        super(c, name, target!, driver!);
        this.equation = equation;
        this.readsView = true;
        if (equation) this.addParents(...equationParents(equation));
    }

    dgo(context: DgoContext): [string, unknown] {
        return this.equation
            ? ["EqA", dgoEquation(this.equation, context)]
            : ["LocE", [this.target, this.driver].map(context.index)];
    }

    computeGeometry(): void {
        const equation = this.equation ?? found(this);
        if (!equation) return super.computeGeometry();
        // Its points stay where they were, its samples changing.
        const kept = (this.children as point_on_object[]).flatMap((child) =>
            child.support === this ? [[child, child.coords] as const] : [],
        );
        this.points = trace(
            (x, y) => equationValue(equation, this.C, [x, y]),
            this.C,
        );
        kept.forEach(([point, coords]) => {
            point.alpha = this.alphaOf(coords) ?? point.alpha;
        });
        this.defined = true;
    }
}

let translator: typeof import("../import/locus_equation") | undefined;
let loading: Promise<unknown> | undefined;
const FOUND = new Map<string, Equation | null>();
const side = (node: Equation[0]["node"]): Equation[0] => ({
    node,
    source: "",
    variables: XY,
    refs: new Map(),
    vec3: false,
});
const ZERO = side({ kind: "number", value: 0 });

// Giac's polynomial, its last while the next is computed.
function found(curve: algebraic_object): Equation | null {
    if (!translator) {
        loading ??= import("../import/locus_equation").then(
            (module) => (translator = module),
        );
        void loading.then(() => curve.C.invalidateGeometry(curve));
        return null;
    }
    const request = translator.locusRequest(curve);
    const answer = request && readCas(curve, request);
    if (typeof answer !== "string") return null;
    if (!FOUND.has(answer)) {
        const tree = casTree(answer, new Set(XY), false);
        FOUND.set(
            answer,
            tree?.kind === "vector" && tree.items.length === 1
                ? [side(tree.items[0]), ZERO]
                : null,
        );
    }
    return FOUND.get(answer)!;
}

// Its corner and side.
type Cell = readonly [number, number, number];
// From a node, its direction and length.
type Edge = readonly [number, number, 0 | 1, 0 | 1, number];
type Crossings = [Cell, (number | null)[]];

// Top, right, bottom and left.
const edgesOf = ([i, j, size]: Cell): Edge[] => [
    [i, j, 1, 0, size],
    [i + size, j, 0, 1, size],
    [i, j + size, 1, 0, size],
    [i, j, 0, 1, size],
];

// Whether a function, worth p, a, b and n at points in a row, may change sign
// twice between a and b, as its slopes before and after tell.
const dips = (p: number, a: number, b: number, n: number): boolean => {
    const u = a / (p - a);
    const v = b / (n - b);
    return a > 0 === b > 0 && u >= 0 && v >= 0 && u + v < 1;
};

// Its polylines, between nulls, where f changes sign: on the edges of the
// window's cells (marching squares), refined by bisection. A cell where the
// curve may be something else than a chord, near a cusp or a crossing, is
// halved, down to the unit.
export function trace(
    f: (x: number, y: number) => number,
    c: construction,
): (Vec3 | null)[] {
    const { ORG, UNIT } = c.GRID;
    const width = Math.ceil(c.width / PIXELS) * CELL;
    const height = Math.ceil(c.height / PIXELS) * CELL;
    const id = (i: number, j: number, across = width + 1) => j * across + i;
    const at = (i: number, j: number): [number, number] => [
        (i / UNITS - ORG[0]) / UNIT[0],
        (ORG[1] - j / UNITS) / UNIT[1],
    ];
    const columns = width / CELL + 1;
    const grid = new Float64Array(columns * (height / CELL + 1)).map((_, k) =>
        f(...at((k % columns) * CELL, Math.floor(k / columns) * CELL)),
    );
    const values = new Map<number, number>();
    const value = (i: number, j: number): number => {
        if (i < 0 || j < 0 || i > width || j > height) return NaN;
        if (i % CELL === 0 && j % CELL === 0)
            return grid[id(i / CELL, j / CELL, columns)];
        const key = id(i, j);
        let found = values.get(key);
        if (found === undefined) values.set(key, (found = f(...at(i, j))));
        return found;
    };
    const crossings = new Map<number, Vec3 | null>();
    // Where f changes sign on an edge, if it does: the same key on the edges
    // it is halved into.
    const crossing = ([i, j, di, dj, size]: Edge): number | null => {
        const a = value(i, j);
        const b = value(i + di * size, j + dj * size);
        if (a > 0 === b > 0 || !Number.isFinite(a + b)) return null;
        while (size > 1) {
            size /= 2;
            if (value(i + di * size, j + dj * size) > 0 === a > 0) {
                i += di * size;
                j += dj * size;
            }
        }
        const key = 2 * id(i, j) + dj;
        if (!crossings.has(key)) {
            // Not a pole, around which f grows.
            const most = Math.max(Math.abs(a), Math.abs(b));
            let point: Vec3 | null = null;
            for (let step = 0; step < 8 && !point; step++) {
                size /= 2;
                const [x, y] = at(i + di * size, j + dj * size);
                const v = f(x, y);
                if (Math.abs(v) <= most) point = [x, y, 0];
                else if (v > 0 === a > 0) {
                    i += di * size;
                    j += dj * size;
                }
            }
            crossings.set(key, point);
        }
        return crossings.get(key) ? key : null;
    };
    // Whether f does change sign twice on an edge, by its least value there.
    const hides = ([i, j, di, dj, size]: Edge): boolean => {
        const on = (k: number) => value(i + di * k, j + dj * k);
        const a = on(0);
        if (!dips(on(-size), a, on(size), on(2 * size))) return false;
        let low = 0;
        let high = size;
        while (high - low > 1) {
            const middle = (low + high) / 2;
            const m = on(middle);
            if (m > 0 !== a > 0) return true;
            if (Math.abs(on(middle + 1)) < Math.abs(m)) low = middle;
            else high = middle;
        }
        return false;
    };
    // Whether the curve leaves its chord between two crossings.
    const bends = (p: number, q: number, size: number): boolean => {
        const [x, y] = crossings.get(p)!;
        const [z, t] = crossings.get(q)!;
        const dx = (z - x) * UNIT[0];
        const dy = (t - y) * UNIT[1];
        const scale = size / UNITS / 16 / Math.hypot(dx, dy);
        const sign = (k: number) =>
            f(
                (x + z) / 2 + (k * dy) / UNIT[0],
                (y + t) / 2 - (k * dx) / UNIT[1],
            ) > 0;
        return scale < 1 && sign(scale) === sign(-scale);
    };
    // The crossings of the cells the curve goes through, unless halved.
    const cells = new Map<number, Crossings>();
    const halved = new Set<number>();
    const queue: Cell[] = [];
    const halve = (cell: Cell) => {
        const [i, j, size] = cell;
        if (i < 0 || j < 0 || i >= width || j >= height) return;
        const whole = 2 * size;
        if (size < CELL) halve([i - (i % whole), j - (j % whole), whole]);
        const key = id(i, j) * CELL + size;
        if (halved.has(key) || halved.size >= HALVED) return;
        halved.add(key);
        cells.delete(key);
        queue.push(cell);
    };
    const visit = (i: number, j: number, size: number) => {
        const key = id(i, j) * CELL + size;
        if (halved.has(key)) return;
        const cell: Cell = [i, j, size];
        const edges = edgesOf(cell);
        const sides = edges.map(crossing);
        const [p, q, ...others] = sides.filter((side) => side !== null);
        if (p !== undefined) cells.set(key, [cell, sides]);
        if (
            size > 1 &&
            (others.length ||
                edges.some(hides) ||
                (q !== undefined && bends(p, q, size)))
        )
            halve(cell);
    };
    const near = new Set<number>();
    grid.forEach((a, k) => {
        for (const [step, across] of [
            [1, columns],
            [columns, 1],
        ]) {
            const b = grid[k + step];
            if (
                a > 0 !== b > 0 ||
                dips(grid[k - step], a, b, grid[k + 2 * step])
            )
                near.add(k).add(k - across);
        }
    });
    for (const k of near) {
        const i = (k % columns) * CELL;
        const j = Math.floor(k / columns) * CELL;
        if (j >= 0 && i < width && j < height) visit(i, j, CELL);
    }
    for (const [i, j, size] of queue) {
        const half = size / 2;
        for (const x of [i, i + half])
            for (const y of [j, j + half]) visit(x, y, half);
        // Its neighbours, where they miss a crossing on their edge.
        for (const edge of edgesOf([i, j, size])) {
            const [x, y, dx, dy] = edge;
            const known = crossing(edge);
            for (const k of [0, half]) {
                const key = crossing([x + dx * k, y + dy * k, dx, dy, half]);
                if (key !== null && key !== known) {
                    halve([x, y, size]);
                    halve([x - dy * size, y - dx * size, size]);
                }
            }
        }
    }
    const links = new Map<number, number[]>();
    const link = (p: number | null, q: number | null) => {
        if (p === null || q === null) return;
        (links.get(p) ?? links.set(p, []).get(p)!).push(q);
        (links.get(q) ?? links.set(q, []).get(q)!).push(p);
    };
    for (const [[i, j, size], sides] of cells.values()) {
        const [top, right, bottom, left] = sides;
        const met = sides.filter((key) => key !== null);
        if (met.length === 2) link(met[0], met[1]);
        else if (met.length === 4) {
            // A saddle: the sign at its center tells which sides join.
            if (f(...at(i + size / 2, j + size / 2)) > 0 === value(i, j) > 0) {
                link(top, right);
                link(bottom, left);
            } else {
                link(top, left);
                link(right, bottom);
            }
        }
    }
    const points: (Vec3 | null)[] = [];
    const seen = new Set<number>();
    const walk = (start: number) => {
        let key: number | undefined = start;
        let last = start;
        while (key !== undefined) {
            seen.add(key);
            points.push(crossings.get(key)!);
            last = key;
            key = links.get(key)!.find((next) => !seen.has(next));
        }
        if (last !== start && links.get(last)!.includes(start))
            points.push(crossings.get(start)!);
        points.push(null);
    };
    // Open curves from their ends, then closed ones.
    for (const [key, next] of links)
        if (next.length === 1 && !seen.has(key)) walk(key);
    for (const key of links.keys()) if (!seen.has(key)) walk(key);
    return points;
}

export const createAlgebraic = (
    c: construction,
    name: string | null | undefined,
    equation: Equation | null,
    target?: point_object | primitive_line_object,
    driver?: point_on_object | expression_object,
): algebraic_object =>
    c.add(new algebraic_object(c, name, equation, target, driver));
