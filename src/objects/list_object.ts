import type { construction } from "../construction";
import type { DOMElement } from "../dom";
import {
    evaluateFormula,
    formulaIdentifiers,
    formulaSource,
    realPart,
    usesView,
    type FormulaEnv,
    type FormulaNode,
    type FormulaValue,
    type ScriptValue,
} from "../import/dgp_formula";
import {
    construction_object,
    cssColor,
    dgoFormula,
    type DgoContext,
} from "./construction_object";
import { callFunction, formatValue, functionOf } from "./expression_object";
import { MAX_SCREEN } from "./point_object";
import {
    bezierPoints,
    ellipsePoints,
    isHuge,
    lineData,
    pathData,
} from "./screen_clip";
import { axisBasis } from "./circle1_object";
import { fitConic } from "./quadric5pts_object";
import { conicShape, screenBranches } from "./primitive_quadric_object";
import {
    numEqual,
    vAdd,
    vCross,
    vIsFinite,
    vNorm,
    vNormalize,
    vScale,
    vSub,
    type Vec2,
    type Vec3,
} from "../vec";

// "polygon": the points, in turn, bound a filled region; "polygons": each
// run of defined points bounds one; "circle": a center, a radius and, in a
// Sequence, maybe an axis direction; in a Sequence, "conic": five points of
// a horizontal plane, "ray": its origin and another point, "arc": Béziers'
// points, then maybe its sector's center, "curve": a curve's or a locus's
// points, broken where undefined.
export type ListNature =
    | "point"
    | "segment"
    | "line"
    | "label"
    | "polygon"
    | "polygons"
    | "circle"
    | "conic"
    | "ray"
    | "arc"
    | "curve";

// point/segment/line results are folded into a single <path>, so this only
// bounds computation (mirrors locus_object's MAX_SAMPLES); label results
// need one real DOM node each (see render()), so they get a much smaller
// pool.
export const MAX_LIST_COUNT = 100000;
const MAX_LABEL_COUNT = 500;

// Reserved loop-scope names inside a List's own formulas: "i" is already the
// imaginary unit at the lexer level (see dgp_formula.ts), so the index uses
// "k" instead; "count" holds the list's own evaluated size. Both shadow any
// real object of the same name for the duration of that formula's
// evaluation — a figure using List simply can't name a point/cursor "k" or
// "count" and expect it visible inside a List formula.

export class list_object extends construction_object {
    nature: ListNature;
    countFormula: FormulaNode;
    formulas: FormulaNode[];
    refs: Map<string, construction_object>;
    // True in a 3D figure: a point then reads its 3D coordinates.
    protected vec3: boolean;
    count = 0;
    // Its points', as a point's (see POINT_SHAPES).
    shape = "circle";
    border = 0;
    items: (FormulaValue | null)[][] = [];
    // Theirs, in a Sequence whose items differ.
    protected natures: ListNature[] = [];
    // Its polygons' sides may be curved, their vertices along them.
    curved = false;
    private runs: (FormulaValue | null)[][] = [];
    private runsOf: unknown;
    screenItems: (Vec2 | null)[][] = [];
    private path!: DOMElement;
    // One path per element, when they are pressed or colored apart.
    private parts: DOMElement[] = [];
    texts: DOMElement[] = [];
    // Of a Sequence drawn element by element, its variables' values for
    // each item, and those of the element last pressed, which its program
    // reads (see event_object.ts).
    protected bindings: ReadonlyMap<string, number>[] = [];
    pressed: ReadonlyMap<string, number> | null = null;

    constructor(
        c: construction,
        name: string | null | undefined,
        nature: ListNature,
        countFormula: FormulaNode,
        formulas: FormulaNode[],
        refs: Map<string, construction_object>,
        vec3 = false,
    ) {
        super(c, name, "list");
        // A string tag, not `instanceof`, because point_object.ts (magnet
        // targets) can't take a value-import of list_object without a
        // circular import (list_object.ts already imports point_object) —
        // the same reason locus_object is recognized by familytype too.
        this.familytype = "list";
        this.nature = nature;
        this.countFormula = countFormula;
        this.formulas = formulas;
        this.readsView = [countFormula, ...formulas].some(usesView);
        this.refs = refs;
        this.vec3 = vec3;
        this.addParents(...refs.values());
    }

    dgo(context: DgoContext): [string, unknown] {
        return [
            "Lst",
            [
                this.nature,
                ...[this.countFormula, ...this.formulas].map((formula) =>
                    this.dgoFormula(formula, context),
                ),
            ],
        ];
    }

    // With only the refs it reads, of those its formulas share.
    protected dgoFormula(
        formula: FormulaNode,
        context: DgoContext,
    ): ReturnType<typeof dgoFormula> {
        const names = formulaIdentifiers(formula);
        return dgoFormula(
            formulaSource(formula),
            new Map([...this.refs].filter(([name]) => names.has(name))),
            context,
        );
    }

    protected baseEnv(): FormulaEnv {
        return {
            resolveIdentifier: (n) => {
                const ref = this.refs.get(n);
                return ref ? ref.scriptValue(this.vec3) : null;
            },
            functionOf: functionOf(this.refs, () => this.C.formulaView()),
            view: () => this.C.formulaView(),
            callFunction: (name, args, derivatives) =>
                callFunction(
                    this.refs,
                    name,
                    args,
                    () => this.C.formulaView(),
                    derivatives,
                ),
        };
    }

    private indexEnv(k: number, count: number): FormulaEnv {
        return {
            resolveIdentifier: (n) => {
                if (n === "k") return k;
                if (n === "count") return count;
                const ref = this.refs.get(n);
                return ref ? ref.scriptValue(this.vec3) : null;
            },
            view: () => this.C.formulaView(),
            callFunction: (name, args, derivatives) =>
                callFunction(
                    this.refs,
                    name,
                    args,
                    () => this.C.formulaView(),
                    derivatives,
                ),
        };
    }

    computeGeometry(): void {
        const rawCount = realPart(
            evaluateFormula(this.countFormula, this.baseEnv()),
        );
        const maxCount =
            this.nature === "label" ? MAX_LABEL_COUNT : MAX_LIST_COUNT;
        this.count =
            rawCount === null
                ? 0
                : Math.max(0, Math.min(maxCount, Math.round(rawCount)));

        this.items = [];
        for (let k = 0; k < this.count; k++) {
            const env = this.indexEnv(k, this.count);
            this.items.push(
                this.formulas.map((formula) => evaluateFormula(formula, env)),
            );
        }
        this.defined = this.count > 0;
    }

    natureOf(index: number): ListNature {
        return this.natures[index] ?? this.nature;
    }

    // Its items, or its polygons, each by its vertices.
    get elements(): (FormulaValue | null)[][] {
        if (this.nature !== "polygons") return this.items;
        if (this.runsOf !== this.items) {
            this.runsOf = this.items;
            const runs: (FormulaValue | null)[][] = [[]];
            this.items.forEach(([point]) =>
                point ? runs.at(-1)!.push(point) : runs.push([]),
            );
            // After the last one's end.
            if (!runs.at(-1)!.length) runs.pop();
            this.runs = runs;
        }
        return this.runs;
    }

    // Read by name, a list of points is their values.
    scriptValue(): ScriptValue | null {
        return this.nature === "point"
            ? this.items.map(([value]) => value ?? NaN)
            : null;
    }

    project(): void {
        this.screenItems = this.items.map((values, rank) => {
            const nature = this.natureOf(rank);
            return nature === "circle"
                ? this.circleScreen(values)
                : nature === "conic"
                  ? this.conicScreen(values)
                  : values.map((value, index) => {
                        // The "label" nature's second formula is a value to format
                        // as text, not a position.
                        if (nature === "label" && index > 0) return null;
                        if (value === null || typeof value === "number")
                            return null;
                        const screen = this.C.pt3D([
                            value[0],
                            value[1],
                            value[2] ?? 0,
                        ]);
                        return vIsFinite(screen) ? screen : null;
                    });
        });
    }

    // The circle's center on the screen, and its images of two orthogonal
    // radii, x and y ones without an axis: conjugate half-diameters of the
    // drawn ellipse.
    private circleScreen([
        center,
        radius,
        axis,
    ]: (FormulaValue | null)[]): (Vec2 | null)[] {
        if (!center || typeof center === "number" || radius === null)
            return [null];
        const r = realPart(radius);
        if (r === null || r < 0) return [null];
        const normal =
            axis && typeof axis !== "number"
                ? vNormalize([axis[0], axis[1], axis[2] ?? 0] as Vec3)
                : null;
        if (axis !== undefined && !normal) return [null];
        const x = normal ? axisBasis(normal) : ([1, 0, 0] as Vec3);
        const y = normal ? vCross(normal, x) : ([0, 1, 0] as Vec3);
        return this.ellipseScreen(
            [center[0], center[1], center[2] ?? 0],
            vScale(x, r),
            vScale(y, r),
        );
    }

    private ellipseScreen(c: Vec3, x: Vec3, y: Vec3): (Vec2 | null)[] {
        const screen = [c, vAdd(c, x), vAdd(c, y)].map((point) =>
            this.C.pt3D(point),
        );
        if (!screen.every(vIsFinite)) return [null];
        const [o, u, v] = screen;
        return [o, vSub(u, o), vSub(v, o)];
    }

    // An ellipse as a circle's, or its branches' points, each after a null.
    private conicScreen(values: (FormulaValue | null)[]): (Vec2 | null)[] {
        const points = values.map((value) =>
            value && typeof value !== "number"
                ? ([value[0], value[1], value[2] ?? 0] as Vec3)
                : null,
        );
        const z = points[0]?.[2] ?? NaN;
        const coeffs =
            points.every((point) => point && numEqual(point[2], z)) &&
            fitConic(points as Vec3[]);
        const shape = coeffs && conicShape(coeffs);
        if (!shape) return [];
        const at = ([x, y]: Vec2): Vec3 => [x, y, z];
        if (shape.kind === "ellipse")
            return this.ellipseScreen(
                at(shape.center),
                [...shape.u, 0],
                [...shape.v, 0],
            );
        const anchor = this.C.pt3D(at(shape.center));
        if (!vIsFinite(anchor)) return [];
        const [branches] = screenBranches(
            this.C,
            shape.branches.map((branch) => (t) => at(branch(t))),
            anchor,
        );
        return branches.flatMap((points) => [null, ...points]);
    }

    // *************************************************
    // *********** PointOn support (nature "point") *****
    // *************************************************

    private itemPoint(index: number): Vec3 | null {
        const value = this.items[index]?.[0];
        if (!value || typeof value === "number") return null;
        return [value[0], value[1], value[2] ?? 0];
    }

    private itemScreen(index: number): Vec2 | null {
        return this.screenItems[index]?.[0] ?? null;
    }

    // Nearest list item to a math-space point — the magnetism ("mg" style)
    // counterpart of alphaAtScreen, used while dragging a free point instead
    // of a point already constrained to this List.
    nearestPoint(target: Vec3): Vec3 | null {
        const index = this.nearestIndex(target);
        return index === null ? null : this.itemPoint(index);
    }

    nearestIndex(target: Vec3): number | null {
        if (this.nature !== "point") return null;
        let best: number | null = null;
        let bestDistance = Infinity;
        for (let index = 0; index < this.count; index++) {
            const point = this.itemPoint(index);
            if (!point) continue;
            const distance = vNorm(vSub(point, target));
            if (distance >= bestDistance) continue;
            bestDistance = distance;
            best = index;
        }
        return best;
    }

    // Unlike locus_object.pointAt (a continuous curve, interpolating between
    // samples), a List's items are discrete, individually meaningful
    // positions (e.g. "the k-th tick"): a point on a List snaps to the
    // nearest one instead of ever sitting between two of them.
    pointAt(alpha: number): Vec3 | null {
        if (this.nature !== "point" || this.count === 0) return null;
        const index = Math.max(0, Math.min(this.count - 1, Math.round(alpha)));
        return this.itemPoint(index);
    }

    // Nearest list item to the pointer, in screen space — the discrete
    // counterpart of locus_object.alphaAtScreen's nearest-point-on-polyline
    // search.
    alphaAtScreen(target: Vec2): number | null {
        if (this.nature !== "point") return null;
        let bestAlpha: number | null = null;
        let bestDistance = Infinity;
        for (let index = 0; index < this.count; index++) {
            const point = this.itemScreen(index);
            if (!point) continue;
            const distance = vNorm(vSub(target, point));
            if (distance >= bestDistance) continue;
            bestDistance = distance;
            bestAlpha = index;
        }
        return bestAlpha;
    }

    render(): void {
        this.dom.stl("display", this.isVisible ? "block" : "none");
        if (!this.isVisible) return;
        if (this.nature === "label") {
            this.renderLabels();
            return;
        }
        if (this.nature === "polygon") {
            const points = this.screenItems.map(([point]) => point);
            this.path.att(
                "d",
                points.every(Boolean) ? pathData(points as Vec2[]) : "",
            );
            return;
        }
        const spans = this.spans();
        const paths = spans.map((span) => this.elementPath(span));
        const apart = this.drawnApart;
        this.path.att("d", apart ? "" : paths.join(" "));
        const parts = this.parts;
        while (parts.length > (apart ? paths.length : 0))
            parts.pop()!.dispose();
        if (!apart) return;
        const colors = this.dynamicColor?.program?.free;
        paths.forEach((d, rank) => {
            if (!parts[rank]) {
                parts[rank] = this.pathView().att("data-rank", rank);
                this.dom.add(parts[rank]);
            }
            const part = parts[rank];
            part.att("d", d);
            if (colors)
                part.stl(
                    this.pathStyle(
                        cssColor(
                            this.dynamicColor!.valueWith(
                                this.bindings[spans[rank][0]],
                            ),
                        ),
                    ),
                );
        });
    }

    // Each element pressed apart, or colored by its variables.
    get drawnApart(): boolean {
        return this.clickable || !!this.dynamicColor?.program?.free;
    }

    // The items of each of its elements, from and before: a polygon's
    // vertices up to the undefined point that ends them.
    private spans(): [number, number][] {
        const spans: [number, number][] = [];
        let from = 0;
        this.items.forEach(([first], rank) => {
            if (this.natureOf(rank) !== "polygons")
                spans.push([rank, rank + 1]);
            else if (first !== null) return;
            else if (rank > from) spans.push([from, rank]);
            from = rank + 1;
        });
        return spans;
    }

    pressedAt(target: EventTarget | null): void {
        const rank = (target as Element).getAttribute("data-rank");
        const span = rank === null ? null : this.spans()[Number(rank)];
        this.pressed = (span && this.bindings[span[0]]) ?? null;
    }

    private elementPath([from, to]: [number, number]): string {
        const r = this.size;
        if (this.natureOf(from) === "polygons") {
            return pathData(
                this.screenItems
                    .slice(from, to)
                    .flatMap(([point]) => (point ? [point] : [])),
            );
        }
        const points = this.screenItems[from];
        const nature = this.natureOf(from);
        if (nature === "point") {
            const p = points[0];
            if (!p || Math.max(...p.map(Math.abs)) >= MAX_SCREEN) return "";
            const [x, y] = p;
            switch (this.shape) {
                case "cross":
                    return `M${x - r} ${y - r}L${x + r} ${y + r}M${x - r} ${y + r}L${x + r} ${y - r}`;
                case "diamond":
                    return `M${x} ${y - r}L${x + r} ${y}L${x} ${y + r}L${x - r} ${y}Z`;
                case "rect":
                    return `M${x - r} ${y - r}h${2 * r}v${2 * r}h${-2 * r}Z`;
            }
            return `M${x - r} ${y} a${r},${r} 0 1,0 ${2 * r},0 a${r},${r} 0 1,0 ${-2 * r},0`;
        }
        const ellipse = ([o, u, v]: (Vec2 | null)[]) =>
            !o
                ? ""
                : isHuge(u!, v!)
                  ? pathData(
                        ellipsePoints(o, u!, v!, 0, 2 * Math.PI, [
                            this.C.width,
                            this.C.height,
                        ]),
                    )
                  : ellipsePath([o, u, v]);
        if (nature === "circle") return ellipse(points);
        if (nature === "conic")
            return points[0] ? ellipse(points) : polyline(points);
        if (nature === "curve") return polyline(points);
        if (nature === "arc") {
            const [start, ...curve] = points;
            if (!points.length || !points.every(Boolean)) return "";
            const center = curve.length % 3 ? curve.pop() : null;
            if (curve.some((point) => isHuge(point!, [0, 0]))) {
                const size: Vec2 = [this.C.width, this.C.height];
                const flat = [start!];
                for (let k = 0; k < curve.length; k += 3)
                    flat.push(
                        ...bezierPoints(
                            [flat.at(-1)!, ...curve.slice(k, k + 3)] as Vec2[],
                            size,
                        ),
                    );
                return center ? pathData([...flat, center]) : lineData(flat);
            }
            return `M${start!.join(" ")}C${curve.join(" ")}${center ? `L${center.join(" ")}Z` : ""}`;
        }
        const [p1, p2] = points;
        if (!p1 || !p2) return "";
        if (nature === "segment") return lineData([p1, p2]);
        const extended = this.extendLine(p1, p2);
        if (!extended) return "";
        return lineData(nature === "ray" ? [p1, extended[1]] : extended);
    }

    // Same "draw far enough past the viewport to read as infinite" overscan
    // primitive_line_object.project() uses for lines without a natural
    // reference span (no shared clip-to-viewport utility exists to call
    // into instead).
    private extendLine(p1: Vec2, p2: Vec2): [Vec2, Vec2] | null {
        const direction = vNormalize(vSub(p2, p1));
        if (!direction) return null;
        const length =
            this.C.width + this.C.height + Math.abs(p1[0]) + Math.abs(p1[1]);
        return [
            [p1[0] - length * direction[0], p1[1] - length * direction[1]],
            [p1[0] + length * direction[0], p1[1] + length * direction[1]],
        ];
    }

    private renderLabels(): void {
        this.texts.forEach((text, index) => {
            const position = this.screenItems[index]?.[0];
            const raw = this.items[index]?.[1] ?? null;
            if (!position || raw === null) {
                text.stl("display", "none");
                return;
            }
            const value = realPart(raw) ?? raw;
            text.stl("display", "block")
                .att("x", position[0])
                .att("y", position[1] + this.fontSize)
                .text(formatValue(value as number | number[], this.precision));
        });
    }

    static createSVG(_this: construction_object): DOMElement {
        const t = _this as list_object;
        const dom = t.svg.shape("g");
        if (t.nature === "label") {
            // Same convention as segment_object's length label: a negative
            // precision (the default) means "don't show a value".
            if (t.precision < 0) return dom;
            t.texts = Array.from({ length: MAX_LABEL_COUNT }, () =>
                t.svg
                    .shape("text")
                    .att("text-anchor", "middle")
                    .stl(
                        `fill:${t.stroke_color};font-family:Verdana;font-size:${t.fontSize}px;pointer-events:none`,
                    ),
            );
            dom.add(...t.texts);
            return dom;
        }
        t.parts = [];
        t.path = t.pathView();
        return dom.add(t.path);
    }

    private pathView(): DOMElement {
        return this.svg
            .shape("path")
            .stl("pointer-events", "none")
            .stl(this.pathStyle());
    }

    // Its own colors, or an element's.
    private pathStyle(color?: string | null): string {
        const fill = color ?? this.fill_color;
        const stroke = color ?? this.stroke_color;
        return this.nature === "point"
            ? `fill:${fill};stroke:${this.border || this.shape === "cross" ? stroke : "none"};stroke-width:${(this.shape === "cross" && 2 * this.border) || this.border || 2}`
            : `fill:${["segment", "line", "ray"].includes(this.nature) ? "none" : fill};fill-opacity:${this.opacity ?? 0};stroke:${stroke};stroke-width:${this.size}`;
    }
}

// Through its points, broken where one is undefined.
const polyline = (points: (Vec2 | null)[]): string => {
    const runs: Vec2[][] = [];
    points.forEach((point, i) => {
        if (!point) return;
        if (points[i - 1]) runs.at(-1)!.push(point);
        else runs.push([point]);
    });
    return runs.map(lineData).join(" ");
};

// Four Bézier arcs, exact images of those approximating a circle within
// 0.03 %: an affine map keeps them on the ellipse's conjugate diameters.
function ellipsePath([o, u, v]: (Vec2 | null)[]): string {
    if (!o) return "";
    const K = 0.5523;
    const at = (a: number, b: number) =>
        `${o[0] + a * u![0] + b * v![0]} ${o[1] + a * u![1] + b * v![1]}`;
    return `M${at(1, 0)}C${at(1, K)} ${at(K, 1)} ${at(0, 1)}C${at(-K, 1)} ${at(-1, K)} ${at(-1, 0)}C${at(-1, -K)} ${at(-K, -1)} ${at(0, -1)}C${at(K, -1)} ${at(1, -K)} ${at(1, 0)}Z`;
}

export function createList(
    c: construction,
    name: string | null | undefined,
    nature: ListNature,
    countFormula: FormulaNode,
    formulas: FormulaNode[],
    refs: Map<string, construction_object>,
    vec3 = false,
): list_object {
    return c.add(
        new list_object(c, name, nature, countFormula, formulas, refs, vec3),
    );
}
