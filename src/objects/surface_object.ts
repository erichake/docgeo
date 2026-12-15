import type { construction } from "../construction";
import type { DOMElement } from "../dom";
import { realPart, usesView } from "../import/dgp_formula";
import { NEAR, viewDirection, viewRay } from "../projection";
import {
    vAdd,
    vCross,
    vDot,
    vIsFinite,
    vNormalize,
    vScale,
    vSub,
    type Vec2,
    type Vec3,
} from "../vec";
import {
    construction_object,
    dgoFormula,
    type DgoContext,
} from "./construction_object";
import { evaluateFunction, type ExpressionFormula } from "./expression_object";
import { clipHalfSpace, veiled } from "./hidden_line";
import { channels, lighting, pathData, shade } from "./polygon_object";
import { solid_object } from "./solid_object";
import { surfaceGL, type SurfaceGL, type SurfaceLook } from "./surface_gl";
import { convexHull } from "./sphere_object";

// Its mesh: squares along x and y at first, the times one may be halved
// where the surface strays from it by more than a tolerance, to the floor's
// side, and the most squares; the side, in pixels, of the screen cells its triangles
// are found by.
const BASE = 16;
const DEPTH = 4;
const BUDGET = 4000;
// Drawn by the graphics card.
const GL_BUDGET = 12000;
const TOLERANCE = 0.001;
const CELL = 32;
// The side of GeoGebra's clipping box, small, medium or large, to the
// window's.
const BOX = [1 / Math.sqrt(3), Math.sqrt(2 / 3), 1];

// A square of its mesh, of side n from (i, j) on its lattice: halved in
// four, or one of its faces, if defined.
interface Square {
    i: number;
    j: number;
    n: number;
    parts?: (Square | null)[];
    face?: number;
}
// Its squares, from their tree, and its faces, polygons of the indices of
// their points, which include the corners of smaller neighbours: no gap
// between them, with the pieces of its grid lines along them: indices of
// the ends, axis, 1 if the face lies beyond, by four. Its lattice's point
// (i, j) is (x0 + i·h, y0 + j·h).
// Points and faces, with the parameters of its points for the graphics
// card's grid lines, else their x and y.
export interface Grid {
    points: Vec3[];
    faces: { ring: number[]; normal: Vec3 | null; lines: number[] }[];
    params?: Vec2[];
}
interface Mesh extends Grid {
    // Where it holds the clipping box: x, y and z from and to.
    bounds: number[];
    x0: number;
    y0: number;
    h: number;
    tree: Square | null;
}
// Its grid lines drawn after it, those behind the floor dashed.
export interface Face {
    screen: Vec2[];
    color: string;
    lines: string;
    dashed: string;
}
// A triangle of a face on the screen, with its corners' depths.
type Triangle = [Vec2, Vec2, Vec2, number, number, number];

// A face as the fan of triangles from its first corner, all turning the
// same way: seen from the side, it may be folded, and its own outline
// crossed.
function fanPath([a, ...rest]: Vec2[]): string {
    let d = "";
    for (let k = 0; k + 1 < rest.length; k++) {
        const [b, c] = [rest[k], rest[k + 1]];
        const turn =
            (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
        d += pathData(turn < 0 ? [a, c, b] : [a, b, c]);
    }
    return d;
}

// The part of `polygon` where `side` is positive (Sutherland–Hodgman).
function clip(polygon: Vec3[], side: (point: Vec3) => number): Vec3[] {
    return polygon.flatMap((p, i) => {
        const q = polygon[(i + 1) % polygon.length];
        const [sp, sq] = [side(p), side(q)];
        const kept = sp >= 0 ? [p] : [];
        return sp >= 0 !== sq >= 0
            ? [...kept, vAdd(p, vScale(vSub(q, p), sp / (sp - sq)))]
            : kept;
    });
}

// A color seen through the floor, of color `floor` and opacity `veil`.
export function throughFloor(
    color: number[],
    floor: number[],
    veil: number,
): string {
    return `rgb(${color.map((c, k) => Math.round(c * (1 - veil) + floor[k] * veil))})`;
}

// Its triangles for the graphics card, from its faces' first corners: their
// corners' positions, normals, the mean of their faces', and parameters.
function triangles({ points, faces, params }: Grid): Float32Array {
    const normals = points.map((): Vec3 => [0, 0, 0]);
    let count = 0;
    for (const { ring, normal } of faces) {
        if (normal) for (const k of ring) normals[k] = vAdd(normals[k], normal);
        count += Math.max(0, ring.length - 2);
    }
    const units = normals.map((normal) => vNormalize(normal) ?? [0, 0, 1]);
    const data = new Float32Array(count * 24);
    let at = 0;
    for (const { ring } of faces)
        for (let q = 1; q + 1 < ring.length; q++)
            for (const k of [ring[0], ring[q], ring[q + 1]]) {
                data.set(points[k], at);
                data.set(units[k], at + 3);
                data.set((params?.[k] ?? points[k]).slice(0, 2), at + 6);
                at += 8;
            }
    return data;
}

// The part of the segment pq where every side is positive.
function clipSegment(
    p: Vec3,
    q: Vec3,
    sides: ((point: Vec3) => number)[],
): Vec3[] | null {
    let [t0, t1] = [0, 1];
    for (const side of sides) {
        const [sp, sq] = [side(p), side(q)];
        if (sp < 0 && sq < 0) return null;
        if (sp < 0) t0 = Math.max(t0, sp / (sp - sq));
        else if (sq < 0) t1 = Math.min(t1, sp / (sp - sq));
    }
    return t0 < t1 ? [t0, t1].map((t) => vAdd(p, vScale(vSub(q, p), t))) : null;
}

// A surface drawn from its mesh, by the graphics card, else in SVG, its
// faces lit like polygons, with its grid lines, as wide as half its lines.
// Seen through as a whole. It hides what lies behind it (see
// hidden_line.ts), not what lies on it: its mesh only approaches it.
export abstract class meshed_surface extends solid_object {
    override depthSamples = 64;
    protected mesh: Grid | null = null;
    protected faces: Face[] = [];
    // Built when first needed.
    private cells: Map<string, Triangle[]> | null = null;
    // The depth a curve on it may lie behind its mesh.
    protected slack = 0;
    private paths: DOMElement[] = [];
    // Its faces in SVG, computed when needed: to draw them without WebGL,
    // or to hide what lies behind them.
    protected pending: (() => void) | null = null;
    // Its faces on the screen, with their corners' depths.
    protected hiding: (() => { screen: Vec2[]; depths: number[] }[]) | null =
        null;
    // Undefined until tried, null without WebGL; the mesh it has.
    protected gl: SurfaceGL | null | undefined;
    private loaded: Grid | null = null;
    protected glLook: Omit<
        SurfaceLook,
        "color" | "mesh" | "tint" | "width" | "opacity" | "alpha"
    > | null = null;
    // Their looks, and how many are drawn.
    private looks: string[] = [];
    private drawn = 0;

    // Before it projects again.
    protected reset(): void {
        this.projectionDefined = false;
        this.faces = [];
        this.cells = null;
        this.pending = null;
        this.hiding = null;
        if (this.isVisible && this.gl === undefined)
            this.gl = this.C.vector
                ? null
                : surfaceGL(this.svg, this.dom, this.sequence);
    }

    // The camera, null far away, and what lies behind the floor, z = 0,
    // seen through it.
    protected floorSide(dir: Vec3): {
        eye: Vec3 | null;
        above: boolean;
        behind: ((p: Vec3) => number) | null;
    } {
        const frame = this.C.projectionFrame;
        const eye =
            frame.focal === undefined ? null : vScale(frame.dir!, -frame.focal);
        const above = eye ? eye[2] > 0 : dir[2] < 0;
        return {
            eye,
            above,
            behind: veiled(this, this.C.GRID.floorOccluder)
                ? (p: Vec3) => (above ? -p[2] : p[2])
                : null,
        };
    }

    protected shown(): Face[] {
        this.pending?.();
        this.pending = null;
        return this.faces;
    }

    private indexed(): Map<string, Triangle[]> {
        const cells = new Map<string, Triangle[]>();
        const { width, height } = this.C;
        for (const { screen, depths } of this.hiding?.() ?? [])
            for (let k = 1; k + 1 < screen.length; k++) {
                const triangle: Triangle = [
                    screen[0],
                    screen[k],
                    screen[k + 1],
                    depths[0],
                    depths[k],
                    depths[k + 1],
                ];
                const xs = [screen[0][0], screen[k][0], screen[k + 1][0]];
                const ys = [screen[0][1], screen[k][1], screen[k + 1][1]];
                // Only the window's cells: near the camera, in
                // perspective, a triangle may cover far more.
                for (
                    let u = Math.max(-1, Math.floor(Math.min(...xs) / CELL));
                    u <=
                    Math.min(
                        Math.floor(width / CELL) + 1,
                        Math.floor(Math.max(...xs) / CELL),
                    );
                    u++
                )
                    for (
                        let v = Math.max(
                            -1,
                            Math.floor(Math.min(...ys) / CELL),
                        );
                        v <=
                        Math.min(
                            Math.floor(height / CELL) + 1,
                            Math.floor(Math.max(...ys) / CELL),
                        );
                        v++
                    ) {
                        const key = `${u},${v}`;
                        const cell = cells.get(key);
                        if (cell) cell.push(triangle);
                        else cells.set(key, [triangle]);
                    }
            }
        return cells;
    }

    entryDepth([x, y]: Vec2): number | null {
        let entry: number | null = null;
        this.cells ??= this.indexed();
        for (const [a, b, c, da, db, dc] of this.cells.get(
            `${Math.floor(x / CELL)},${Math.floor(y / CELL)}`,
        ) ?? []) {
            const det =
                (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
            if (!det) continue;
            const l1 =
                ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / det;
            const l2 =
                ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / det;
            const l3 = 1 - l1 - l2;
            if (l1 < 0 || l2 < 0 || l3 < 0) continue;
            const depth = l1 * da + l2 * db + l3 * dc + this.slack;
            if (entry === null || depth < entry) entry = depth;
        }
        return entry;
    }

    render(): void {
        this.dom.stl(
            "display",
            this.isVisible && this.projectionDefined ? "block" : "none",
        );
        if (!this.defined || !this.projectionDefined) {
            this.gl?.show(null);
            return;
        }
        // In WebGL, WebKit wouldn't apply it to the foreignObject.
        this.dom.stl("opacity", this.gl ? 1 : (this.opacity ?? 0));
        const mesh = shade(this.fill_color, 0.45);
        if (this.gl) {
            if (this.loaded !== this.mesh) {
                this.gl.load(triangles(this.mesh!));
                this.loaded = this.mesh;
            }
            const unit = (color: string) => channels(color).map((c) => c / 255);
            this.gl.show({
                ...this.glLook!,
                color: unit(this.fill_color),
                mesh: unit(mesh),
                tint: unit(this.C.GRID.floorShade),
                width: this.size ? this.size / 2 : -1,
                opacity: this.strokeOpacity,
                alpha: this.opacity ?? 0,
            });
            return;
        }
        const meshUnder = throughFloor(
            channels(mesh),
            channels(this.C.GRID.floorShade),
            this.C.GRID.floorOpacity,
        );
        const line = `${mesh} ${this.size} ${this.strokeOpacity}`;
        const dashed = `${meshUnder} ${line}`;
        // Faces in a row of the same color in one path: within the group,
        // drawn as a whole, they hide nothing of each other.
        const draws: [string, string][] = [];
        for (const { screen, color, lines, dashed: under } of this.shown()) {
            const last = draws[draws.length - 1];
            if (last?.[1] === color) last[0] += fanPath(screen);
            else draws.push([fanPath(screen), color]);
            if (under) draws.push([under, dashed]);
            if (lines) draws.push([lines, line]);
        }
        draws.forEach(([d, look], k) => {
            let path = this.paths[k];
            if (!path) {
                path = this.svg
                    .shape("path")
                    .stl("stroke-linejoin", "round")
                    .stl("stroke-linecap", "round");
                this.paths.push(path);
                this.dom.add(path);
            }
            path.att("d", d);
            if (this.looks[k] === look) return;
            this.looks[k] = look;
            if (look === line || look === dashed)
                path.stl("fill", "none")
                    .stl("stroke", look === line ? mesh : meshUnder)
                    .stl("stroke-width", this.size / 2)
                    .stl("stroke-opacity", this.strokeOpacity)
                    .stl(
                        "stroke-dasharray",
                        look === line
                            ? "none"
                            : `${this.size * 2} ${this.size * 2}`,
                    );
            else
                path.stl("fill", look)
                    .stl("stroke", look)
                    .stl("stroke-width", 1)
                    .stl("stroke-opacity", 1)
                    .stl("stroke-dasharray", "none");
        });
        for (const path of this.paths.slice(draws.length, this.drawn))
            path.att("d", "");
        this.drawn = draws.length;
    }

    static createSVG(_this: construction_object): DOMElement {
        Object.assign(_this, {
            paths: [],
            looks: [],
            drawn: 0,
            gl: undefined,
            loaded: null,
        });
        return _this.svg.shape("g").stl("pointer-events", "none");
    }
}

// GeoGebra's surface z = f(x, y), of a function of two variables or of a
// quadric's equation solved for z: drawn within GeoGebra's clipping box,
// its SVG faces farthest first, its grid lines as GeoGebra's mesh.
export class surface_object extends meshed_surface {
    formula: ExpressionFormula;
    // GeoGebra's clipping box size: 0, 1 or 2.
    box: number;
    declare protected mesh: Mesh | null;
    // f's values at the points of the lattice of step `step`.
    private values = new Map<number, number>();
    private step = 0;

    constructor(
        c: construction,
        name: string | null | undefined,
        formula: ExpressionFormula,
        box: number,
    ) {
        super(c, name);
        this.formula = formula;
        this.box = box;
        this.readsView = usesView(formula.node);
        this.addParents(...formula.refs.values());
    }

    dgo(context: DgoContext): [string, unknown] {
        return [
            "Surf",
            [
                dgoFormula(this.formula.source, this.formula.refs, context),
                this.box,
            ],
        ];
    }

    // f(x, y), NaN where it isn't a real number.
    valueAt(x: number, y: number): number {
        const value = evaluateFunction(this.formula, [x, y], () =>
            this.C.formulaView(),
        );
        return (value === null ? null : realPart(value)) ?? NaN;
    }

    // The parameters, sorted, where the line origin + t·ray meets it:
    // exactly when f is at most quadratic along it, else from samples.
    meet(origin: Vec3, ray: Vec3): number[] {
        const h = (t: number) => {
            const [x, y, z] = vAdd(origin, vScale(ray, t));
            return z - this.valueAt(x, y);
        };
        const [m, o, p] = [h(-1), h(0), h(1)];
        const a = (m + p) / 2 - o;
        const b = (p - m) / 2;
        const quadratic = (t: number) => a * t * t + b * t + o;
        if (
            [-2, 2, 3].every(
                (t) =>
                    Math.abs(h(t) - quadratic(t)) <=
                    1e-9 * (1 + Math.abs(h(t))),
            )
        ) {
            if (Math.abs(a) <= 1e-12 * (Math.abs(b) + Math.abs(o)))
                return b ? [-o / b] : [];
            const disc = b * b - 4 * a * o;
            if (disc < 0) return [];
            const root = Math.sqrt(disc);
            return [(-b - root) / (2 * a), (-b + root) / (2 * a)].sort(
                (s, t) => s - t,
            );
        }
        const roots: number[] = [];
        const SPAN = 100;
        const STEPS = 2000;
        let [t0, h0] = [-SPAN, h(-SPAN)];
        for (let k = 1; k <= STEPS; k++) {
            const t1 = -SPAN + (2 * SPAN * k) / STEPS;
            const h1 = h(t1);
            if (h0 === 0) roots.push(t0);
            else if (h0 < 0 !== h1 < 0 && Number.isFinite(h0 + h1)) {
                let [lo, hi, hl] = [t0, t1, h0];
                for (let n = 0; n < 50; n++) {
                    const mid = (lo + hi) / 2;
                    const hm = h(mid);
                    if (hm < 0 === hl < 0) [lo, hl] = [mid, hm];
                    else hi = mid;
                }
                roots.push((lo + hi) / 2);
            }
            [t0, h0] = [t1, h1];
        }
        return roots;
    }

    computeGeometry(): void {
        this.defined = true;
        this.mesh = null;
        this.values.clear();
    }

    // The mesh of the squares of side s from (x0, y0), nx along x and ny
    // along y, halved, worst first, where f, kept within [zlo, zhi], strays
    // from them by more than tol.
    private build(
        x0: number,
        y0: number,
        s: number,
        nx: number,
        ny: number,
        zlo: number,
        zhi: number,
        tol: number,
        budget: number,
    ): Mesh {
        const D = 1 << DEPTH;
        const h = s / D;
        if (h !== this.step) this.values.clear();
        this.step = h;
        const [I0, J0] = [Math.round(x0 / h), Math.round(y0 / h)];
        // The lattice's points by a number: (I0 + i, J0 + j) by i·H + j.
        const H = ny * D + 1;
        const value = (k: number) => {
            const [I, J] = [I0 + Math.floor(k / H), J0 + (k % H)];
            const lattice = I * 4194304 + J;
            let v = this.values.get(lattice);
            if (v === undefined) {
                v = this.valueAt(I * h, J * h);
                this.values.set(lattice, v);
            }
            return v;
        };
        const kept = (i: number, j: number) =>
            Math.min(zhi, Math.max(zlo, value(i * H + j)));
        const error = ({ i, j, n }: Square) => {
            const m = n / 2;
            const [a, b, c, d] = [
                kept(i, j),
                kept(i + n, j),
                kept(i + n, j + n),
                kept(i, j + n),
            ];
            const pairs = [
                [kept(i + m, j + m), (a + b + c + d) / 4],
                [kept(i + m, j), (a + b) / 2],
                [kept(i + n, j + m), (b + c) / 2],
                [kept(i + m, j + n), (c + d) / 2],
                [kept(i, j + m), (d + a) / 2],
            ];
            const defined = [a, b, c, d, ...pairs.map(([v]) => v)].filter(
                Number.isFinite,
            ).length;
            // Refined along its domain's edge.
            if (defined < 9) return defined ? Infinity : 0;
            return Math.max(...pairs.map(([v, w]) => Math.abs(v - w)));
        };
        let level: Square[] = [];
        const grow = (i: number, j: number, n: number): Square | null => {
            if (i >= nx * D || j >= ny * D) return null;
            if (n === D) {
                const square = { i, j, n };
                level.push(square);
                return square;
            }
            const m = n / 2;
            return {
                i,
                j,
                n,
                parts: [
                    grow(i, j, m),
                    grow(i + m, j, m),
                    grow(i + m, j + m, m),
                    grow(i, j + m, m),
                ],
            };
        };
        const tree = grow(
            0,
            0,
            D * 2 ** Math.ceil(Math.log2(Math.max(nx, ny))),
        );
        const leaves: Square[] = [];
        let count = level.length;
        while (level.length) {
            const next: Square[] = [];
            const scored = level
                .map((q) => [q.n > 1 ? error(q) : 0, q] as const)
                .sort((p, q) => q[0] - p[0]);
            for (const [e, square] of scored)
                if (e > tol && count + 3 <= budget) {
                    count += 3;
                    const { i, j, n } = square;
                    const m = n / 2;
                    square.parts = [
                        { i, j, n: m },
                        { i: i + m, j, n: m },
                        { i: i + m, j: j + m, n: m },
                        { i, j: j + m, n: m },
                    ];
                    next.push(...(square.parts as Square[]));
                } else leaves.push(square);
            level = next;
        }
        const corners = new Set<number>();
        for (const { i, j, n } of leaves)
            corners
                .add(i * H + j)
                .add((i + n) * H + j)
                .add((i + n) * H + j + n)
                .add(i * H + j + n);
        const indices = new Map<number, number>();
        const points: Vec3[] = [];
        const point = (k: number) => {
            let index = indices.get(k);
            if (index === undefined) {
                index = points.length;
                indices.set(k, index);
                points.push([
                    x0 + Math.floor(k / H) * h,
                    y0 + (k % H) * h,
                    value(k),
                ]);
            }
            return index;
        };
        const faces: Mesh["faces"] = [];
        for (const square of leaves) {
            const { i, j, n } = square;
            const ring: number[] = [];
            for (const [i1, j1, di, dj] of [
                [i, j, 1, 0],
                [i + n, j, 0, 1],
                [i + n, j + n, -1, 0],
                [i, j + n, 0, -1],
            ])
                for (let t = 0; t < n; t++) {
                    const k = (i1 + di * t) * H + j1 + dj * t;
                    if (!t || corners.has(k)) ring.push(point(k));
                }
            // Along its domain's edge, cut where f stops being defined.
            const cut = ring.flatMap((k, q) => {
                const [p, r] = [points[k], points[ring[(q + 1) % ring.length]]];
                if (vIsFinite(p) === vIsFinite(r))
                    return vIsFinite(p) ? [k] : [];
                let [inner, outer] = vIsFinite(p) ? [p, r] : [r, p];
                for (let t = 0; t < 24; t++) {
                    const [x, y] = [
                        (inner[0] + outer[0]) / 2,
                        (inner[1] + outer[1]) / 2,
                    ];
                    const z = this.valueAt(x, y);
                    if (Number.isFinite(z)) inner = [x, y, z];
                    else outer = [x, y, NaN];
                }
                points.push(inner);
                return vIsFinite(p)
                    ? [k, points.length - 1]
                    : [points.length - 1];
            });
            if (cut.length < 3) continue;
            // Newell's normal.
            let normal: Vec3 = [0, 0, 0];
            cut.forEach((k, q) => {
                normal = vAdd(
                    normal,
                    vCross(points[k], points[cut[(q + 1) % cut.length]]),
                );
            });
            // Its sides on the grid lines, those of the first squares.
            const lines: number[] = [];
            cut.forEach((k, q) => {
                const [p, r] = [points[k], points[cut[(q + 1) % cut.length]]];
                [x0, y0].forEach((origin, axis) => {
                    if (
                        p[axis] === r[axis] &&
                        Number.isInteger((p[axis] - origin) / s)
                    )
                        lines.push(
                            k,
                            cut[(q + 1) % cut.length],
                            axis,
                            +(p[axis] === origin + (axis ? j : i) * h),
                        );
                });
            });
            square.face = faces.length;
            faces.push({ ring: cut, normal: vNormalize(normal), lines });
        }
        return {
            bounds: [x0, x0 + nx * s, y0, y0 + ny * s, zlo, zhi],
            x0,
            y0,
            h,
            tree,
            points,
            faces,
        };
    }

    project(): void {
        this.reset();
        // Hidden, it is only called.
        if (!this.isVisible) return;
        const { C } = this;
        const frame = C.projectionFrame;
        const dir = vNormalize(viewDirection(frame))!;
        const { width, height } = C;
        const center = viewRay([width / 2, height / 2], [0, 0, 0], frame);
        if (!center) return;
        const cz = center[0][2];
        // Over the floor, and as high as GeoGebra's clipping box: the box
        // of the window's width and height, as deep as wide, reduced by
        // its size, turned with the view.
        const [right, up] = C.screenPlaneBasis;
        const unit = Math.abs(frame.unit[0]);
        const scale = BOX[this.box] / 2 / unit;
        const [w, h] = [width * scale, height * scale];
        const rz =
            Math.abs(right[2]) * w +
            Math.abs(up[2]) * h +
            Math.abs(dir[2]) * Math.max(w, h);
        const n = C.GRID.floorExtent;
        // Its mesh on squares of a power of 2, from multiples of it, as
        // high again above and below: kept while the view turns and zooms,
        // as long as it holds the box.
        const s = 2 ** Math.ceil(Math.log2((2 * n) / BASE));
        const box = [-n, n, -n, n, cz - rz, cz + rz];
        const mesh = this.mesh;
        const budget = this.gl ? GL_BUDGET : BUDGET;
        if (
            !mesh ||
            mesh.faces.length > budget ||
            mesh.h !== s / (1 << DEPTH) ||
            box.some((b, k) =>
                k % 2 ? b > mesh.bounds[k] : b < mesh.bounds[k],
            )
        ) {
            const i0 = Math.floor(-n / s);
            this.mesh = this.build(
                i0 * s,
                i0 * s,
                s,
                Math.ceil(n / s) - i0,
                Math.ceil(n / s) - i0,
                Math.floor((box[4] - rz) / s) * s,
                Math.ceil((box[5] + rz) / s) * s,
                2 * n * TOLERANCE,
                budget,
            );
        }
        this.slack = s / 8;
        const near =
            frame.focal === undefined ? -Infinity : -NEAR * frame.focal;
        const sides: ((p: Vec3) => number)[] = [
            (p) => p[0] + n,
            (p) => n - p[0],
            (p) => p[1] + n,
            (p) => n - p[1],
            (p) => p[2] - cz + rz,
            (p) => cz + rz - p[2],
            // In perspective, only what lies in front of the camera.
            (p) => vDot(p, dir) - near,
        ];
        const { points } = this.mesh!;
        // The sides of the box each point is out of, by bit.
        const out = points.map((p) =>
            sides.reduce((bits, side, k) => bits | (+(side(p) < 0) << k), 0),
        );
        const screens = points.map((p, k) =>
            out[k] ? ([NaN, NaN] as Vec2) : C.pt3D(p),
        );
        this.outline = convexHull(screens.filter((_, k) => !out[k]));
        this.projectionDefined = this.outline.length > 0;
        const { eye, above, behind } = this.floorSide(dir);
        this.glLook = {
            frame,
            size: [width, height],
            lo: [-n, -n, cz - rz],
            hi: [n, n, cz + rz],
            veil: behind ? C.GRID.floorOpacity : 0,
            above: above ? 1 : -1,
            grid: [s, s],
        };
        this.pending = () =>
            this.svgFaces(out, screens, sides, behind, (axis, at) =>
                eye ? eye[axis] < at : dir[axis] > 0,
            );
        this.hiding = () => {
            const depths = points.map((p) => vDot(p, dir));
            return this.mesh!.faces.flatMap(({ ring }) => {
                if (ring.reduce((bits, k) => bits & out[k], 127)) return [];
                if (ring.every((k) => !out[k]))
                    return [
                        {
                            screen: ring.map((k) => screens[k]),
                            depths: ring.map((k) => depths[k]),
                        },
                    ];
                const polygon = sides.reduce(
                    (polygon, side) => clip(polygon, side),
                    ring.map((k) => points[k]),
                );
                return polygon.length < 3
                    ? []
                    : [
                          {
                              screen: polygon.map((p) => C.pt3D(p)),
                              depths: polygon.map((p) => vDot(p, dir)),
                          },
                      ];
            });
        };
    }

    // Its faces from the farthest, cut by the box and the floor.
    private svgFaces(
        out: number[],
        screens: Vec2[],
        sides: ((p: Vec3) => number)[],
        behind: ((p: Vec3) => number) | null,
        far: (axis: number, at: number) => boolean,
    ): void {
        const { C } = this;
        const { x0, y0, h: step, tree, points, faces } = this.mesh!;
        // Its faces from the farthest: of a surface z = f(x, y), a view ray
        // meets the half of a square farther from the camera, along x or y,
        // after the nearer.
        const order: number[] = [];
        const visit = (square: Square | null | undefined) => {
            if (!square) return;
            const { i, j, n, parts, face } = square;
            if (!parts) {
                if (face !== undefined) order.push(face);
            } else {
                const u = far(0, x0 + (i + n / 2) * step);
                const v = far(1, y0 + (j + n / 2) * step);
                const part = (u: boolean, v: boolean) =>
                    parts[u ? (v ? 2 : 1) : v ? 3 : 0];
                visit(part(u, v));
                visit(part(!u, v));
                visit(part(u, !v));
                visit(part(!u, !v));
            }
            // The end of a first square.
            if (n === 1 << DEPTH) order.push(-1);
        };
        visit(tree);
        const under = points.map((p) => !!behind && behind(p) > 0);
        const tint = channels(C.GRID.floorShade);
        const fill = channels(this.fill_color);
        const colors = new Map<number, string>();
        const corners: Vec2[] = [];
        // A grid line along two faces, with the nearer's first square, in
        // one path after its faces: it may only show through a fold of it.
        const paths = ["", ""];
        const add = (low: boolean, [a, b]: Vec2[]) => {
            if (vIsFinite(a) && vIsFinite(b))
                paths[+low] += `M${a[0]} ${a[1]}L${b[0]} ${b[1]}`;
        };
        for (const k of order) {
            if (k < 0) {
                const last = this.faces[this.faces.length - 1];
                if (last) {
                    last.lines += paths[0];
                    last.dashed += paths[1];
                }
                paths.fill("");
                continue;
            }
            const { ring, normal, lines } = faces[k];
            if (ring.reduce((bits, k) => bits & out[k], 127)) continue;
            const light = Math.round((normal ? lighting(C, normal) : 1) * 64);
            const low = ring.filter((k) => under[k]).length;
            const polygon = ring.map((k) => points[k]);
            const inside = ring.every((k) => !out[k]);
            for (const [piece, below] of low % ring.length
                ? ([
                      [clipHalfSpace(polygon, (p) => -behind!(p)), false],
                      [clipHalfSpace(polygon, behind!), true],
                  ] as const)
                : ([[null, low > 0]] as const)) {
                let screen: Vec2[];
                if (!piece && inside) screen = ring.map((k) => screens[k]);
                else {
                    const clipped = inside
                        ? piece!
                        : sides.reduce(
                              (polygon, side) => clip(polygon, side),
                              piece ?? polygon,
                          );
                    if (clipped.length < 3) continue;
                    screen = clipped.map((p) => C.pt3D(p));
                }
                if (!screen.every(vIsFinite)) continue;
                const key = below ? -light - 1 : light;
                let color = colors.get(key);
                if (!color) {
                    color = below
                        ? throughFloor(
                              fill.map((c) => (c * light) / 64),
                              tint,
                              C.GRID.floorOpacity,
                          )
                        : shade(this.fill_color, light / 64);
                    colors.set(key, color);
                }
                this.faces.push({
                    screen,
                    color,
                    lines: "",
                    dashed: "",
                });
                if (!inside) corners.push(...screen);
            }
            for (let q = 0; this.size && q < lines.length; q += 4) {
                const [a, b, axis, beyond] = lines.slice(q, q + 4);
                if (out[a] & out[b] || far(axis, points[a][axis]) === !!beyond)
                    continue;
                const ends =
                    out[a] | out[b]
                        ? clipSegment(points[a], points[b], sides)
                        : [points[a], points[b]];
                if (!ends) continue;
                const [p, r] = ends;
                const [sp, sr] = behind ? [behind(p), behind(r)] : [0, 0];
                if (sp > 0 !== sr > 0) {
                    const m = vAdd(p, vScale(vSub(r, p), sp / (sp - sr)));
                    add(sp > 0, [C.pt3D(p), C.pt3D(m)]);
                    add(sr > 0, [C.pt3D(m), C.pt3D(r)]);
                } else
                    add(
                        sp > 0,
                        out[a] | out[b]
                            ? ends.map((p) => C.pt3D(p))
                            : [screens[a], screens[b]],
                    );
            }
        }
        if (corners.length)
            this.outline = convexHull([...this.outline, ...corners]);
    }
}

export function createSurface(
    c: construction,
    name: string | null | undefined,
    formula: ExpressionFormula,
    box: number,
): surface_object {
    return c.add(new surface_object(c, name, formula, box));
}
