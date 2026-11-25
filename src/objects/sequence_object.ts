import type { construction } from "../construction";
import {
    evaluateFormula,
    IDENTIFIER_PART,
    IDENTIFIER_START,
    parseFormula,
    realPart,
    usesView,
    type FormulaEnv,
    type FormulaNode,
    type FormulaValue,
    type ScriptValue,
} from "../import/dgp_formula";
import { angle_object } from "./angle_object";
import { conic_arc_object } from "./conic_arc_object";
import {
    construction_object,
    embed,
    type DgoContext,
} from "./construction_object";
import { expression_object } from "./expression_object";
import { intersection_object } from "./intersection_object";
import { list_object, MAX_LIST_COUNT, type ListNature } from "./list_object";
import { isRay, macro_object } from "./macro_object";
import { point_object } from "./point_object";
import { polygon_object } from "./polygon_object";
import { primitive_arc_object } from "./primitive_arc_object";
import { primitive_circle_object } from "./primitive_circle_object";
import { primitive_line_object } from "./primitive_line_object";
import { primitive_quadric_object } from "./primitive_quadric_object";
import { segment_object } from "./segment_object";
import { straightImage } from "./transformed_object";
import { vAdd } from "../vec";

export const SEQUENCE_VARIABLE = new RegExp(
    `^${IDENTIFIER_START.source}${IDENTIFIER_PART.source}*$`,
    "u",
);

// Whether a Sequence of this nature has as many formulas: a point's, a
// segment's or a line's ends, a circle's center, radius and maybe axis
// direction, a polygon's vertices or five points of a conic.
export const sequenceShape = (nature: unknown, count: number): boolean =>
    nature === "polygons"
        ? count >= 3
        : nature === "point"
          ? count === 1
          : nature === "circle"
            ? count === 2 || count === 3
            : nature === "conic"
              ? count === 5
              : ["segment", "line"].includes(nature as string) && count === 2;

// Its variable goes from `from` to `to` by `step`, 1 when null.
export interface SequenceLoop {
    variable: string;
    from: FormulaNode;
    to: FormulaNode;
    step: FormulaNode | null;
}

// A variable of a Sequence that repeats an object, as that object reads it.
export class sequence_variable extends expression_object {
    constructor(c: construction, name: string) {
        super(c, name, "", NaN, null, null, [0, 0]);
        // Though an object of the figure has it.
        this.name = name;
    }

    dgo(): [string, unknown] {
        return ["var", this.name];
    }
}

// The inverse of a line or a circle, built as a line or not.
export interface RepeatedInversion {
    circle: primitive_circle_object;
    source: primitive_line_object | primitive_circle_object;
    straight: boolean;
}

// An object a Sequence repeats, out of the figure (see embedded), reading
// the variables of its loops, with the inverses it is built from, each
// after those it depends on.
export interface RepeatedItem {
    item: construction_object;
    nature: ListNature;
    read: () => unknown[][];
    inversions: RepeatedInversion[];
}

// What it repeats, as saved, and what builds it with the inverses of these
// ranks straight if they were not, and conversely.
export interface Repetition {
    first: RepeatedItem;
    build: (turned: number[]) => RepeatedItem;
    variables: Map<string, sequence_variable>;
}

// One of its forms, with what computes it.
interface Form extends RepeatedItem {
    embeds: construction_object[];
    found: intersection_object[];
}

// The nature of a Sequence that repeats the object, and its items, the
// object being as it is now: null for an object none draws.
export function repeated(
    object: construction_object,
    vec3: boolean,
): [ListNature, () => unknown[][]] | null {
    const one = (
        nature: ListNature,
        read: () => unknown[],
    ): [ListNature, () => unknown[][]] => [nature, () => [read()]];
    if (
        object instanceof point_object ||
        object instanceof expression_object ||
        object instanceof angle_object
    )
        return one("point", () => [object.scriptValue(vec3)]);
    if (object instanceof primitive_line_object) {
        const { P1 } = object;
        return object instanceof segment_object
            ? one("segment", () => [P1.coords, object.P2.coords])
            : one(isRay(object) ? "ray" : "line", () => [
                  P1.coords,
                  vAdd(P1.coords, object.VEC),
              ]);
    }
    if (object instanceof primitive_arc_object)
        return one("arc", () => object.bezier());
    if (object instanceof primitive_circle_object)
        return one("circle", () => [object.CENTER, object.R, object.NORMAL]);
    if (
        object instanceof primitive_quadric_object &&
        !(object instanceof conic_arc_object)
    )
        return one("conic", () => object.fivePoints());
    if (object instanceof polygon_object && !object.plane)
        return [
            "polygons",
            () => [...object.points.map(({ coords }) => [coords]), [null]],
        ];
    return null;
}

// Those it computes, in applications of macros too.
const intersections = (objects: construction_object[]): intersection_object[] =>
    objects.flatMap((object) =>
        object instanceof macro_object
            ? intersections(object.objects)
            : object instanceof intersection_object
              ? [object]
              : [],
    );

// What computing an object costs beside a formula.
const MAX_REPEATED = 10000;

// Its count is its loops'.
const NO_COUNT = parseFormula("0");

// GeoGebra's Sequence(f, i, a, b, s), the items of f for i from a to b by
// s, nested Sequences reading the variables of those around them (see
// DGO.md). A polygon's vertices come in turn, each followed by an
// undefined point.
export class sequence_object extends list_object {
    loops: SequenceLoop[];
    // The object it repeats, if not formulas.
    readonly item: construction_object | null;
    // By the ranks of the inverses turned, null when it can't be so built.
    private forms = new Map<string, Form | null>();
    // Read by name, its points, in lists for nested Sequences.
    private values: ScriptValue[] = [];

    constructor(
        c: construction,
        name: string | null | undefined,
        nature: ListNature,
        loops: SequenceLoop[],
        formulas: FormulaNode[],
        refs: Map<string, construction_object>,
        vec3 = false,
        private repetition: Repetition | null = null,
    ) {
        super(c, name, nature, NO_COUNT, formulas, refs, vec3);
        this.loops = loops;
        this.item = repetition?.first.item ?? null;
        if (this.item) this.addParents(this.item);
        const embeds = this.embeds ?? [];
        if (repetition)
            this.forms.set("", {
                ...repetition.first,
                embeds,
                found: intersections(embeds),
            });
        this.readsView ||= embeds.some(({ readsView }) => readsView);
        this.readsView ||= loops.some(({ from, to, step }) =>
            [from, to, step ?? NO_COUNT].some(usesView),
        );
    }

    dgo(context: DgoContext): [string, unknown] {
        return [
            "Seq",
            [
                this.item ? "object" : this.nature,
                this.loops.map(({ variable, from, to, step }) => [
                    variable,
                    ...[from, to, ...(step ? [step] : [])].map((formula) =>
                        this.dgoFormula(formula, context),
                    ),
                ]),
                ...(this.item
                    ? [context.index(this.item)]
                    : this.formulas.map((formula) =>
                          this.dgoFormula(formula, context),
                      )),
            ],
        ];
    }

    private form(turned: number[]): Form | null {
        const key = turned.join();
        let form = this.forms.get(key);
        if (form === undefined) {
            // What it computes needs a line, or a circle.
            try {
                const built = this.repetition!.build(turned);
                const holder = new construction_object(this.C, null, "list");
                holder.addParents(built.item);
                const embeds = embed(holder).embeds!;
                form = { ...built, embeds, found: intersections(embeds) };
            } catch {
                form = null;
            }
            this.forms.set(key, form);
        }
        return form;
    }

    // Its items for the values its variables have, each intersection taken
    // as at first, whatever it was for the previous ones, each inverse
    // straight or not as it is now.
    private repeat(): [(FormulaValue | null)[][], ListNature] {
        const turned: number[] = [];
        for (;;) {
            const form = this.form(turned);
            if (!form) break;
            this.C.OBJS.frame++;
            form.found.forEach((point) => (point.defined = false));
            form.embeds.forEach((object) => object.computeGeometry());
            const rank = form.inversions.findIndex(
                ({ circle, source, straight }) =>
                    circle.defined &&
                    source.defined &&
                    straightImage(circle, source) !== straight,
            );
            if (rank >= 0) {
                turned.push(rank);
                continue;
            }
            if (!form.item.defined) break;
            return [form.read() as (FormulaValue | null)[][], form.nature];
        }
        return [[[null]], this.nature];
    }

    computeGeometry(): void {
        const bound = new Map<string, number>();
        const base = this.baseEnv();
        const env: FormulaEnv = {
            ...base,
            resolveIdentifier: (name) =>
                bound.get(name) ?? base.resolveIdentifier(name),
        };
        const real = (formula: FormulaNode) =>
            realPart(evaluateFormula(formula, env));
        const items: (FormulaValue | null)[][] = [];
        const natures: ListNature[] = [];
        // Every loop's turns, which an empty inner loop doesn't add to the
        // items.
        let turns = 0;
        const run = (depth: number): ScriptValue[] => {
            const { variable, from, to, step } = this.loops[depth];
            const [a, b, s] = [real(from), real(to), step ? real(step) : 1];
            const values: ScriptValue[] = [];
            if (a === null || b === null || !s) return values;
            // With a margin for the bounds' rounding errors, as GeoGebra.
            const count = Math.floor((b - a) / s + 1.000001);
            const most = this.item ? MAX_REPEATED : MAX_LIST_COUNT;
            for (let n = 0; n < count && turns < most; n++) {
                turns++;
                bound.set(variable, a + n * s);
                const read = this.repetition?.variables.get(variable);
                if (read) read.value = a + n * s;
                if (depth + 1 < this.loops.length) {
                    values.push(run(depth + 1));
                    continue;
                }
                if (this.item) {
                    const [repeated, nature] = this.repeat();
                    items.push(...repeated);
                    natures.push(...repeated.map(() => nature));
                    values.push(repeated[0][0] ?? NaN);
                    continue;
                }
                const item = this.formulas.map((formula) =>
                    evaluateFormula(formula, env),
                );
                if (this.nature === "polygons")
                    items.push(...item.map((vertex) => [vertex]), [null]);
                else items.push(item);
                values.push(item[0] ?? NaN);
            }
            return values;
        };
        this.values = run(0);
        this.forms.forEach((form) =>
            form?.found.forEach((point) => (point.branch = null)),
        );
        this.items = items;
        this.natures = natures;
        this.count = items.length;
        this.defined = this.count > 0;
    }

    scriptValue(): ScriptValue | null {
        return this.nature === "point" ? this.values : null;
    }
}

export function createSequence(
    c: construction,
    name: string | null | undefined,
    nature: ListNature,
    loops: SequenceLoop[],
    formulas: FormulaNode[],
    refs: Map<string, construction_object>,
    vec3 = false,
    repetition: Repetition | null = null,
): sequence_object {
    return c.add(
        new sequence_object(
            c,
            name,
            nature,
            loops,
            formulas,
            refs,
            vec3,
            repetition,
        ),
    );
}
