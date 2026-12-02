import type { construction } from "../construction";
import type { FormulaNode, FormulaValue } from "../import/dgp_formula";
import { angle_object } from "./angle_object";
import { conic_arc_object } from "./conic_arc_object";
import { construction_object, embed } from "./construction_object";
import { expression_object } from "./expression_object";
import { intersection_object } from "./intersection_object";
import { list_object, type ListNature } from "./list_object";
import { locus_object } from "./locus_object";
import { isRay, macro_object } from "./macro_object";
import { parametric_curve_object } from "./parametric_curve_object";
import { point_object } from "./point_object";
import { polygon_object } from "./polygon_object";
import { primitive_arc_object } from "./primitive_arc_object";
import { primitive_circle_object } from "./primitive_circle_object";
import { primitive_line_object } from "./primitive_line_object";
import { primitive_quadric_object } from "./primitive_quadric_object";
import { segment_object } from "./segment_object";
import { vAdd } from "../vec";

type Items = (FormulaValue | null)[][];

// A variable of what a list repeats, as that object reads it.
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

// A choice building what a list repeats makes, as a list's element being a
// line or a circle: the one taken, and the one to take as things are now,
// if known.
export interface Choice {
    taken: unknown;
    now: () => unknown;
}

// What a list repeats, out of the figure (see embedded), and its choices,
// each after those it depends on.
export interface RepeatedItem {
    item: construction_object;
    nature: ListNature;
    read: () => Items;
    choices: Choice[];
}

// What it repeats, as saved, and what builds it with these choices, the
// next ones as saved.
export interface Repetition {
    first: RepeatedItem;
    build: (choices: unknown[]) => RepeatedItem;
    variables: Map<string, construction_object>;
}

// One of its forms, with what computes it.
interface Form extends RepeatedItem {
    embeds: construction_object[];
    found: intersection_object[];
}

// The natures of the lists whose elements are objects.
const LISTED: ListNature[] = [
    "point",
    "segment",
    "line",
    "ray",
    "circle",
    "conic",
    "arc",
    "polygons",
];
export const isListed = (list: list_object): boolean =>
    LISTED.includes(list.nature);

// The nature of a list that repeats the object, and its items, the
// object being as it is now: null for an object none draws.
export function repeated(
    object: construction_object,
    vec3: boolean,
): [ListNature, () => Items] | null {
    const one = (
        nature: ListNature,
        read: () => unknown[],
    ): [ListNature, () => Items] => [nature, () => [read()] as Items];
    if (object instanceof list_object)
        return isListed(object) ? [object.nature, () => object.items] : null;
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
    if (
        object instanceof parametric_curve_object ||
        object instanceof locus_object
    )
        return one("curve", () => object.points);
    if (object instanceof polygon_object && !object.plane)
        return [
            "polygons",
            () =>
                [
                    ...object.points.map(({ coords }) => [coords]),
                    [null],
                ] as Items,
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
export const MAX_REPEATED = 10000;

// A list whose items an object gives, computed again for each, or formulas.
export abstract class repeating_list_object extends list_object {
    // The object it repeats, if not formulas.
    readonly item: construction_object | null;
    // By the choices made, null when it can't be so built.
    private forms = new Map<string, Form | null>();

    constructor(
        c: construction,
        name: string | null | undefined,
        nature: ListNature,
        countFormula: FormulaNode,
        formulas: FormulaNode[],
        refs: Map<string, construction_object>,
        vec3: boolean,
        protected repetition: Repetition | null,
    ) {
        super(c, name, nature, countFormula, formulas, refs, vec3);
        this.item = repetition?.first.item ?? null;
        if (!repetition) return;
        this.addParents(repetition.first.item);
        const embeds = this.embeds ?? [];
        this.forms.set("[]", {
            ...repetition.first,
            embeds,
            found: intersections(embeds),
        });
        // Its sides are sampled as the window shows them.
        this.readsView ||= embeds.some(
            (object) =>
                object.readsView ||
                (object instanceof polygon_object && object.bent),
        );
    }

    private form(choices: unknown[]): Form | null {
        const key = JSON.stringify(choices);
        let form = this.forms.get(key);
        if (form === undefined) {
            // What it computes may need a line, or a circle.
            try {
                const built = this.repetition!.build(choices);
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

    // Adds the object's items for the values its variables have, each
    // intersection taken as at first, whatever it was for the previous
    // ones, each choice made as it is to be now.
    protected repeat(items: Items, natures: ListNature[]): Items {
        let added: Items = [[null]];
        let nature: (rank: number) => ListNature = () => this.nature;
        const choices: unknown[] = [];
        for (;;) {
            const form = this.form(choices);
            if (!form) break;
            this.C.OBJS.frame++;
            form.found.forEach((point) => (point.defined = false));
            form.embeds.forEach((object) => object.computeGeometry());
            const rank = form.choices.findIndex(({ taken, now }) => {
                const value = now();
                return value !== undefined && value !== taken;
            });
            if (rank >= 0) {
                // Those after it depend on it.
                const made = form.choices.slice(0, rank);
                choices.splice(
                    0,
                    Infinity,
                    ...made.map(({ taken }) => taken),
                    form.choices[rank].now(),
                );
                continue;
            }
            const { item } = form;
            if (!item.defined) break;
            added = form.read();
            nature =
                item instanceof list_object
                    ? (at) => item.natureOf(at)
                    : () => form.nature;
            this.curved ||=
                (item instanceof polygon_object && item.bent) ||
                (item instanceof list_object && item.curved);
            break;
        }
        added.forEach((values, at) => {
            items.push(values);
            natures.push(nature(at));
        });
        return added;
    }

    // Once each of its items is computed.
    protected repeated(items: Items, natures: ListNature[]): void {
        this.forms.forEach((form) =>
            form?.found.forEach((point) => (point.branch = null)),
        );
        this.items = items;
        this.natures = natures;
        this.count = items.length;
        this.defined = this.count > 0;
    }
}
