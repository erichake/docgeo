import type { construction } from "../construction";
import type { DOMElement } from "../dom";
import {
    formulaIdentifiers,
    parseFormula,
    realPart,
    type FormulaNode,
    type FormulaValue,
    type FormulaView,
} from "../import/dgp_formula";
import {
    GEOMETRY_EPSILON,
    vIsFinite,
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
import {
    callFunction,
    evaluateFunction,
    type ExpressionFormula,
} from "./expression_object";

const SAMPLES_MIN = 2;
const SAMPLES_MAX = 2000;
// Screen gap (px) below which two samples are joined without looking closer,
// and bisection depth after which a gap that still hasn't closed is a jump.
const CONTINUITY_GAP = 1;
const JUMP_DEPTH = 20;
// Bisections between two neighbouring samples, at most: a jump takes about
// 40, and a curve that takes more is too wild to tell.
const BISECTIONS = 128;

// A bound of x: a number, none, or a formula of other objects (DGPad's
// "a*c/d").
export type CurveBound = number | null | ExpressionFormula;

// Whether m is on the segment [pq], away from its ends.
function between(p: Vec2, m: Vec2, q: Vec2): boolean {
    const [dx, dy] = vSub(q, p);
    const [mx, my] = vSub(m, p);
    const length = Math.hypot(dx, dy);
    const along = (dx * mx + dy * my) / length;
    return (
        Math.abs(dx * my - dy * mx) <= (length * CONTINUITY_GAP) / 2 &&
        Math.abs(along - length / 2) <= 0.4 * length
    );
}

// A formula typed in an input box, in GeoGebra's notation ("x²", "ln(x)",
// "e^x", "f(x) = …"), of x and of objects built before the curve, so that
// the figure keeps its order.
export function typedFormula(
    curve: curve_object,
    typed: string,
): ExpressionFormula | null {
    const named = (name: string) => {
        const object = curve.C.getObj(name);
        return object && object.sequence < curve.sequence ? object : undefined;
    };
    const source = typed
        .replace(/^\s*(?:y|[^=()]+\(\s*x\s*\))\s*=/, "")
        .replace(/²/g, "^2")
        .replace(/³/g, "^3")
        .replace(/\bln\b/g, "log")
        .replace(/\bpi\b/g, "π")
        .replace(/\be\b/g, (e) => (named(e) ? e : "exp(1)"))
        .trim();
    let node: FormulaNode;
    try {
        node = parseFormula(source);
    } catch {
        return null;
    }
    const refs = new Map<string, construction_object>();
    for (const name of formulaIdentifiers(node)) {
        if (name === "x") continue;
        const object = named(name);
        if (!object) return null;
        refs.set(name, object);
    }
    return { node, source, variables: ["x"], refs, vec3: curve.formula.vec3 };
}

// A curve plotted from a formula of one variable, its parameter, sampled when
// projected, as its samples depend on the view (panning/zooming only marks
// projection dirty, see construction.ts). Unlike a locus, its points are
// computed where they are asked for.
export abstract class plotted_object extends construction_object {
    formula: ExpressionFormula;
    // The bounds' values, computed with the geometry for formulas.
    min: number | null;
    max: number | null;
    bounds: [CurveBound, CurveBound];
    screenPoints: (Vec2 | null)[] = [];
    // The parameters of screenPoints.
    protected params: number[] = [];
    // Whether the curve is continuous between screenPoints[i] and [i + 1].
    private links: boolean[] = [];
    private bisections = 0;
    private path!: DOMElement;
    private area!: DOMElement;
    private hitArea!: DOMElement;

    constructor(
        c: construction,
        name: string | null | undefined,
        formula: ExpressionFormula,
        min: CurveBound,
        max: CurveBound,
    ) {
        super(c, name, "curve");
        this.familytype = "curve";
        this.formula = formula;
        this.bounds = [min, max];
        [this.min, this.max] = this.bounds.map((bound) =>
            typeof bound === "object" && bound ? NaN : bound,
        );
        this.link();
    }

    protected link(): void {
        this.addParents(
            ...[this.formula, ...this.bounds].flatMap((value) =>
                typeof value === "object" && value
                    ? [...value.refs.values()]
                    : [],
            ),
        );
    }

    protected parameters(context: DgoContext): unknown[] {
        return [this.formula, ...this.bounds].map((value) =>
            typeof value === "object" && value
                ? dgoFormula(value.source, value.refs, context)
                : value,
        );
    }

    // The parameters currently sampled, also by a locus whose driver point is
    // on this curve.
    abstract domain(): [number, number];

    // The number of samples, but for those added where it bends or jumps.
    protected abstract count(): number;

    // The vector of the formula's value, u along the parameter's axis.
    protected abstract vector(
        u: number,
        value: FormulaValue | null,
    ): Vec3 | null;

    // The parameter of its point nearest to `target`.
    abstract alphaOf(target: Vec3): number | null;

    private readonly window = (): FormulaView => this.C.formulaView();

    computeGeometry(): void {
        [this.min, this.max] = this.bounds.map((bound) =>
            typeof bound === "object" && bound
                ? (realPart(evaluateFunction(bound, [], this.window)) ?? NaN)
                : bound,
        );
    }

    // Its point of parameter t, its bounds apart.
    at(t: number, view = this.window): Vec3 | null {
        return this.vector(t, evaluateFunction(this.formula, [t], view));
    }

    // The exact point of parameter t (not interpolated from a sample), or
    // null outside its bounds or where the formula is undefined.
    pointAt(t: number): Vec3 | null {
        if (this.min !== null && t < this.min) return null;
        if (this.max !== null && t > this.max) return null;
        return this.at(t);
    }

    // Its point of parameter t and its velocity there.
    tangentAt(t: number): [Vec3, Vec3] | null {
        const point = this.pointAt(t);
        if (!point) return null;
        const exact = this.vector(
            1,
            callFunction(new Map([["f", this]]), "f", [t], this.window, ["'"]),
        );
        if (exact) return [point, exact];
        const h = 1e-6 * Math.max(1, Math.abs(t));
        const after = this.at(t + h);
        const before = this.at(t - h);
        return after && before
            ? [point, vScale(vSub(after, before), 1 / (2 * h))]
            : null;
    }

    project(): void {
        const [lo, hi] = this.domain();
        const formulaView = this.C.formulaView();
        const view = () => formulaView;
        const count = this.count();
        const step = (hi - lo) / (count - 1);
        const params =
            hi > lo
                ? Array.from({ length: count }, (_, i) =>
                      i < count - 1 ? lo + i * step : hi,
                  )
                : [];
        const samples = params.map((t) => this.screenAt(t, view));
        this.params = params.slice(0, 1);
        this.screenPoints = samples.slice(0, 1);
        this.links = [];
        for (let i = 1; i < samples.length; i++) {
            const [before, start, end, after] = [-2, -1, 0, 1].map(
                (k) => samples[i + k],
            );
            // A step that its neighbours' average predicts is smooth: no need
            // to evaluate the formula any further.
            if (
                before &&
                start &&
                end &&
                after &&
                Math.hypot(
                    end[0] - start[0] - (after[0] - before[0]) / 3,
                    end[1] - start[1] - (after[1] - before[1]) / 3,
                ) <=
                    CONTINUITY_GAP / 2
            )
                this.push(params[i], end, true);
            else {
                this.bisections = BISECTIONS;
                this.join(
                    params[i - 1],
                    start,
                    params[i],
                    end,
                    view,
                    JUMP_DEPTH,
                );
            }
        }
    }

    // Nearest parameter, in screen space, to a pointer position — PointOn's
    // dragging counterpart to pointAt, searched over the samples built by the
    // last project().
    alphaAtScreen(target: Vec2): number | null {
        let bestAlpha: number | null = null;
        let bestDistance = Infinity;
        for (let index = 0; index < this.screenPoints.length - 1; index++) {
            if (!this.isConnected(index)) continue;
            const start = this.screenPoints[index]!;
            const end = this.screenPoints[index + 1]!;
            const direction: Vec2 = [end[0] - start[0], end[1] - start[1]];
            const lengthSquared =
                direction[0] * direction[0] + direction[1] * direction[1];
            if (lengthSquared <= GEOMETRY_EPSILON) continue;
            const fraction = Math.max(
                0,
                Math.min(
                    1,
                    ((target[0] - start[0]) * direction[0] +
                        (target[1] - start[1]) * direction[1]) /
                        lengthSquared,
                ),
            );
            const candidate: Vec2 = [
                start[0] + fraction * direction[0],
                start[1] + fraction * direction[1],
            ];
            const distance = Math.hypot(
                target[0] - candidate[0],
                target[1] - candidate[1],
            );
            if (distance >= bestDistance) continue;
            bestDistance = distance;
            const from = this.params[index];
            bestAlpha = from + fraction * (this.params[index + 1] - from);
        }
        if (bestAlpha !== null) return bestAlpha;
        this.screenPoints.forEach((point, index) => {
            if (!point) return;
            const distance = Math.hypot(
                target[0] - point[0],
                target[1] - point[1],
            );
            if (distance >= bestDistance) return;
            bestDistance = distance;
            bestAlpha = this.params[index];
        });
        return bestAlpha;
    }

    // Nearest point on the curve to a math-space point — the magnetism
    // ("mg" style) counterpart of alphaAtScreen, used while dragging a free
    // point instead of a point already constrained to this curve.
    nearestPoint(target: Vec3): Vec3 | null {
        const screen = this.C.pt3D(target);
        if (!vIsFinite(screen)) return null;
        const t = this.alphaAtScreen(screen);
        return t === null ? null : this.pointAt(t);
    }

    private screenAt(t: number, view: () => FormulaView): Vec2 | null {
        const point = this.at(t, view);
        const screen = point && this.C.pt3D(point);
        return screen && vIsFinite(screen) ? screen : null;
    }

    private push(t: number, point: Vec2 | null, linked: boolean): void {
        this.params.push(t);
        this.screenPoints.push(point);
        this.links.push(linked);
    }

    // Samples added between two until it is straight from one to the next.
    // Unlike DGPad, which joins every pair of samples, a jump (floor, an
    // asymptote…) isn't drawn as a segment: between two distant samples, a
    // continuous curve, however steep, soon looks straight once bisected,
    // whereas a jump keeps its whole gap in one half at any depth.
    private join(
        t0: number,
        p0: Vec2 | null,
        t1: number,
        p1: Vec2 | null,
        view: () => FormulaView,
        depth: number,
    ): void {
        const both = p0 && p1;
        if (both && Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) <= CONTINUITY_GAP)
            return this.push(t1, p1, true);
        const side = both && this.side(p0);
        if (side && side === this.side(p1)) return this.push(t1, p1, true);
        if (depth === 0 || (!p0 && !p1)) return this.push(t1, p1, false);
        if (this.bisections-- <= 0) return this.push(t1, p1, !!both);
        const tm = (t0 + t1) / 2;
        const pm = this.screenAt(tm, view);
        if (both && pm && between(p0, pm, p1)) return this.push(t1, p1, true);
        this.join(t0, p0, tm, pm, view, depth - 1);
        this.join(tm, pm, t1, p1, view, depth - 1);
    }

    // The side of the window it is far from it on, if any.
    private side([x, y]: Vec2): number {
        const { width, height } = this.C;
        const far = width + height;
        return x < -far
            ? 1
            : x > width + far
              ? 2
              : y < -far
                ? 3
                : y > height + far
                  ? 4
                  : 0;
    }

    private isConnected(index: number): boolean {
        return this.links[index];
    }

    // GeoGebra's DrawParametricCurve: at its first point in the window,
    // kept inside it.
    nameAt(): Vec2 | null {
        const at = this.screenPoints.find(
            (point) =>
                point &&
                point[0] >= 0 &&
                point[0] <= this.C.width &&
                point[1] >= 0 &&
                point[1] <= this.C.height,
        );
        return at ? [Math.max(at[0], 3), Math.max(at[1], this.fontSize)] : null;
    }

    // A moved name keeps its place from the curve's point of parameter t
    // nearest to it, in pixels.
    anchoredName([t, dx, dy]: number[]): Vec2 | null {
        const point = this.pointAt(t);
        if (!point) return null;
        const [sx, sy] = this.C.pt3D(point);
        return [sx + dx, sy + dy];
    }

    anchorName(at: Vec2): number[] {
        const t = this.alphaAtScreen(at)!;
        const [sx, sy] = this.C.pt3D(this.pointAt(t)!);
        return [t, at[0] - sx, at[1] - sy];
    }

    render(): void {
        this.dom.stl("display", this.isVisible ? "block" : "none");
        if (!this.isVisible) return;
        const pieces: number[][] = [];
        this.screenPoints.forEach((point, index) => {
            if (!point) return;
            if (this.screenPoints[index - 1] && this.isConnected(index - 1))
                pieces.at(-1)!.push(index);
            else pieces.push([index]);
        });
        const lines = pieces.map((piece) =>
            piece
                .map((i, k) => {
                    const [x, y] = this.screenPoints[i]!;
                    return `${k ? "L" : "M"}${x} ${y}`;
                })
                .join(" "),
        );
        const d = lines.join(" ");
        this.path.att("d", d);
        this.hitArea.att("d", d);
        if (this.opacity)
            this.area.att(
                "d",
                pieces
                    .map((piece, i) => this.enclosed(piece, lines[i]))
                    .join(" "),
            );
    }

    // The region a piece of it encloses, filled with its opacity: as a
    // locus's in DGPad, closed by its chord.
    protected enclosed(_piece: number[], line: string): string {
        return line;
    }

    static override pressedOn = "hits" as const;

    static createSVG(_this: construction_object): DOMElement {
        const t = _this as plotted_object;
        const dom = t.svg.shape("g");
        t.hitArea = t.svg
            .shape("path")
            .stl(
                "fill:none;stroke:transparent;pointer-events:stroke;cursor:pointer",
            )
            .stl("stroke-width", t.prefs.curve.touchsize);
        t.area = t.svg
            .shape("path")
            .stl("fill", t.fill_color)
            .stl("fill-opacity", t.opacity ?? 0)
            .stl("pointer-events", "none");
        t.path = t.svg
            .shape("path")
            .stl("fill", "none")
            .stl("stroke", t.stroke_color)
            .stl("stroke-width", t.size)
            .stl("stroke-dasharray", t.strokeDashArray)
            .stl("pointer-events", "none");
        return dom.add(t.hitArea, t.area, t.path);
    }
}

// A plotted y = f(x) curve (DGPad's Curvus/CartesianFunction), whose domain is
// the visible viewport itself, within its bounds if any.
export class curve_object extends plotted_object {
    // Drawn from now on, as GeoGebra's input box redefines a function.
    redefine(formula: ExpressionFormula): void {
        this.parents.forEach((parent) => {
            parent.children = parent.children.filter((child) => child !== this);
        });
        this.parents = [];
        this.formula = formula;
        this.link();
        this.C.invalidateGeometry(this);
    }

    dgo(context: DgoContext): [string, unknown] {
        return ["Cur", this.parameters(context)];
    }

    // The x range currently sampled: its own explicit bounds, or
    // (unbounded) the visible viewport's edges — also used by Locus to
    // sample a driver point dragged along this curve.
    domain(): [number, number] {
        const org = this.C.GRID.ORG;
        const unit = this.C.GRID.UNIT[0];
        const x0 = (0 - org[0]) / unit;
        const x1 = (this.C.width - org[0]) / unit;
        return [this.min ?? Math.min(x0, x1), this.max ?? Math.max(x0, x1)];
    }

    protected count(): number {
        return Math.max(
            SAMPLES_MIN,
            Math.min(SAMPLES_MAX, Math.round(this.C.width)),
        );
    }

    protected vector(u: number, value: FormulaValue | null): Vec3 | null {
        const y = realPart(value);
        return y === null ? null : [u, y, 0];
    }

    alphaOf(target: Vec3): number {
        return target[0];
    }

    // As in DGPad, with both bounds, down to the x axis.
    protected enclosed(piece: number[], line: string): string {
        if (this.min === null || this.max === null) return line;
        const foot = (i: number) =>
            this.C.pt3D([this.params[i], 0, 0]).join(" ");
        return `${line} L${foot(piece.at(-1)!)} L${foot(piece[0])}`;
    }

    project(): void {
        super.project();
        this.defined = this.screenPoints.some((point) => point !== null);
    }
}

export function createCurve(
    c: construction,
    name: string | null | undefined,
    formula: ExpressionFormula,
    min: CurveBound,
    max: CurveBound,
): curve_object {
    return c.add(new curve_object(c, name, formula, min, max));
}
