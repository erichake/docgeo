import type { construction } from "../construction";
import { realPart, usesView } from "../import/dgp_formula";
import { NEAR, viewDirection } from "../projection";
import {
    vAdd,
    vCross,
    vDot,
    vIsFinite,
    vNorm,
    vNormalize,
    vScale,
    vSub,
    type Vec2,
    type Vec3,
} from "../vec";
import { dgoFormula, type DgoContext } from "./construction_object";
import type { CurveBound } from "./curve_object";
import { evaluateFunction, type ExpressionFormula } from "./expression_object";
import { channels, lighting, shade } from "./polygon_object";
import { convexHull } from "./sphere_object";
import { meshed_surface, throughFloor, type Grid } from "./surface_object";

// Its grid lines along each parameter, and the cells between two, by the
// graphics card and in SVG.
const LINES = 10;
const CELLS = [10, 4];

// GeoGebra's surface (u, v) ↦ (x(u, v), y(u, v), z(u, v)), u and v from a
// bound to another: its mesh regular in u and v, its faces in SVG farthest
// first.
export class parametric_surface_object extends meshed_surface {
    formula: ExpressionFormula;
    // Of u, then of v: numbers, or formulas computed with the geometry.
    bounds: CurveBound[];
    private range: number[] = [];
    // A coarse mesh where a line is first looked for, and the last line
    // met, with its roots.
    private coarse: Grid | null = null;
    private met: { key: string; roots: number[] } | null = null;

    constructor(
        c: construction,
        name: string | null | undefined,
        formula: ExpressionFormula,
        bounds: CurveBound[],
    ) {
        super(c, name);
        this.formula = formula;
        this.bounds = bounds;
        this.readsView = usesView(formula.node);
        this.addParents(
            ...[formula, ...bounds].flatMap((value) =>
                typeof value === "object" && value
                    ? [...value.refs.values()]
                    : [],
            ),
        );
    }

    dgo(context: DgoContext): [string, unknown] {
        const { variables } = this.formula;
        return [
            "PSurf",
            [
                ...[this.formula, ...this.bounds].map((value) =>
                    typeof value === "object" && value
                        ? dgoFormula(value.source, value.refs, context)
                        : value,
                ),
                ...(variables.join() === "u,v" ? [] : variables),
            ],
        ];
    }

    computeGeometry(): void {
        const view = () => this.C.formulaView();
        this.range = this.bounds.map((bound) =>
            typeof bound === "object" && bound
                ? (realPart(evaluateFunction(bound, [], view)) ?? NaN)
                : (bound ?? NaN),
        );
        const [a, b, c, d] = this.range;
        this.defined = this.range.every(Number.isFinite) && a !== b && c !== d;
        this.mesh = this.coarse = this.met = null;
    }

    // Its point of parameters u and v, null where undefined.
    at(u: number, v: number): Vec3 | null {
        const value = evaluateFunction(this.formula, [u, v], () =>
            this.C.formulaView(),
        );
        if (typeof value !== "object" || !value) return null;
        const point: Vec3 =
            value.length === 3 ? value : [value[0], value[1], 0];
        return vIsFinite(point) ? point : null;
    }

    // Its point of parameters (u, v), null outside its bounds.
    pointAt([u, v]: readonly [number, number]): Vec3 | null {
        return this.clamp([u, v]).every((t, k) => t === [u, v][k])
            ? this.at(u, v)
            : null;
    }

    private clamp(uv: readonly number[]): [number, number] {
        const [a, b, c, d] = this.range;
        return [
            [a, b],
            [c, d],
        ].map(([p, q], k) =>
            Math.min(Math.max(uv[k], Math.min(p, q)), Math.max(p, q)),
        ) as [number, number];
    }

    // The parameters of its point nearest to `target`: the nearest of a
    // grid's, then closer.
    alphaOf(target: Vec3): [number, number] | null {
        const [a, b, c, d] = this.range;
        let best: [number, number] | null = null;
        let gap = Infinity;
        for (let i = 0; i <= 40; i++)
            for (let j = 0; j <= 40; j++) {
                const uv: [number, number] = [
                    a + ((b - a) * i) / 40,
                    c + ((d - c) * j) / 40,
                ];
                const point = this.at(...uv);
                const g = point ? vNorm(vSub(point, target)) : Infinity;
                if (g < gap) [best, gap] = [uv, g];
            }
        return best && this.refine(best, (p) => vSub(p, target));
    }

    // From (u, v), the parameters of its point seen nearest to `screen`:
    // dragged, the point stays on the sheet it is on, and along its edges.
    alphaAtScreen(
        screen: Vec2,
        from: readonly [number, number],
    ): [number, number] {
        return this.refine(from, (p) => vSub(this.C.pt3D(p), screen));
    }

    // Closer to where `residual` vanishes, within its bounds
    // (Levenberg–Marquardt).
    private refine(
        start: readonly [number, number],
        residual: (point: Vec3) => readonly number[],
    ): [number, number] {
        const [a, b, c, d] = this.range;
        const cost = (uv: number[]) => {
            const point = this.at(uv[0], uv[1]);
            return point && residual(point);
        };
        const dot = (p: readonly number[], q: readonly number[]) =>
            p.reduce((sum, x, k) => sum + x * q[k], 0);
        let uv = this.clamp(start);
        let r = cost(uv);
        const h = [(b - a) * 1e-6, (d - c) * 1e-6];
        for (let n = 0; r && n < 30; n++) {
            const [ju, jv] = [0, 1].map((k) => {
                const moved = cost(uv.map((t, q) => (q === k ? t + h[k] : t)));
                return moved && moved.map((x, i) => (x - r![i]) / h[k]);
            });
            if (!ju || !jv) break;
            const [A, B, C] = [dot(ju, ju), dot(ju, jv), dot(jv, jv)];
            const [gu, gv] = [dot(ju, r), dot(jv, r)];
            const [p, q] = [A + 1e-9 * (A + C), C + 1e-9 * (A + C)];
            const det = p * q - B * B;
            if (!(det > 0)) break;
            const step = [(B * gv - q * gu) / det, (B * gu - p * gv) / det];
            let t = 1;
            for (; t > 1e-3; t /= 2) {
                const next = this.clamp(uv.map((x, k) => x + t * step[k]));
                const rn = cost(next);
                if (rn && dot(rn, rn) < dot(r, r)) {
                    [uv, r] = [next, rn];
                    break;
                }
            }
            if (t <= 1e-3) break;
        }
        return uv;
    }

    // The parameters, sorted, where the line origin + t·ray meets it: where
    // it crosses its coarse mesh, then closer by Newton's method on u, v
    // and t.
    meet(origin: Vec3, ray: Vec3): number[] {
        const key = [...origin, ...ray].join();
        if (this.met?.key === key) return this.met.roots;
        const { points, params, faces } = (this.coarse ??= this.build(48, 48));
        const [a, , c] = this.range;
        const roots: number[] = [];
        for (const { ring } of faces)
            for (const [p, q, r] of ring.length
                ? [
                      [ring[0], ring[1], ring[2]],
                      [ring[0], ring[2], ring[3]],
                  ]
                : []) {
                // Möller–Trumbore, along the whole line.
                const e1 = vSub(points[q], points[p]);
                const e2 = vSub(points[r], points[p]);
                const h = vCross(ray, e2);
                const det = vDot(e1, h);
                if (!det) continue;
                const s = vSub(origin, points[p]);
                const l1 = vDot(s, h) / det;
                const k = vCross(s, e1);
                const l2 = vDot(ray, k) / det;
                if (l1 < 0 || l2 < 0 || l1 + l2 > 1) continue;
                const t = vDot(e2, k) / det;
                const [u, v] = [0, 1].map(
                    (axis) =>
                        [a, c][axis] +
                        params![p][axis] +
                        l1 * (params![q][axis] - params![p][axis]) +
                        l2 * (params![r][axis] - params![p][axis]),
                );
                const root = this.newton(origin, ray, u, v, t);
                if (root !== null) roots.push(root);
            }
        roots.sort((s, t) => s - t);
        const scale = 1e-7 * (1 + Math.max(...roots.map(Math.abs), 0));
        const distinct = roots.filter((t, k) => !k || t - roots[k - 1] > scale);
        this.met = { key, roots: distinct };
        return distinct;
    }

    // Where S(u, v) = origin + t·ray, from there, within its bounds.
    private newton(
        origin: Vec3,
        ray: Vec3,
        u: number,
        v: number,
        t: number,
    ): number | null {
        const [a, b, c, d] = this.range;
        const h = [(b - a) * 1e-7, (d - c) * 1e-7];
        for (let n = 0; n < 12; n++) {
            const point = this.at(u, v);
            const pu = this.at(u + h[0], v);
            const pv = this.at(u, v + h[1]);
            if (!point || !pu || !pv) return null;
            const f = vSub(point, vAdd(origin, vScale(ray, t)));
            if (vNorm(f) <= 1e-10 * (1 + vNorm(point))) {
                const [lo, hi] = this.clamp([u, v]);
                return lo === u && hi === v ? t : null;
            }
            // Cramer's rule on the columns Su, Sv and −ray.
            const su = vScale(vSub(pu, point), 1 / h[0]);
            const sv = vScale(vSub(pv, point), 1 / h[1]);
            const minus = vScale(ray, -1);
            const det = vDot(su, vCross(sv, minus));
            if (!det) return null;
            u -= vDot(f, vCross(sv, minus)) / det;
            v -= vDot(su, vCross(f, minus)) / det;
            t -= vDot(su, vCross(sv, f)) / det;
        }
        return null;
    }

    // Its cells, n by n, between grid lines every `every`: each face's
    // sides on them, with the cell on their other side, -1 if none.
    private build(n: number, every: number): Grid {
        const [a, b, c, d] = this.range;
        const points: Vec3[] = [];
        const params: Vec2[] = [];
        for (let i = 0; i <= n; i++)
            for (let j = 0; j <= n; j++) {
                const [s, t] = [i / n, j / n];
                points.push(
                    this.at(a + s * (b - a), c + t * (d - c)) ?? [
                        NaN,
                        NaN,
                        NaN,
                    ],
                );
                params.push([s * (b - a), t * (d - c)]);
            }
        const corner = (i: number, j: number) => i * (n + 1) + j;
        const cell = (i: number, j: number) =>
            i < 0 || j < 0 || i >= n || j >= n ? -1 : i * n + j;
        const faces: Grid["faces"] = [];
        for (let i = 0; i < n; i++)
            for (let j = 0; j < n; j++) {
                const ring = [
                    corner(i, j),
                    corner(i + 1, j),
                    corner(i + 1, j + 1),
                    corner(i, j + 1),
                ];
                let normal: Vec3 = [0, 0, 0];
                ring.forEach((k, q) => {
                    normal = vAdd(
                        normal,
                        vCross(points[k], points[ring[(q + 1) % 4]]),
                    );
                });
                const lines: number[] = [];
                // Along u, at v's lines, then along v, at u's.
                for (const [line, p, q, other] of [
                    [j, ring[0], ring[1], cell(i, j - 1)],
                    [j + 1, ring[3], ring[2], cell(i, j + 1)],
                    [i, ring[0], ring[3], cell(i - 1, j)],
                    [i + 1, ring[1], ring[2], cell(i + 1, j)],
                ])
                    if (line % every === 0) lines.push(p, q, other);
                faces.push({
                    ring: ring.every((k) => vIsFinite(points[k])) ? ring : [],
                    normal: vNormalize(normal),
                    lines,
                });
            }
        return { points, params, faces };
    }

    project(): void {
        this.reset();
        if (!this.isVisible || !this.defined) return;
        const { C } = this;
        const cells = CELLS[this.gl ? 0 : 1];
        this.mesh ??= this.build(LINES * cells, cells);
        const { points, faces } = this.mesh;
        const frame = C.projectionFrame;
        const dir = vNormalize(viewDirection(frame))!;
        // In perspective, only what lies in front of the camera.
        const near =
            frame.focal === undefined ? -Infinity : -NEAR * frame.focal;
        const depths = points.map((p) => vDot(p, dir));
        const screens = points.map((p, k) =>
            depths[k] > near ? C.pt3D(p) : ([NaN, NaN] as Vec2),
        );
        const shown = faces.flatMap(({ ring }, k) =>
            ring.length && ring.every((q) => vIsFinite(screens[q])) ? [k] : [],
        );
        this.outline = convexHull(screens.filter(vIsFinite));
        this.projectionDefined = this.outline.length > 0;
        const defined = points.filter(vIsFinite);
        const [lo, hi] = [Math.min, Math.max].map(
            (f) =>
                [0, 1, 2].map((k) =>
                    f(...defined.map((p) => p[k])),
                ) as unknown as Vec3,
        );
        // Not to lose its edges by rounding.
        const margin = 1e-3 * Math.max(...hi.map((h, k) => h - lo[k]), 1);
        const { behind, above } = this.floorSide(dir);
        const [a, b, c, d] = this.range;
        this.glLook = {
            frame,
            size: [C.width, C.height],
            lo: lo.map((l) => l - margin) as unknown as Vec3,
            hi: hi.map((h) => h + margin) as unknown as Vec3,
            veil: behind ? C.GRID.floorOpacity : 0,
            above: above ? 1 : -1,
            grid: [(b - a) / LINES, (d - c) / LINES],
        };
        // As deep as a point on it may lie behind its mesh: twice the most
        // its points stray from the middles of their neighbours'.
        const n = LINES * cells;
        let bend = 0;
        for (let i = 1; i < n; i++)
            for (let j = 1; j < n; j++) {
                const k = i * (n + 1) + j;
                const stray = [n + 1, 1].reduce(
                    (sum, step) =>
                        sum +
                        vNorm(
                            vSub(
                                vAdd(points[k - step], points[k + step]),
                                vScale(points[k], 2),
                            ),
                        ) /
                            8,
                    0,
                );
                if (stray > bend) bend = stray;
            }
        this.slack = 2 * bend;
        const screen = (k: number) => faces[k].ring.map((q) => screens[q]);
        this.hiding = () =>
            shown.map((k) => ({
                screen: screen(k),
                depths: faces[k].ring.map((q) => depths[q]),
            }));
        this.pending = () => {
            const mean = (k: number) =>
                faces[k].ring.reduce((sum, q) => sum + depths[q], 0);
            const order = [...shown].sort((p, q) => mean(q) - mean(p));
            const rank = new Map(order.map((k, r) => [k, r]));
            const fill = channels(this.fill_color);
            const tint = channels(C.GRID.floorShade);
            const below = (p: Vec3) => !!behind && behind(p) > 0;
            for (const k of order) {
                const { ring, normal, lines } = faces[k];
                const light = normal ? lighting(C, normal) : 1;
                const face = {
                    screen: screen(k),
                    color: ring.some((q) => below(points[q]))
                        ? throughFloor(
                              fill.map((c) => c * light),
                              tint,
                              C.GRID.floorOpacity,
                          )
                        : shade(this.fill_color, light),
                    lines: "",
                    dashed: "",
                };
                // A side on a grid line, drawn by the nearer of its cells.
                for (let q = 0; this.size && q < lines.length; q += 3) {
                    const [p, r, other] = lines.slice(q, q + 3);
                    if ((rank.get(other) ?? -1) > rank.get(k)!) continue;
                    const path = `M${screens[p][0]} ${screens[p][1]}L${screens[r][0]} ${screens[r][1]}`;
                    if (below(points[p]) || below(points[r]))
                        face.dashed += path;
                    else face.lines += path;
                }
                this.faces.push(face);
            }
        };
    }
}

export function createParametricSurface(
    c: construction,
    name: string | null | undefined,
    formula: ExpressionFormula,
    bounds: CurveBound[],
): parametric_surface_object {
    return c.add(new parametric_surface_object(c, name, formula, bounds));
}
