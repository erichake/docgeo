import type { construction } from "../construction";
import {
    vAdd,
    vCross,
    vDot,
    vIsFinite,
    vNorm,
    vNormalize,
    vScale,
    vSub,
    type Vec3,
} from "../vec";
import type { DgoContext } from "./construction_object";
import { arcs_object, type Carrier } from "./cylinder_section_object";
import type { polyhedron_object } from "./polyhedron_object";
import { revolution_object } from "./revolution_object";
import type { sphere_object } from "./sphere_object";

type Quadric = sphere_object | revolution_object;
// The line of a family at p: a point of it and its direction.
type Sweep = (p: number) => [Vec3, Vec3];
// How far inside both solids a point at s along the line is, negative out.
type Inside = (point: Vec3, s: number, ray: Vec3) => number;

// Samples finding where the roots appear or vanish, and along each branch.
const SAMPLES = 192;
const STEPS = 128;

// Where a cylinder, a cone or a polyhedron meets a sphere, a cylinder or a
// cone. Lines sweep the first, its generators or parallels across each
// face: on each, the second's equation has two roots, the two branches of
// the curve, which meet where its discriminant vanishes. A branch runs
// between two such parameters, found by bisection, sampled closer near
// them, where it turns back as a square root does; it is kept on both
// solids, between their disks or within the face.
export class solid_curve_object extends arcs_object {
    SOLID: revolution_object | polyhedron_object;
    OTHER: Quadric;

    constructor(
        c: construction,
        name: string | null | undefined,
        solid: revolution_object | polyhedron_object,
        other: Quadric,
    ) {
        super(c, name, "circle");
        this.SOLID = solid;
        this.OTHER = other;
        this.addParents(solid, other);
    }

    dgo(context: DgoContext): [string, unknown] {
        return ["CyC", [this.SOLID, this.OTHER].map(context.index)];
    }

    computeGeometry(): void {
        const { SOLID: solid, OTHER: other } = this;
        this.arcs = [];
        this.carriers = [];
        this.defined = solid.defined && other.defined;
        if (!this.defined) return;
        // A sphere hides nothing (see hidden_line.ts).
        const lying: Carrier[] =
            other instanceof revolution_object
                ? [[other, (point) => other.normal(point)]]
                : [];
        const add = (arcs: Vec3[][], carrier: Carrier) => {
            this.arcs.push(...arcs);
            this.carriers.push(...arcs.map(() => [carrier, ...lying]));
        };
        const height = (point: Vec3) => {
            if (!(other instanceof revolution_object)) return Infinity;
            const h = vDot(vSub(point, other.A.coords), other.AXIS);
            return Math.min(h, other.HEIGHT - h);
        };
        if (solid instanceof revolution_object)
            add(
                sweep(
                    other,
                    (t) => {
                        const r0 = solid.rim(false, t);
                        return [r0, vSub(solid.rim(true, t), r0)];
                    },
                    0,
                    2 * Math.PI,
                    true,
                    (point, s, ray) =>
                        Math.min(
                            Math.min(s, 1 - s) * vNorm(ray),
                            height(point),
                        ),
                ),
                [solid, (point) => solid.normal(point)],
            );
        else {
            const middle = vScale(
                solid.vertices.map(({ coords }) => coords).reduce(vAdd),
                1 / solid.vertices.length,
            );
            for (const face of solid.faces) {
                const corners = face.map((i) => solid.vertices[i].coords);
                const center = vScale(corners.reduce(vAdd), 1 / corners.length);
                const [a, b, c] = corners;
                const normal = vNormalize(vCross(vSub(b, a), vSub(c, a)));
                const e1 = vNormalize(vSub(b, a));
                if (!normal || !e1) continue;
                const e2 = vCross(normal, e1);
                // Its sides' lines, by a point and the unit normal inwards.
                const sides = corners.map((p, i) => {
                    const out = vNormalize(
                        vCross(
                            vSub(corners[(i + 1) % corners.length], p),
                            normal,
                        ),
                    )!;
                    return [
                        p,
                        vDot(vSub(center, p), out) < 0 ? vScale(out, -1) : out,
                    ];
                });
                const ys = corners.map((p) => vDot(vSub(p, center), e2));
                const outward =
                    vDot(normal, vSub(center, middle)) < 0
                        ? vScale(normal, -1)
                        : normal;
                add(
                    sweep(
                        other,
                        (y) => [vAdd(center, vScale(e2, y)), e1],
                        Math.min(...ys),
                        Math.max(...ys),
                        false,
                        (point) =>
                            Math.min(
                                height(point),
                                ...sides.map(([p, inward]) =>
                                    vDot(vSub(point, p), inward),
                                ),
                            ),
                    ),
                    [solid, () => outward],
                );
            }
        }
        this.defined = this.arcs.length > 0;
    }
}

function sweep(
    quadric: Quadric,
    line: Sweep,
    p0: number,
    p1: number,
    periodic: boolean,
    inside: Inside,
): Vec3[][] {
    const solve = (p: number) => {
        const [origin, ray] = line(p);
        const [a, b, c] = quadric.quadratic(origin, ray);
        return { origin, ray, a, b, c, disc: b * b - 4 * a * c };
    };
    // The point of the lower or upper root at p, and how far inside it is.
    // As q/a and c/q, stable where a vanishes; a double root where q does.
    const at = (p: number, upper: boolean): [Vec3, number] => {
        const { origin, ray, a, b, c, disc } = solve(p);
        const root = Math.sqrt(Math.max(0, disc));
        const q = b < 0 ? (root - b) / 2 : -(b + root) / 2;
        const roots = q ? [q / a, c / q] : [-b / (2 * a)];
        const s = upper ? Math.max(...roots) : Math.min(...roots);
        const point = vAdd(origin, vScale(ray, s));
        return [point, inside(point, s, ray)];
    };
    const span = p1 - p0;
    const params = Array.from(
        { length: SAMPLES + 1 },
        (_, k) => p0 + (span * k) / SAMPLES,
    );
    const discs = params.map((p) => solve(p).disc);
    const meets = discs.map((disc) => disc >= 0);
    // Where the roots appear (true) or vanish (false).
    const edges: [number, boolean][] = [];
    for (let k = 0; k < SAMPLES; k++) {
        if (meets[k] === meets[k + 1]) continue;
        let [low, high] = [params[k], params[k + 1]];
        for (let n = 0; n < 40; n++) {
            const mid = (low + high) / 2;
            if (solve(mid).disc >= 0 === meets[k]) low = mid;
            else high = mid;
        }
        edges.push([(low + high) / 2, meets[k + 1]]);
    }
    // Each from start to end, its branches joined there or not.
    const spans: [number, number, boolean, boolean][] = [];
    if (periodic) {
        const first = edges.findIndex(([, appears]) => appears);
        for (let i = 0; i < edges.length; i += 2) {
            const start = edges[(first + i) % edges.length][0];
            const end = edges[(first + i + 1) % edges.length][0];
            spans.push([start, end < start ? end + span : end, true, true]);
        }
    } else {
        let start = meets[0] ? p0 : null;
        let joined = false;
        for (const [p, appears] of edges) {
            if (appears) [start, joined] = [p, true];
            else if (start !== null) {
                spans.push([start, p, joined, true]);
                start = null;
            }
        }
        if (start !== null) spans.push([start, p1, joined, false]);
    }
    const branch = (start: number, end: number, upper: boolean) =>
        Array.from({ length: STEPS + 1 }, (_, k) =>
            at(
                start +
                    ((end - start) * (1 - Math.cos((Math.PI * k) / STEPS))) / 2,
                upper,
            ),
        );
    // Around a whole turn, two closed branches, from where they come
    // nearest, sampled closer there: where they touch, as Viviani's curve
    // at its double point, they meet exactly.
    if (periodic && !edges.length) {
        if (!meets[0]) return [];
        const k = discs.indexOf(Math.min(...discs));
        let [low, high] = [
            params[k] - span / SAMPLES,
            params[k] + span / SAMPLES,
        ];
        for (let n = 0; n < 60; n++) {
            const third = (high - low) / 3;
            if (solve(low + third).disc < solve(high - third).disc)
                high -= third;
            else low += third;
        }
        return [false, true].flatMap((upper) =>
            clip(branch(low, low + span, upper), true),
        );
    }
    return spans.flatMap(([start, end, joinedStart, joinedEnd]) => {
        const lower = branch(start, end, false);
        const upper = branch(start, end, true).reverse();
        if (joinedEnd) return clip([...lower, ...upper], joinedStart);
        if (joinedStart) return clip([...upper, ...lower], false);
        return [...clip(lower, false), ...clip(upper, false)];
    });
}

// The arcs of a run of points inside, cut where it leaves.
function clip(run: [Vec3, number][], closed: boolean): Vec3[][] {
    const arcs: Vec3[][] = [];
    let arc: Vec3[] | null = null;
    run.forEach(([point, depth], k) => {
        const kept = depth >= 0;
        const before = run[k - 1];
        if (before && before[1] >= 0 !== kept) {
            const cross = vAdd(
                before[0],
                vScale(vSub(point, before[0]), before[1] / (before[1] - depth)),
            );
            if (kept) arcs.push((arc = []));
            if (vIsFinite(cross)) arc!.push(cross);
            if (!kept) arc = null;
        }
        if (!kept) return;
        if (!arc) arcs.push((arc = []));
        arc.push(point);
    });
    if (closed && arcs.length > 1 && run[0][1] >= 0 && run.at(-1)![1] >= 0)
        arcs[0] = [...arcs.pop()!, ...arcs[0]];
    return arcs.filter((arc) => arc.length > 1);
}

export function createSolidCurve(
    c: construction,
    name: string | null | undefined,
    solid: revolution_object | polyhedron_object,
    other: Quadric,
): solid_curve_object {
    return c.add(new solid_curve_object(c, name, solid, other));
}
