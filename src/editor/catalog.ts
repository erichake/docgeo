import { LINE_COMMANDS } from "../import/cas_names";
import type { DgoRef, PartKind } from "../objects/construction_object";
import { angle_object } from "../objects/angle_object";
import type { construction_object } from "../objects/construction_object";
import { curve_object, plotted_object } from "../objects/curve_object";
import { expression_object } from "../objects/expression_object";
import { box_plot_object } from "../objects/box_plot_object";
import { integral_object } from "../objects/integral_object";
import { parametric_surface_object } from "../objects/parametric_surface_object";
import { surface_object } from "../objects/surface_object";
import { list_object } from "../objects/list_object";
import { isListed } from "../objects/repeating_list_object";
import { point_list_object } from "../objects/point_list_object";
import { locus_object } from "../objects/locus_object";
import { point_on_object } from "../objects/point_on_object";
import { point_object } from "../objects/point_object";
import { polygon_object } from "../objects/polygon_object";
import { primitive_circle_object } from "../objects/primitive_circle_object";
import { primitive_line_object } from "../objects/primitive_line_object";
import { primitive_quadric_object } from "../objects/primitive_quadric_object";
import { segment_object } from "../objects/segment_object";
import { sphere_object } from "../objects/sphere_object";
import { two_points_line_object } from "../objects/two_points_line_object";
import { vector_object } from "../objects/vector_object";
import { vertex_object } from "../objects/vertex_object";
import { polyhedron_object } from "../objects/polyhedron_object";
import { plane_object } from "../objects/plane_object";
import { cylinder_section_object } from "../objects/cylinder_section_object";
import { revolution_object } from "../objects/revolution_object";
import { solid_part_object } from "../objects/solid_part_object";
import { straightImage } from "../objects/transformed_object";
import { STYLE_NUMBER } from "../import/dgp_expression";
import { formulaSource } from "../import/dgp_formula";
import { formula_point_object } from "../objects/formula_point_object";
import { TEXTS } from "./messages";
import { casNames, formatName } from "./text";
import { CAS_ARITY, type CasFn } from "../import/cas_formula";

// The commands that build objects, in the text and by gestures: see
// EDITOR.md.

export type Kind =
    | "point"
    | "line"
    | "circle"
    | "conic"
    | "polygon"
    | "plane"
    | "sphere"
    | "curve"
    | "number"
    | "angle"
    | "other";

// What an argument accepts: a number, a number or an expression (real),
// or an object.
export type Param =
    | "number"
    | "real"
    | "expression"
    | "point"
    | "pointOn"
    // What a locus follows: a point, or a line for its envelope.
    | "traced"
    | "line"
    | "segment"
    | "vector"
    | "circle"
    | "conic"
    // A conic, or a cylinder's or a cone's section: what has foci.
    | "focal"
    | "polygon"
    // A polygon or a polyhedron.
    | "faceted"
    | "plane"
    // A plane or a polygon.
    | "planar"
    // A line or a plane.
    | "linear"
    | "sphere"
    // What a transformation maps: a point, a line, a circle, a polygon, a
    // conic, a curve, a list of points or of objects, a plane, a sphere or a
    // polyhedron; by an inversion or a macro, none of the last three.
    | "transformable"
    | "invertible"
    | "polyhedron"
    // A cylinder or a cone.
    | "revolution"
    // A sphere, a cylinder, a cone or a polyhedron.
    | "solid"
    // One of those, or a part of one.
    | "cuttable"
    // A circle or a conic, a function's curve, and that or a parametric one.
    | "tangible"
    | "graph"
    | "plotted"
    // A circle, a conic or such a curve: what the tangent tool takes.
    | "touchable"
    | "intersectable"
    // Intersectable, but not a line.
    | "curved"
    | "support"
    // A support whose points take one number, two, or three.
    | "path"
    | "outline"
    // A sphere, a cylinder or a cone.
    | "surface"
    // One of those, or a part of a solid: what a point takes three numbers
    // on.
    | "shell"
    // One of those, or a surface z = f(x, y): what a line meets.
    | "meetable"
    | "cylinder"
    // A number of the figure that a slider changes.
    | "slider"
    // What a formula reads.
    | "readable"
    // A list of points.
    | "points"
    // A list of lists.
    | "lists"
    // A list of objects, other than points.
    | "listed"
    // Any object: what a checkbox shows.
    | "any"
    // What translates, besides a vector: a formula giving one, or a
    // point's position vector.
    | "shift"
    // Written between quotes.
    | "text";

// A number given by a formula, its names designating these objects.
export class FormulaArg {
    constructor(
        readonly source: string,
        readonly refs: ReadonlyMap<string, construction_object>,
    ) {}
}

// A text whose "%formula%" parts show their value, or a panel's HTML, its
// formulas' names designating these objects.
export class TextArg {
    constructor(
        readonly text: string,
        readonly refs: ReadonlyMap<string, construction_object>,
        readonly html = false,
    ) {}
}

export type Arg = construction_object | number | FormulaArg | TextArg;

// The objects the arguments name, those their formulas read included.
export const argObjects = (args: Arg[]): construction_object[] =>
    args.flatMap((arg) =>
        typeof arg === "number"
            ? []
            : arg instanceof FormulaArg || arg instanceof TextArg
              ? [...arg.refs.values()]
              : arg.embedded
                ? arg.parents
                : [arg.reference?.owner ?? arg],
    );

export interface Overload {
    params: Param[];
    // Its last parameter repeats, at least `params.length` arguments.
    variadic?: boolean;
    tag: string;
    // The .dgo parameters, objects being given by their index.
    encode(
        args: Arg[],
        index: (object: construction_object) => DgoRef,
    ): unknown;
    // The arguments of an entry of its tag, null when this overload can't
    // write it.
    decode?(parameters: unknown, at: (index: DgoRef) => Arg): Arg[] | null;
    // The style it gives: 0 takes off, another value is given unless the
    // object it redefines has its own.
    style?: Record<string, number>;
    // The value of an expression it redefines, instead of its own.
    kept?(value: number, args: Arg[]): number;
}

export interface Command {
    name: string;
    reference?: boolean;
    // A function of the formulas, whose overloads build nothing.
    formula?: boolean;
    // The arguments of one, ending with an object, never begin those of
    // another, so that the objects designated tell whether the line goes
    // on: see EDITOR.md.
    overloads: Overload[];
}

export function kindOf(object: construction_object): Kind {
    if (object instanceof point_object) return "point";
    if (object instanceof primitive_line_object) return "line";
    if (object instanceof primitive_circle_object) return "circle";
    if (object instanceof primitive_quadric_object) return "conic";
    if (object instanceof plane_object) return "plane";
    if (object instanceof polygon_object) return "polygon";
    if (object instanceof sphere_object) return "sphere";
    if (
        object instanceof plotted_object ||
        object instanceof locus_object ||
        object instanceof list_object
    )
        return "curve";
    // A box plot reads as its median, an integral as its value.
    if (
        object instanceof expression_object ||
        object instanceof box_plot_object ||
        object instanceof integral_object
    )
        return "number";
    if (object instanceof angle_object) return "angle";
    return "other";
}

export function accepts(arg: Arg, param: Param): boolean {
    if (typeof arg === "number") return param === "number" || param === "real";
    if (arg instanceof FormulaArg) return param === "real" || param === "shift";
    if (arg instanceof TextArg) return param === "text";
    // Written in the definition: a point or a list given by a formula only
    // where one is; never what a formula reads, a locus traces or a
    // checkbox shows.
    if (
        arg.embedded &&
        (arg instanceof formula_point_object || arg instanceof point_list_object
            ? !["transformable", "invertible"].includes(param) &&
              param !==
                  (arg instanceof point_list_object
                      ? arg.nested
                          ? "lists"
                          : "points"
                      : param === "shift"
                        ? "shift"
                        : "point")
            : ["any", "traced", "readable"].includes(param))
    )
        return false;
    const kind = kindOf(arg);
    switch (param) {
        case "number":
        case "text":
            return false;
        case "any":
            return true;
        // A segment as its length, an angle as its value, as in GeoGebra.
        case "real":
            return (
                kind === "number" ||
                kind === "angle" ||
                arg instanceof segment_object
            );
        case "expression":
            return kind === "number";
        case "pointOn":
            return arg instanceof point_on_object;
        case "traced":
            return kind === "point" || kind === "line";
        case "segment":
            return arg instanceof segment_object;
        case "vector":
            return arg instanceof vector_object;
        case "shift":
            return kind === "point";
        case "tangible":
            return kind === "circle" || kind === "conic";
        case "graph":
            return arg instanceof curve_object;
        case "plotted":
            return arg instanceof plotted_object;
        case "touchable":
            return accepts(arg, "tangible") || accepts(arg, "plotted");
        case "faceted":
            return kind === "polygon" || arg instanceof polyhedron_object;
        case "planar":
            return arg instanceof polygon_object;
        // In space, a polygon's plane too.
        case "plane":
            return kind === "plane" || (kind === "polygon" && arg.C.space);
        case "linear":
            return kind === "line" || accepts(arg, "plane");
        case "polyhedron":
            return arg instanceof polyhedron_object;
        case "revolution":
            return arg instanceof revolution_object;
        case "focal":
            return kind === "conic" || arg instanceof cylinder_section_object;
        case "solid":
            return (
                kind === "sphere" ||
                arg instanceof polyhedron_object ||
                arg instanceof revolution_object
            );
        case "cuttable":
            return accepts(arg, "solid") || arg instanceof solid_part_object;
        case "intersectable":
            return (
                kind === "line" ||
                kind === "circle" ||
                kind === "conic" ||
                arg instanceof plotted_object ||
                arg instanceof locus_object
            );
        case "curved":
            return accepts(arg, "intersectable") && kind !== "line";
        case "support":
            return (
                kind === "line" ||
                kind === "circle" ||
                kind === "conic" ||
                kind === "polygon" ||
                kind === "plane" ||
                kind === "curve" ||
                accepts(arg, "shell") ||
                arg instanceof parametric_surface_object
            );
        case "path":
            return kind === "line" || kind === "circle" || kind === "curve";
        case "outline":
            return (
                arg instanceof parametric_surface_object ||
                arg instanceof polygon_object ||
                arg instanceof primitive_quadric_object
            );
        case "surface":
            return kind === "sphere" || arg instanceof revolution_object;
        case "shell":
            return accepts(arg, "surface") || arg instanceof solid_part_object;
        case "cylinder":
            return arg instanceof revolution_object && !arg.cone;
        case "meetable":
            return (
                accepts(arg, "surface") ||
                arg instanceof surface_object ||
                arg instanceof parametric_surface_object
            );
        case "slider":
            return arg instanceof expression_object && arg.isCursor;
        case "transformable":
            return (
                accepts(arg, "invertible") ||
                ["plane", "sphere"].includes(kind) ||
                arg instanceof polyhedron_object
            );
        case "invertible":
            return (
                ["point", "line", "circle", "polygon", "conic"].includes(
                    kind,
                ) ||
                arg instanceof plotted_object ||
                arg instanceof locus_object ||
                (arg instanceof list_object && isListed(arg))
            );
        case "listed":
            return (
                arg instanceof list_object &&
                isListed(arg) &&
                arg.nature !== "point" &&
                !arg.embedded
            );
        case "readable":
            return readable(arg);
        case "points":
            return (
                arg instanceof list_object &&
                arg.nature === "point" &&
                !(arg instanceof point_list_object && arg.nested)
            );
        case "lists":
            return arg instanceof point_list_object && arg.nested;
        default:
            return kind === param;
    }
}

// What the intersection tool takes: a curve, a surface or a plane a line
// meets, or a solid.
export const crossable = (object: construction_object): boolean =>
    accepts(object, "intersectable") ||
    accepts(object, "meetable") ||
    accepts(object, "plane") ||
    accepts(object, "polyhedron");

// Whether the editor makes the points where they meet: two curves, or a
// line and a sphere, a cylinder, a cone or a plane.
export const meet = (a: construction_object, b: construction_object) =>
    (accepts(a, "intersectable") && accepts(b, "intersectable")) ||
    (accepts(a, "line") && (accepts(b, "meetable") || accepts(b, "plane"))) ||
    ((accepts(a, "meetable") || accepts(a, "plane")) && accepts(b, "line"));

// Whether the intersection tool makes the line or the curve where they
// meet: two planes, a plane and a solid, or two solids, not polyhedra both.
export function cuts(a: construction_object, b: construction_object): boolean {
    const [planes, solids] = (["plane", "solid"] as const).map(
        (param) => [a, b].filter((object) => accepts(object, param)).length,
    );
    return (
        planes + solids === 2 &&
        !(accepts(a, "polyhedron") && accepts(b, "polyhedron"))
    );
}

// What the intersection tool takes after a first object.
export const joins = (a: construction_object, b: construction_object) =>
    meet(a, b) || cuts(a, b);

// What a formula reads by name (see READABLE in dgp_commands.ts).
export const readable = (object: construction_object): boolean =>
    object instanceof plotted_object ||
    // Called: a surface as a function of x and y, a solid by meet.
    accepts(object, "meetable") ||
    (object instanceof list_object && object.nature === "point") ||
    ["point", "line", "circle", "conic", "polygon", "number", "angle"].includes(
        kindOf(object),
    );

const isIndex = (value: unknown): value is DgoRef =>
    (Number.isInteger(value) && (value as number) >= 0) ||
    (Array.isArray(value) &&
        value.length === 3 &&
        ["side", "vertex", "face"].includes(value[0]) &&
        Number.isInteger(value[1]) &&
        value[1] >= 0 &&
        Number.isSafeInteger(value[2]) &&
        value[2] >= 1) ||
    // An object written in the definition, unlike a formula and its names.
    (Array.isArray(value) &&
        value.length === 2 &&
        typeof value[0] === "string" &&
        (typeof value[1] !== "object" || Array.isArray(value[1])));

// The item of rank n of a list, from 1, as GeoGebra's L(n): a formula
// reading the list, L[(n)-1], and L[(i)-1][(j)-1] in a list of lists, the
// rank of a point list's formula once the line is read.
function element(list: Param, tag: string, ranks = 1): Overload {
    return {
        params: [list, ...Array<Param>(ranks).fill("real")],
        tag,
        encode: ([list, ...ranks], index) => {
            const { name } = list as construction_object;
            let refs: Record<string, DgoRef> = {
                [name]: index(list as never),
            };
            const source = ranks
                .map((rank) => {
                    const value = realParameter(rank, index);
                    const [source, own] =
                        typeof value === "object"
                            ? (value as [string, Record<string, DgoRef>])
                            : [String(value), {}];
                    refs = { ...own, ...refs };
                    return `[(${source})-1]`;
                })
                .join("");
            return [[`${formatName(name)}${source}`, refs]];
        },
    };
}

// Objects only, the entry listing them in this order of the arguments.
function objects(tag: string, params: Param[], order?: number[]): Overload {
    const positions = order ?? params.map((_, index) => index);
    return {
        params,
        tag,
        encode: (args, index) =>
            positions.map((position) => index(args[position] as never)),
        decode: (parameters, at) => {
            if (
                !Array.isArray(parameters) ||
                parameters.length !== params.length ||
                !parameters.every(isIndex)
            )
                return null;
            const args: Arg[] = [];
            positions.forEach(
                (position, k) => (args[position] = at(parameters[k])),
            );
            return args;
        },
    };
}

// A solid's disk, at A (0) or at B (1).
function disk(param: Param, top: number): Overload {
    return {
        params: [param],
        tag: "Disk",
        encode: ([solid], index) => [index(solid as construction_object), top],
        decode: (parameters, at) => {
            const [solid, end] = parameters as [number, number];
            return end === top ? [at(solid)] : null;
        },
    };
}

// Of a segment, its ends.
function ofSegment(tag: string): Overload {
    return {
        params: ["segment"],
        tag,
        encode: ([segment], index) => {
            const { P1, P2, parents } = segment as two_points_line_object;
            // Itself when its ends are a part's or what it computes, or
            // written in its line.
            return !parents.includes(P1) || P1.embedded || P2.embedded
                ? [index(segment as construction_object)]
                : [index(P1), index(P2)];
        },
        decode: (parameters, at) =>
            Array.isArray(parameters) &&
            parameters.length === 1 &&
            isIndex(parameters[0])
                ? [at(parameters[0])]
                : null,
    };
}

// An expression, a formula of its name alone.
function realParameter(
    arg: Arg,
    index: (object: construction_object) => DgoRef,
): unknown {
    if (typeof arg === "number") return arg;
    if (!(arg instanceof FormulaArg)) {
        const object = arg as construction_object;
        return [formatName(object.name), { [object.name]: index(object) }];
    }
    const { source, refs } = arg;
    return refs.size
        ? [
              source,
              Object.fromEntries(
                  [...refs].map(([name, object]) => [name, index(object)]),
              ),
          ]
        : source;
}

// A number, also written as a formula, or an object read by name.
function realArgument(parameter: unknown, at: (index: DgoRef) => Arg): Arg {
    if (typeof parameter === "number") return parameter;
    if (typeof parameter === "string")
        return STYLE_NUMBER.test(parameter)
            ? Number(parameter)
            : new FormulaArg(parameter, new Map());
    const [source, refs] = parameter as [string, Record<string, DgoRef>];
    const [name, ...others] = Object.keys(refs);
    return !others.length && source === formatName(name)
        ? at(refs[name])
        : new FormulaArg(
              source,
              new Map(
                  Object.entries(refs).map(([ref, index]) => [
                      ref,
                      at(index) as construction_object,
                  ]),
              ),
          );
}

function textParameter(
    { text, refs }: TextArg,
    index: (object: construction_object) => DgoRef,
): unknown {
    return refs.size
        ? [
              text,
              Object.fromEntries(
                  [...refs].map(([name, object]) => [name, index(object)]),
              ),
          ]
        : text;
}

function textArgument(
    parameter: unknown,
    at: (index: DgoRef) => Arg,
    html = false,
): TextArg {
    const [text, refs = {}] =
        typeof parameter === "string"
            ? [parameter]
            : (parameter as [string, Record<string, DgoRef>]);
    return new TextArg(
        text,
        new Map(
            Object.entries(refs).map(([name, index]) => [
                name,
                at(index) as construction_object,
            ]),
        ),
        html,
    );
}

const isLine = (arg: Arg) =>
    typeof arg !== "number" &&
    !(arg instanceof FormulaArg) &&
    !(arg instanceof TextArg) &&
    kindOf(arg) === "line";

// The intersection of rank n, from 1, not of two lines.
const numbered = (params: Param[]): Overload => ({
    params,
    tag: "Int",
    encode: ([a, b, n], index) => [
        index(a as construction_object),
        index(b as construction_object),
        (n as number) - 1,
    ],
    decode: (parameters, at) => {
        const [a, b, order, away] = parameters as number[];
        return away === undefined ? [at(a), at(b), order + 1] : null;
    },
});

const besides = (params: Param[]): Overload => ({
    params: [...params, "number", "point", "point"],
    tag: "Int",
    encode: ([a, b, n, i, j], index) => [
        index(a as construction_object),
        index(b as construction_object),
        (n as number) - 1,
        index(i as construction_object),
        index(j as construction_object),
    ],
    decode: (parameters, at) => {
        const [a, b, order, i, j] = parameters as number[];
        return j === undefined ? null : [at(a), at(b), order + 1, at(i), at(j)];
    },
});

// An element of a list of objects, whose kind its entry ends with.
const listElement: Overload = {
    ...withReal("El", ["listed"]),
    decode: (parameters, at) => {
        const [list, rank] = parameters as unknown[];
        return isIndex(list) ? [at(list), realArgument(rank, at)] : null;
    },
};

// Objects, then a number.
function withReal(tag: string, params: Param[]): Overload {
    return {
        params: [...params, "real"],
        tag,
        encode: (args, index) => [
            ...args
                .slice(0, -1)
                .map((arg) => index(arg as construction_object)),
            realParameter(args[params.length], index),
        ],
        decode: (parameters, at) => {
            if (
                !Array.isArray(parameters) ||
                parameters.length !== params.length + 1
            )
                return null;
            const objects = parameters.slice(0, -1);
            if (!objects.every(isIndex)) return null;
            return [
                ...objects.map(at),
                realArgument(parameters[params.length], at),
            ];
        },
    };
}

// A function's curve, then numbers.
function ofGraph(tag: string, count: number): Overload {
    return {
        params: ["graph", ...Array<Param>(count).fill("real")],
        tag,
        encode: ([f, ...values], index) => [
            index(f as construction_object),
            ...values.map((value) => realParameter(value, index)),
        ],
        decode: (parameters, at) => {
            const [f, ...values] = parameters as unknown[];
            return [
                at(f as DgoRef),
                ...values.map((value) => realArgument(value, at)),
            ];
        },
    };
}

// Around the origin, an axis, or the axis through a point parallel to a
// line, as GeoGebra's Rotate(obj, a), Rotate(obj, a, d) and
// Rotate(obj, a, A, d): its center, the object, the angle and its axis.
function rotation(center: boolean, axis: boolean): Overload {
    const params: Param[] = [
        ...(center ? ["point" as const] : []),
        ...(axis ? ["line" as const] : []),
    ];
    return {
        params: [...params, "transformable", "real"],
        tag: "Rot",
        encode: (args, index) => {
            const [o, d] = (center ? args : [null, ...args]).map(
                (arg) => arg && index(arg as construction_object),
            );
            return [
                o,
                index(args[params.length] as construction_object),
                realParameter(args[params.length + 1], index),
                ...(axis ? [d] : []),
            ];
        },
        decode: (parameters, at) => {
            if (
                !Array.isArray(parameters) ||
                parameters.length !== (axis ? 4 : 3) ||
                (parameters[0] !== null) !== center
            )
                return null;
            const [o, source, angle, d] = parameters;
            const objects = [...(center ? [o] : []), ...(axis ? [d] : [])];
            if (![...objects, source].every(isIndex)) return null;
            return [...objects.map(at), at(source), realArgument(angle, at)];
        },
    };
}

// Objects, then a side, 1 or -1.
const sided = (tag: string, params: Param[]): Overload => ({
    params: [...params, "number"],
    tag,
    encode: (args, index) => [
        ...args.slice(0, -1).map((arg) => index(arg as construction_object)),
        args[params.length],
    ],
    decode: (parameters, at) => {
        const values = parameters as number[];
        return [...values.slice(0, -1).map(at), values[params.length]];
    },
});

// The regular polyhedra's commands, by their first form's tag.
export const REGULAR_SOLIDS: Record<string, string> = {
    Cube: "Cube",
    Tetr: "Tetrahedron",
    Octa: "Octahedron",
    Dode: "Dodecahedron",
    Icos: "Icosahedron",
};

// A center of a triangle, of Kimberling's number n (see
// triangle_center_object.ts).
const center = (n: number): Overload => ({
    params: ["point", "point", "point"],
    tag: "TC",
    encode: (args, index) => [
        ...args.map((arg) => index(arg as construction_object)),
        n,
    ],
    decode: (parameters, at) => {
        const [a, b, c, kind] = parameters as number[];
        return kind === n ? [at(a), at(b), at(c)] : null;
    },
});

// A conic's center, or its n-th focus or vertex, in GeoGebra's order (see
// conic_point_object.ts).
function conicPoint(prefix: "C" | "F" | "V"): Overload {
    const center = prefix === "C";
    return {
        params: center ? ["focal"] : ["focal", "number"],
        tag: "CnP",
        encode: ([conic, n], index) => [
            index(conic as construction_object),
            center ? prefix : `${prefix}${n}`,
        ],
        decode: (parameters, at) => {
            const [conic, which] = parameters as [DgoRef, string];
            if (which[0] !== prefix) return null;
            return center ? [at(conic)] : [at(conic), Number(which.slice(1))];
        },
    };
}

// The tangent tool's only form, kept out of the commands: `Tangent(P, c)`
// would begin `Tangent(P, c, n)`. A circle or a conic gets its first tangent,
// which the line changes.
export const TANGENT_TOOL: Overload = {
    params: ["point", "touchable"],
    tag: "Tan",
    encode: ([point, support], index) => [
        index(point as construction_object),
        index(support as construction_object),
        ...(support instanceof plotted_object ? [] : [0]),
    ],
};

// Its vertex, side or face k, k a formula, or a number but on a line of its
// own for a polygon's (see polygon_part.ts).
const nth = (kind: PartKind, owner: Param): Overload => ({
    params: [owner, "real"],
    tag: "Nth",
    encode: ([owner, k], index) => [
        kind,
        index(owner as construction_object),
        realParameter(k, index),
    ],
    decode: (parameters, at) => {
        const [part, owner, k] = parameters as [string, DgoRef, unknown];
        return part === kind ? [at(owner), realArgument(k, at)] : null;
    },
});

export const COMMANDS: Command[] = [
    {
        name: "Side",
        reference: true,
        overloads: [
            // On a line of its own, the segment from its vertex k - 1 to
            // its vertex k, the first when k is its number of sides, as
            // GeoGebra's sides of a polygon of a slider's n (see
            // vertex_object.ts).
            {
                params: ["polygon", "number"],
                tag: "Seg",
                encode: ([polygon, k], index) => {
                    const owner = index(polygon as construction_object);
                    return [
                        ["Vtx", [owner, (k as number) - 1]],
                        ["Vtx", [owner, k, 1]],
                    ];
                },
                decode: (parameters, at) => {
                    const [start, end] = parameters as unknown[];
                    if (!Array.isArray(end) || end[0] !== "Vtx") return null;
                    const [polygon, k, wrap] = end[1] as number[];
                    if (!wrap) return null;
                    const owner = at(polygon) as polygon_object;
                    const first = at(start as DgoRef);
                    return first === owner.vertices[k - 1] ||
                        (first instanceof vertex_object &&
                            first.polygon === owner &&
                            first.rank === k - 1 &&
                            !first.wrap)
                        ? [owner, k]
                        : null;
                },
            },
            nth("side", "faceted"),
            { params: ["polygon", "number"], tag: "", encode: () => null },
        ],
    },
    {
        name: "Face",
        reference: true,
        overloads: [nth("face", "polyhedron")],
    },
    {
        name: "Point",
        overloads: [
            {
                params: ["path", "number"],
                tag: "On",
                encode: ([support, t], index) => [
                    index(support as construction_object),
                    t,
                ],
                decode: (parameters, at) => {
                    const [support, t] = parameters as unknown[];
                    return typeof t === "number"
                        ? [at(support as number), t]
                        : null;
                },
            },
            {
                params: ["outline", "number", "number"],
                tag: "On",
                encode: ([support, a, b], index) => [
                    index(support as construction_object),
                    [a, b],
                ],
                decode: (parameters, at) => {
                    const [support, t] = parameters as unknown[];
                    return Array.isArray(t) && t.length === 2
                        ? [at(support as number), t[0], t[1]]
                        : null;
                },
            },
            {
                params: ["shell", "number", "number", "number"],
                tag: "On",
                encode: ([support, x, y, z], index) => [
                    index(support as construction_object),
                    [x, y, z],
                ],
                decode: (parameters, at) => {
                    const [support, t] = parameters as unknown[];
                    return Array.isArray(t) && t.length === 3
                        ? [at(support as number), t[0], t[1], t[2]]
                        : null;
                },
            },
        ],
    },
    {
        name: "FixedPoint",
        overloads: [2, 3].map((count) => ({
            params: Array(count).fill("number"),
            tag: "Fix",
            encode: (args) => args,
            decode: (parameters) =>
                (parameters as number[]).length === count
                    ? (parameters as number[])
                    : null,
        })),
    },
    {
        name: "Midpoint",
        overloads: [objects("Mid", ["point", "point"]), ofSegment("Mid")],
    },
    // The n-th directrix of a conic, through a point of it and another one
    // unit further (see conic_point_object.ts): before Line, which would
    // write those points.
    {
        name: "Directrix",
        overloads: [
            {
                params: ["focal", "number"],
                tag: "Line",
                encode: ([conic, n], index) =>
                    ["D", "E"].map((point) => [
                        "CnP",
                        [index(conic as construction_object), `${point}${n}`],
                    ]),
                decode: (parameters, at) => {
                    const [d, e] = parameters as [string, [DgoRef, string]][];
                    const n = d?.[0] === "CnP" && /^D\d$/.test(d[1][1]);
                    return n &&
                        JSON.stringify(e) ===
                            JSON.stringify(["CnP", [d[1][0], `E${d[1][1][1]}`]])
                        ? [at(d[1][0]), Number(d[1][1][1])]
                        : null;
                },
            },
        ],
    },
    {
        name: "Line",
        overloads: [objects("Line", ["point", "point"])],
    },
    {
        name: "Segment",
        overloads: [objects("Seg", ["point", "point"])],
    },
    {
        name: "Ray",
        overloads: [objects("Ray", ["point", "point"])],
    },
    {
        name: "Vector",
        overloads: [objects("Vec", ["point", "point"])],
    },
    {
        name: "Parallel",
        overloads: [objects("Par", ["point", "line"], [1, 0])],
    },
    // In space, also orthogonal to a plane.
    {
        name: "Perpendicular",
        overloads: [
            objects("Perp", ["point", "line"], [1, 0]),
            objects("Nrm", ["point", "plane"], [1, 0]),
            // The tool's, in space.
            { params: ["point", "linear"], tag: "", encode: () => null },
        ],
    },
    {
        name: "PerpendicularBisector",
        overloads: [objects("Med", ["point", "point"]), ofSegment("Med")],
    },
    {
        name: "AngleBisector",
        overloads: [objects("Bis", ["point", "point", "point"])],
    },
    // The ray from O turned from A by an angle, in the figure's unit, written
    // counterclockwise: a number stored is in degrees, clockwise when the
    // flag is 0.
    {
        name: "FixedAngle",
        overloads: [
            {
                params: ["point", "point", "real"],
                tag: "FA",
                encode: ([a, o, angle], index) => [
                    index(a as construction_object),
                    index(o as construction_object),
                    typeof angle === "number"
                        ? String(angle)
                        : realParameter(angle, index),
                    1,
                ],
                decode: (parameters, at) => {
                    const [a, o, angle, trigo] = parameters as unknown[];
                    if (!isIndex(a) || !isIndex(o)) return null;
                    const sign = trigo ? "" : "-";
                    if (typeof angle === "number")
                        return [
                            at(a),
                            at(o),
                            new FormulaArg(`${sign}${angle}°`, new Map()),
                        ];
                    const arg = realArgument(angle, at);
                    return [
                        at(a),
                        at(o),
                        trigo
                            ? arg
                            : typeof arg === "number"
                              ? -arg
                              : arg instanceof FormulaArg
                                ? new FormulaArg(`-(${arg.source})`, arg.refs)
                                : new FormulaArg(
                                      `-${formatName((arg as construction_object).name)}`,
                                      new Map([
                                          [
                                              (arg as construction_object).name,
                                              arg as construction_object,
                                          ],
                                      ]),
                                  ),
                    ];
                },
            },
        ],
    },
    {
        name: "Circle",
        overloads: [
            objects("Cir", ["point", "point"]),
            withReal("C1", ["point"]),
            // In space: of radius r around a line, or orthogonal to a
            // plane; of axis d through P.
            {
                params: ["point", "real", "linear"],
                tag: "C1",
                encode: ([center, r, axis], index) => [
                    index(center as construction_object),
                    realParameter(r, index),
                    index(axis as construction_object),
                ],
                decode: (parameters, at) => {
                    const [center, r, axis] = parameters as unknown[];
                    return axis === undefined
                        ? null
                        : [
                              at(center as number),
                              realArgument(r, at),
                              at(axis as number),
                          ];
                },
            },
            objects("CAx", ["line", "point"]),
        ],
    },
    {
        name: "Circumcircle",
        overloads: [
            objects("C3p", ["point", "point", "point"]),
            objects("C3s", ["point", "point", "point"]),
        ],
    },
    {
        name: "Compass",
        overloads: [objects("C3", ["point", "point", "point"])],
    },
    // Of a circle or a conic, from P to Q counterclockwise.
    {
        name: "Arc",
        overloads: [
            objects("Arc", ["point", "point", "point"]),
            objects("Arcs", ["point", "point", "point"]),
            objects("QArc", ["tangible", "point", "point"]),
        ],
    },
    {
        name: "Sector",
        overloads: [
            objects("Sec", ["point", "point", "point"]),
            objects("Secs", ["point", "point", "point"]),
            objects("QSec", ["tangible", "point", "point"]),
        ],
    },
    // Of center M, from A to the ray [MB), counterclockwise; in space, the
    // arc of the angle AMB.
    {
        name: "CenterArc",
        overloads: [
            objects("CArc", ["point", "point", "point"]),
            objects("CArcs", ["point", "point", "point"]),
        ],
    },
    {
        name: "CenterSector",
        overloads: [
            objects("CSec", ["point", "point", "point"]),
            objects("CSecs", ["point", "point", "point"]),
        ],
    },
    // On the left of AB; in plane p, around its normal, p first so that
    // (A, B) doesn't begin it.
    {
        name: "Semicircle",
        overloads: [
            objects("Semi", ["point", "point"]),
            objects("Semi", ["plane", "point", "point"], [1, 2, 0]),
        ],
    },
    {
        name: "Center",
        overloads: [objects("Ctr", ["circle"]), conicPoint("C")],
    },
    { name: "Focus", overloads: [conicPoint("F")] },
    // P moved by the unit vector of a line's direction.
    { name: "DirectionPoint", overloads: [objects("DirP", ["line", "point"])] },
    { name: "Incenter", overloads: [center(1)] },
    { name: "Centroid", overloads: [center(2)] },
    { name: "Circumcenter", overloads: [center(3)] },
    { name: "Orthocenter", overloads: [center(4)] },
    { name: "NinePointCenter", overloads: [center(5)] },
    // Of rank k, from 1.
    {
        name: "Vertex",
        overloads: [
            {
                params: ["faceted", "number"],
                tag: "Vtx",
                encode: ([polygon, k], index) => [
                    index(polygon as construction_object),
                    (k as number) - 1,
                ],
                // Not a wrapping one, which only the import makes.
                decode: (parameters, at) => {
                    const [polygon, rank, wrap] = parameters as number[];
                    return wrap ? null : [at(polygon), rank + 1];
                },
            },
            conicPoint("V"),
            // GeoGebra's other order, written as the first.
            {
                params: ["number", "faceted"],
                tag: "Vtx",
                encode: ([k, polygon], index) => [
                    index(polygon as construction_object),
                    (k as number) - 1,
                ],
            },
            nth("vertex", "faceted"),
        ],
    },
    // Through P, the first or the second to a circle or a conic, or to a
    // function's curve, also at an abscissa.
    {
        name: "Tangent",
        overloads: [
            {
                params: ["point", "tangible", "number"],
                tag: "Tan",
                encode: ([point, curve, n], index) => [
                    index(point as construction_object),
                    index(curve as construction_object),
                    (n as number) - 1,
                ],
                decode: (parameters, at) => {
                    const [point, curve, branch] = parameters as number[];
                    return branch === undefined
                        ? null
                        : [at(point), at(curve), branch + 1];
                },
            },
            objects("Tan", ["point", "plotted"]),
            {
                params: ["real", "graph"],
                tag: "TanX",
                encode: ([x, curve], index) => [
                    realParameter(x, index),
                    index(curve as construction_object),
                ],
                decode: (parameters, at) => {
                    const [x, curve] = parameters as unknown[];
                    return [realArgument(x, at), at(curve as DgoRef)];
                },
            },
            // GeoGebra's other order, written as the first.
            {
                params: ["tangible", "point", "number"],
                tag: "Tan",
                encode: ([curve, point, n], index) => [
                    index(point as construction_object),
                    index(curve as construction_object),
                    (n as number) - 1,
                ],
            },
            objects("Tan", ["plotted", "point"], [1, 0]),
        ],
    },
    {
        name: "Intersection",
        overloads: [
            {
                params: ["line", "line"],
                tag: "Int",
                encode: ([a, b], index) => [
                    index(a as construction_object),
                    index(b as construction_object),
                    0,
                ],
                // Two lines meet once, whatever the order.
                decode: (parameters, at) => {
                    const [a, b, , away] = parameters as number[];
                    const args = [at(a), at(b)];
                    return away === undefined && args.every(isLine)
                        ? args
                        : null;
                },
            },
            numbered(["curved", "intersectable", "number"]),
            numbered(["line", "curved", "number"]),
            // Of a line and a sphere, a cylinder, a cone or a surface, of
            // rank n from 1.
            {
                params: ["line", "meetable", "number"],
                tag: "CyI",
                encode: ([line, surface, n], index) => [
                    index(line as construction_object),
                    index(surface as construction_object),
                    (n as number) - 1,
                ],
                decode: (parameters, at) => {
                    const [line, surface, order] = parameters as number[];
                    return [at(line), at(surface), order + 1];
                },
            },
            {
                params: ["meetable", "line", "number"],
                tag: "CyI",
                encode: ([surface, line, n], index) => [
                    index(line as construction_object),
                    index(surface as construction_object),
                    (n as number) - 1,
                ],
            },
            objects("PlI", ["line", "plane"]),
            objects("PlPl", ["plane", "plane"]),
            objects("SphC", ["sphere", "sphere"]),
            // The curve where a cylinder, a cone or a polyhedron meets a
            // sphere, a cylinder or a cone.
            objects("CyC", ["revolution", "sphere"]),
            objects("CyC", ["revolution", "revolution"]),
            objects("CyC", ["polyhedron", "sphere"]),
            objects("CyC", ["polyhedron", "revolution"]),
            objects("CyC", ["sphere", "revolution"], [1, 0]),
            objects("CyC", ["sphere", "polyhedron"], [1, 0]),
            objects("CyC", ["revolution", "polyhedron"], [1, 0]),
            objects("PlI", ["plane", "line"], [1, 0]),
        ],
    },
    {
        name: "OtherIntersection",
        overloads: [
            {
                params: ["intersectable", "intersectable", "point"],
                tag: "Int",
                encode: ([a, b, away], index) => [
                    index(a as construction_object),
                    index(b as construction_object),
                    0,
                    index(away as construction_object),
                ],
                // The order only matters while the point is undefined.
                decode: (parameters, at) => {
                    const [a, b, , away, alsoAway] = parameters as number[];
                    return away === undefined || alsoAway !== undefined
                        ? null
                        : [at(a), at(b), at(away)];
                },
            },
            // Of a conic and a circle or a conic, besides two of their
            // points I and J: n, 1 or 2, I on the left from the first to
            // the second.
            besides(["conic", "tangible"]),
            besides(["tangible", "conic"]),
        ],
    },
    // Of n sides on [AB].
    {
        name: "RegularPolygon",
        overloads: [
            {
                params: ["point", "point", "number"],
                tag: "RegP",
                encode: ([a, b, n], index) => [
                    index(a as construction_object),
                    index(b as construction_object),
                    n,
                ],
                decode: (parameters, at) => {
                    const [a, b, n] = parameters as number[];
                    return [at(a), at(b), n];
                },
            },
            // Of a slider's number of sides.
            withReal("RegP", ["point", "point"]),
        ],
    },
    {
        name: "Polygon",
        overloads: [
            {
                params: ["point", "point", "point"],
                variadic: true,
                tag: "Poly",
                encode: (args, index) => args.map(index as never),
                decode: (parameters, at) =>
                    Array.isArray(parameters) && parameters.every(isIndex)
                        ? parameters.map(at)
                        : null,
            },
            objects("PolyL", ["points"]),
        ],
    },
    {
        name: "Angle",
        overloads: [objects("Ang", ["point", "point", "point"])],
    },
    {
        name: "Reflect",
        overloads: [
            objects("Sym", ["point", "transformable"]),
            objects("Refl", ["line", "transformable"]),
        ],
    },
    // The transformation first, then the point or the object it maps, as
    // in DGPad: around O by an angle, of center O and ratio k, by u.
    {
        name: "Rotation",
        overloads: [
            withReal("Rot", ["point", "transformable"]),
            rotation(false, false),
            rotation(false, true),
            rotation(true, true),
        ],
    },
    {
        name: "Dilation",
        overloads: [
            withReal("Dil", ["point", "transformable"]),
            // Of center the origin, as GeoGebra's Dilate(obj, k).
            {
                params: ["transformable", "real"],
                tag: "Dil",
                encode: ([source, k], index) => [
                    null,
                    index(source as construction_object),
                    realParameter(k, index),
                ],
                decode: (parameters, at) => {
                    const [center, source, k] = parameters as unknown[];
                    return center === null && isIndex(source)
                        ? [at(source), realArgument(k, at)]
                        : null;
                },
            },
        ],
    },
    {
        name: "Translation",
        overloads: [
            objects("Tra", ["vector", "transformable"]),
            {
                params: ["shift", "transformable"],
                tag: "Tra",
                // A point written in the line, as the formula it holds.
                encode: ([shift, object], index) => {
                    const point = shift as formula_point_object;
                    return [
                        shift instanceof FormulaArg
                            ? realParameter(shift, index)
                            : point.embedded && point.formula
                              ? realParameter(
                                    new FormulaArg(
                                        formulaSource(point.formula),
                                        point.refs,
                                    ),
                                    index,
                                )
                              : index(point),
                        index(object as construction_object),
                    ];
                },
                decode: (parameters, at) => {
                    if (!Array.isArray(parameters) || parameters.length !== 2)
                        return null;
                    const [shift, object] = parameters;
                    return isIndex(object)
                        ? [
                              isIndex(shift)
                                  ? at(shift)
                                  : realArgument(shift, at),
                              at(object),
                          ]
                        : null;
                },
            },
        ],
    },
    // A line or a circle through the center, mapped to a line, is marked.
    {
        name: "Inversion",
        overloads: [
            {
                params: ["circle", "invertible"],
                tag: "Inv",
                encode: ([circle, object], index) => [
                    index(circle as construction_object),
                    index(object as construction_object),
                    ...(object instanceof point_object ||
                    !straightImage(
                        circle as primitive_circle_object,
                        object as construction_object,
                    )
                        ? []
                        : [1]),
                ],
                decode: (parameters, at) =>
                    Array.isArray(parameters) &&
                    [2, 3].includes(parameters.length) &&
                    isIndex(parameters[0]) &&
                    isIndex(parameters[1])
                        ? [at(parameters[0]), at(parameters[1])]
                        : null,
            },
        ],
    },
    {
        name: "Conic",
        overloads: [objects("Quad", Array(5).fill("point"))],
    },
    {
        name: "Ellipse",
        overloads: [
            objects("Ell", ["point", "point", "point"]),
            withReal("Ell1", ["point", "point"]),
        ],
    },
    {
        name: "Hyperbola",
        overloads: [
            objects("Hyp", ["point", "point", "point"]),
            withReal("Hyp1", ["point", "point"]),
        ],
    },
    { name: "Parabola", overloads: [objects("Prb", ["point", "line"])] },
    {
        name: "Sphere",
        overloads: [
            objects("Sph", ["point", "point"]),
            withReal("Sph1", ["point"]),
        ],
    },
    // Solids: of axis AB and radius r, the regular polyhedra on the face
    // ABC… of plane ABC, or parallel to a plane or horizontal, on the side of
    // its normal or up (1) or the other (-1), a prism or a pyramid on a
    // polygon.
    { name: "Cylinder", overloads: [withReal("Cyl", ["point", "point"])] },
    { name: "Cone", overloads: [withReal("Cone", ["point", "point"])] },
    // The disk of a cylinder or a cone at A, and that of a cylinder at B.
    { name: "Bottom", overloads: [disk("revolution", 0)] },
    { name: "Top", overloads: [disk("cylinder", 1)] },
    ...Object.entries(REGULAR_SOLIDS).map(([tag, name]) => ({
        name,
        overloads: [
            objects(tag, ["point", "point", "point"]),
            sided(`${tag.slice(0, 3)}P`, ["point", "point", "planar"]),
            sided(`${tag.slice(0, 3)}Z`, ["point", "point"]),
        ],
    })),
    // On a polygon, by a point or of a height h.
    {
        name: "Prism",
        overloads: [
            objects("Prsm", ["polygon", "point"]),
            withReal("PrsH", ["polygon"]),
        ],
    },
    {
        name: "Pyramid",
        overloads: [
            objects("Pyr", ["polygon", "point"]),
            withReal("PyrH", ["polygon"]),
        ],
    },
    // Through three points, or a point and a line; through a point,
    // parallel to a plane or orthogonal to a line.
    {
        name: "Plane",
        overloads: [
            objects("Pl", ["point", "point", "point"]),
            objects("PlL", ["point", "line"]),
        ],
    },
    { name: "ParallelPlane", overloads: [objects("PlP", ["point", "plane"])] },
    {
        name: "OrthogonalPlane",
        overloads: [objects("PlO", ["point", "line"])],
    },
    // By a plane: a sphere's circle, a cylinder's or a cone's conic, a
    // polyhedron's polygon. The intersection tool makes them too (see
    // intersections in main.ts). The menu's tool takes any solid, its form
    // being that of the arguments (see formOf in main.ts).
    {
        name: "Section",
        overloads: [
            objects("SphC", ["sphere", "plane"]),
            objects("CyS", ["revolution", "plane"]),
            objects("PlS", ["polyhedron", "plane"], [1, 0]),
            { params: ["solid", "plane"], tag: "", encode: () => null },
            objects("SphC", ["plane", "sphere"], [1, 0]),
            objects("CyS", ["plane", "revolution"], [1, 0]),
            objects("PlS", ["plane", "polyhedron"]),
            // By the segments A1B1, A2B2…, its vertices in their order, as
            // GeoGebra's section of a pyramid.
            {
                params: ["plane", ...Array<Param>(6).fill("point")],
                variadic: true,
                tag: "PlS",
                encode: (args, index) =>
                    args.map((arg) => index(arg as construction_object)),
                decode: (parameters, at) =>
                    (parameters as DgoRef[]).length > 2
                        ? (parameters as DgoRef[]).map(at)
                        : null,
            },
        ],
    },
    // On the side of a point, or on that of the plane's normal (1) or the
    // other (2).
    {
        name: "Part",
        overloads: [
            objects("Part", ["cuttable", "plane", "point"]),
            sided("Part1", ["cuttable", "plane"]),
        ],
    },
    // Unfolded by f, from 0 (folded) to 1 (flat).
    { name: "Net", overloads: [withReal("Net", ["polyhedron"])] },
    // GeoGebra's: a vertex A of a net unfolded by f, turned around the edge
    // OE of its face (C a point of it) towards the parent face (Q one of
    // its), then around those of each ancestor (see net_vertex_object.ts).
    {
        name: "NetVertex",
        overloads: [false, true].map((turned): Overload => ({
            params: turned
                ? ["point", "real", "point", "point", "point", "point"]
                : ["point", "real"],
            variadic: turned,
            tag: "NetV",
            encode: ([vertex, f, ...turns], index) => [
                index(vertex as construction_object),
                realParameter(f, index),
                ...turns.map((point) => index(point as construction_object)),
            ],
            decode: (parameters, at) => {
                const [vertex, f, ...turns] = parameters as DgoRef[];
                return !turns.length === !turned
                    ? [at(vertex), realArgument(f, at), ...turns.map(at)]
                    : null;
            },
        })),
    },
    // A point of t, for t from a to b: see parametricCurve in figure.ts.
    {
        name: "Curve",
        overloads: [
            {
                params: ["readable", "number", "real", "real"],
                tag: "PCur",
                encode: () => null,
            },
        ],
    },
    // A point of u and v, for u from a to b and v from c to d: see
    // parametricSurface in figure.ts.
    {
        name: "Surface",
        overloads: [
            {
                params: [
                    "readable",
                    "number",
                    "real",
                    "real",
                    "number",
                    "real",
                    "real",
                ],
                tag: "PSurf",
                encode: () => null,
            },
        ],
    },
    {
        name: "Locus",
        // Of a point on a path, or of a slider from its min to its max.
        overloads: [
            objects("Loc", ["traced", "pointOn"]),
            objects("Loc", ["traced", "slider"]),
        ],
    },
    // The whole algebraic curve, by Giac (see algebraic_object.ts).
    {
        name: "LocusEquation",
        overloads: [objects("LocE", ["point", "pointOn"])],
    },
    { name: "Envelope", overloads: [objects("LocE", ["line", "pointOn"])] },
    // The points of an expression's value (see expression_list_object.ts).
    { name: "List", overloads: [objects("ELst", ["expression"])] },
    // A formula for a variable from a to b, by s: see sequence in
    // figure.ts.
    {
        name: "Sequence",
        overloads: [4, 5].map((count) => ({
            params: (
                ["readable", "number", "real", "real", "real"] as Param[]
            ).slice(0, count),
            tag: "Seq",
            encode: () => null,
        })),
    },
    // s, f(s), f(f(s))…: see iterationList in figure.ts.
    {
        name: "IterationList",
        overloads: [
            {
                params: ["readable", "number", "real", "real"],
                tag: "ItL",
                encode: () => null,
            },
        ],
    },
    // The point of rank n of a list, from 1, as GeoGebra's L(n): a formula
    // reading the list, the rank of a point list's formula once the line
    // is read.
    {
        name: "Element",
        overloads: [
            element("points", "Fp"),
            element("lists", "Fl"),
            element("lists", "Fp", 2),
            listElement,
        ],
    },
    // Of a point, shifted by an offset in pixels; a panel of HTML, framed;
    // an image of the figure, by its corners or at a place of the window.
    // What the line doesn't say is null, kept by a redefinition (see
    // keeping in figure.ts).
    {
        name: "Text",
        overloads: [
            {
                params: ["text", "point"],
                tag: "Txt",
                encode: ([text, point], index) => [
                    index(point as construction_object),
                    null,
                    textParameter(text as TextArg, index),
                ],
                decode: (parameters, at) => {
                    const [point, , text] = parameters as unknown[];
                    return [textArgument(text, at), at(point as number)];
                },
            },
        ],
    },
    {
        name: "Html",
        overloads: [
            {
                params: ["text"],
                tag: "Html",
                encode: ([text], index) => [
                    null,
                    null,
                    textParameter(text as TextArg, index),
                ],
                decode: (parameters, at) => [
                    textArgument((parameters as unknown[])[2], at, true),
                ],
            },
        ],
    },
    {
        name: "Image",
        overloads: [
            {
                params: ["point"],
                variadic: true,
                tag: "Img",
                encode: (corners, index) => [
                    null,
                    null,
                    null,
                    ...corners.map(index as never),
                ],
                decode: (parameters, at) => {
                    const corners = (parameters as unknown[]).slice(3);
                    return corners.every(isIndex) ? corners.map(at) : null;
                },
            },
            {
                params: ["number", "number"],
                tag: "Img",
                encode: (place) => [null, null, null, place],
                decode: (parameters) => {
                    const place = (parameters as unknown[])[3];
                    return Array.isArray(place) ? place : null;
                },
            },
        ],
    },
    // DGPad's button, of this caption, its program and its place written
    // by the editor (see buttonOverload in figure.ts).
    {
        name: "Button",
        overloads: [
            {
                params: ["text"],
                tag: "Btn",
                encode: ([caption]) => ({ t: (caption as TextArg).text }),
                decode: (parameters) => [
                    new TextArg((parameters as { t: string }).t, new Map()),
                ],
            },
        ],
    },
    // From a to b; on n intervals.
    { name: "Integral", overloads: [ofGraph("Itg", 2)] },
    { name: "LowerSum", overloads: [ofGraph("LSum", 3)] },
    { name: "UpperSum", overloads: [ofGraph("USum", 3)] },
    {
        name: "BoxPlot",
        overloads: [
            {
                params: ["real", "real", "real"],
                tag: "Box",
                encode: (args, index) =>
                    args.map((arg) => realParameter(arg, index)),
                decode: (parameters, at) =>
                    (parameters as unknown[]).map((parameter) =>
                        realArgument(parameter, at),
                    ),
            },
        ],
    },
    {
        name: "Slider",
        overloads: [
            {
                params: ["real", "real", "number"],
                // The expression's own keys, the others written by the
                // editor (see expressionOverload in figure.ts).
                tag: "Ex",
                style: { cB: 0, iB: 0 },
                encode: ([min, max, value], index) => ({
                    v: value,
                    mn: realParameter(min, index),
                    mx: realParameter(max, index),
                }),
                decode: (parameters, at) => {
                    const { v, mn, mx } = parameters as Record<string, unknown>;
                    if (
                        typeof v !== "number" ||
                        mn === undefined ||
                        mx === undefined
                    )
                        return null;
                    return [realArgument(mn, at), realArgument(mx, at), v];
                },
            },
        ],
    },
    // Worth 1 or 0, the object it redefines keeping its value. The objects it
    // shows are those whose condition it is, not its parents: `cB`, `iB` and
    // `shown` are given to `decode` by lineOf in figure.ts.
    {
        name: "Checkbox",
        overloads: [["text"], ["text", "any"]].map((params) => ({
            params: params as Param[],
            variadic: params.length > 1,
            tag: "Ex",
            style: { cB: 1, iB: 0 },
            kept: (value: number) => (value ? 1 : 0),
            encode: ([caption]: Arg[]) => ({
                t: (caption as TextArg).text,
                v: 1,
            }),
            decode: (parameters: unknown) => {
                const { cB, t, v, shown } = parameters as {
                    cB?: boolean;
                    t: string;
                    v: unknown;
                    shown?: construction_object[];
                };
                return cB && typeof v === "number"
                    ? [new TextArg(t, new Map()), ...shown!]
                    : null;
            },
        })),
    },
    {
        name: "InputField",
        overloads: [
            {
                params: ["text", "number"],
                tag: "Ex",
                style: { cB: 0, iB: 8 },
                encode: ([label, value]) => ({
                    t: (label as TextArg).text,
                    v: value,
                }),
                decode: (parameters) => {
                    const { iB, t, v } = parameters as {
                        iB?: number;
                        t: string;
                        v: unknown;
                    };
                    return iB && typeof v === "number"
                        ? [new TextArg(t, new Map()), v]
                        : null;
                },
            },
        ],
    },
    // The number of the choice, which the object it redefines keeps.
    {
        name: "Menu",
        overloads: [
            {
                params: ["text", "text"],
                variadic: true,
                tag: "Ex",
                style: { cB: 0, iB: 0 },
                kept: (value, [, ...choices]) =>
                    Math.min(Math.max(Math.round(value), 1), choices.length),
                encode: ([label, ...choices]) => ({
                    t: (label as TextArg).text,
                    v: 1,
                    mu: choices.map((choice) => (choice as TextArg).text),
                }),
                decode: (parameters) => {
                    const { t, mu } = parameters as {
                        t: string;
                        mu?: string[];
                    };
                    return mu
                        ? [t, ...mu].map((text) => new TextArg(text, new Map()))
                        : null;
                },
            },
        ],
    },
];

// The functions of the formulas that read objects, or numbers: those of
// DGPad (see FORMULA_ARITY in dgp_formula.ts).
const formulaFunction = (name: string, params: Param[], variadic = false) => ({
    name,
    formula: true,
    overloads: [{ params, variadic, tag: "", encode: () => null }],
});

export const FUNCTIONS: Command[] = [
    formulaFunction("d", ["point", "point"]),
    formulaFunction("x", ["point"]),
    formulaFunction("y", ["point"]),
    ...[
        "sqrt",
        "abs",
        "sin",
        "cos",
        "tan",
        "asin",
        "acos",
        "atan",
        "exp",
        "log",
        "floor",
        "ceil",
        "round",
        "Si",
        "Ci",
        "Ei",
        "erf",
    ].map((name) => formulaFunction(name, ["real"])),
    formulaFunction("atan2", ["real", "real"]),
    // The image of a point around a center, by an angle or a ratio.
    formulaFunction("rotate", ["point", "point", "real"]),
    formulaFunction("dilate", ["point", "point", "real"]),
    formulaFunction("min", ["real"], true),
    formulaFunction("max", ["real"], true),
    ...["mean", "median", "q1", "q3", "sd", "sampleSD"].map((name) =>
        formulaFunction(name, ["real"]),
    ),
    formulaFunction("eccentricity", ["conic"]),
];

// The computer algebra commands of the formulas (see CAS.md), named in the
// language as the catalog's.
const CAS = Object.keys(CAS_ARITY).map((name) =>
    formulaFunction(name, ["real"], CAS_ARITY[name as CasFn] > 1),
);
FUNCTIONS.push(...CAS);

export const commandName = (command: Command): string =>
    TEXTS.commands?.[command.name] ?? command.name;

// Names are compared without case nor accents, the marks of other scripts
// kept: Hindi's vowels.
const fold = (name: string): string =>
    name.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

// English names hold in every language. Commands of one name, as Midpoint
// and Center in German, are told apart by their arguments.
const BY_NAME = new Map<string, Command>();
for (const command of COMMANDS)
    for (const name of new Set(
        [command.name, commandName(command)].map(fold),
    )) {
        const known = BY_NAME.get(name);
        BY_NAME.set(
            name,
            known
                ? {
                      ...known,
                      overloads: [...known.overloads, ...command.overloads],
                  }
                : command,
        );
    }

// A formula's function, by its exact name.
export const findCommand = (name: string): Command | undefined =>
    BY_NAME.get(fold(name)) ??
    FUNCTIONS.find((command) => command.name === name);

export const isCommand = (name: string): boolean => BY_NAME.has(fold(name));

// Also those of a computer algebra view's lines only, not the formulas'.
export const CAS_LINE = [
    ...CAS,
    ...LINE_COMMANDS.map((name) => formulaFunction(name, ["real"], true)),
];

casNames.canonical = (name) =>
    CAS_LINE.find((command) =>
        [command.name, commandName(command)].some(
            (other) => fold(other) === fold(name),
        ),
    )?.name;

// A computer algebra command's name in the language.
export const casName = (name: string): string | undefined => {
    const command = CAS_LINE.find((command) => command.name === name);
    return command && commandName(command);
};

// The commands, or the functions, whose localized name starts with
// `prefix`, each name once.
export const commandsStarting = (
    prefix: string,
    commands = COMMANDS,
): Command[] =>
    commands.filter(
        (command, index) =>
            fold(commandName(command)).startsWith(fold(prefix)) &&
            commands.findIndex(
                (other) => commandName(other) === commandName(command),
            ) === index,
    );

// Where a transformation takes the point or the object it maps, -1 for
// another command.
export const mappedSlot = (params: Param[]): number =>
    params.findIndex(
        (param) => param === "transformable" || param === "invertible",
    );

export function paramAt(overload: Overload, position: number): Param | null {
    const { params, variadic } = overload;
    if (position < params.length) return params[position];
    return variadic ? params[params.length - 1] : null;
}

export function matches(overload: Overload, args: Arg[]): boolean {
    const { params, variadic } = overload;
    return (
        (variadic
            ? args.length >= params.length
            : args.length === params.length) &&
        args.every((arg, position) =>
            accepts(arg, paramAt(overload, position)!),
        )
    );
}

// The forms in the plane, and in space, in the plane of their points, of
// the circle and the arcs through three points and of the arcs of a center.
const SPACE_FORMS: Record<string, string> = {
    C3p: "C3s",
    Arc: "Arcs",
    Sec: "Secs",
    CArc: "CArcs",
    CSec: "CSecs",
};

// A form of the other view: in space, one in the plane.
export const otherView = (tag: string, vec3: boolean): boolean =>
    vec3 ? tag in SPACE_FORMS : Object.values(SPACE_FORMS).includes(tag);

// The overload that takes these arguments.
export const overloadFor = (
    command: Command,
    args: Arg[],
    vec3: boolean,
): Overload | undefined =>
    command.overloads.find(
        (overload) => matches(overload, args) && !otherView(overload.tag, vec3),
    );

// The command, its form and its arguments, that writes this entry.
export function decodeEntry(
    tag: string,
    parameters: unknown,
    at: (index: DgoRef) => Arg,
): { command: Command; overload: Overload; args: Arg[] } | null {
    for (const command of COMMANDS)
        for (const overload of command.overloads) {
            if (overload.tag !== tag || !overload.decode) continue;
            const args = overload.decode(parameters, at);
            if (args && matches(overload, args))
                return { command, overload, args };
        }
    return null;
}
