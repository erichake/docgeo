import type { construction } from "../construction";
import type { FormulaValue } from "../import/dgp_formula";
import { vCross, vNormalize, type Vec3 } from "../vec";
import { arc3pts_object } from "./arc3pts_object";
import {
    axisBasis,
    dgoRadius,
    radiusValue,
    type circle1_radius,
} from "./circle1_object";
import type { construction_object, DgoContext } from "./construction_object";
import type { list_object, ListNature } from "./list_object";
import { point_object } from "./point_object";
import { polygon_object } from "./polygon_object";
import { primitive_circle_object } from "./primitive_circle_object";
import { quadric5pts_object } from "./quadric5pts_object";
import { ray_line_object } from "./ray_line_object";
import { segment_object } from "./segment_object";
import { two_points_line_object } from "./two_points_line_object";

// What an element of a list is, and the type whose look it has.
export const ELEMENT_LOOKS: Partial<Record<ElementKind, string>> = {
    point: "Fp",
    segment: "Seg",
    line: "Line",
    ray: "Ray",
    circle: "Cir",
    arc: "Arc",
    sector: "Sec",
    conic: "Quad",
    polygons: "Poly",
};
export type ElementKind = ListNature | "sector";

// What the list's element of this rank, from 1, is.
export function elementKind(
    list: list_object,
    rank: number,
): ElementKind | null {
    const values = list.elements[rank - 1];
    const nature = list.natureOf(rank - 1);
    // Its sector's center, after its Béziers' points.
    return !values
        ? null
        : nature === "arc" && values.length % 3 === 2
          ? "sector"
          : nature;
}

export const rankOf = (rank: circle1_radius, c: construction): number =>
    radiusValue(rank, c) ?? 0;

const coords = (value: FormulaValue | null | undefined): Vec3 | null =>
    value && typeof value !== "number"
        ? [value[0], value[1], value[2] ?? 0]
        : null;

class circle_element extends primitive_circle_object {
    values: (FormulaValue | null)[] = [];

    computeGeometry(): void {
        const [center, radius, axis = [0, 0, 1]] = this.values;
        const o = coords(center);
        const normal = vNormalize(coords(axis) ?? [0, 0, 0]);
        this.defined = !!o && !!normal;
        if (!o || !normal) return;
        const u = axisBasis(normal);
        this.setCircle(o, radius as number, u, vCross(normal, u));
    }
}

// Those on points of theirs.
const ON_POINTS = {
    segment: [segment_object, 2],
    line: [two_points_line_object, 2],
    ray: [ray_line_object, 2],
    conic: [quadric5pts_object, 5],
} as const;

// The element of a rank, from 1, of a list of objects or of points, as an
// object of its kind, undefined while that element is of another one. One
// its `owner` computes doesn't depend on the list by itself.
export function createListElement(
    c: construction,
    name: string | null | undefined,
    list: list_object,
    rank: circle1_radius,
    kind: ElementKind,
    owned: boolean,
): construction_object {
    const points: point_object[] = [];
    const own = (count: number): point_object[] => {
        while (points.length < count)
            points.push(new point_object(c, null, [0, 0, 0]));
        return points;
    };
    const arc = kind === "arc" || kind === "sector";
    let object: construction_object;
    if (kind === "circle") object = new circle_element(c, name);
    else if (kind === "polygons") {
        const polygon = new polygon_object(c, name, []);
        polygon.section = polygon.listed = true;
        polygon.ownVertices = polygon.vertices;
        object = polygon;
    } else if (kind === "point") {
        object = new point_object(c, name, [0, 0, 0], "intersection");
        (object as point_object).moveable = false;
    } else if (arc) {
        const [p, q, r] = own(3);
        object = new arc3pts_object(
            c,
            name,
            p,
            q,
            r,
            kind === "sector",
            c.space,
        );
    } else {
        const [type, count] = ON_POINTS[kind as keyof typeof ON_POINTS];
        object = new (
            type as new (
                c: construction,
                name: string | null | undefined,
                ...points: point_object[]
            ) => construction_object
        )(c, name, ...own(count));
    }
    object.parents = [];
    points.forEach((point) => (point.children = []));
    if (!owned) object.addParents(list);
    if (typeof rank !== "number") object.addParents(...rank.refs.values());
    object.look = ELEMENT_LOOKS[kind];
    const { computeGeometry, project } = object;
    return c.add(
        Object.assign(object, {
            computeGeometry() {
                const at = rankOf(rank, c);
                const values = list.elements[at - 1];
                object.defined = list.defined && elementKind(list, at) === kind;
                if (!object.defined) return;
                if (object instanceof circle_element) object.values = values;
                else if (object instanceof polygon_object) {
                    object.curved = list.curved;
                    const { vertices } = object;
                    own(values.length);
                    vertices.length = 0;
                    vertices.push(...points.slice(0, values.length));
                }
                // An arc by its ends and one of its points.
                const last = values.length - (kind === "sector" ? 2 : 1);
                const placed = arc
                    ? [0, 3 * Math.floor(last / 6), last].map(
                          (at) => values[at],
                      )
                    : values;
                (object instanceof point_object ? [object] : points).forEach(
                    (point, at) => {
                        const value = coords(placed[at]);
                        point.defined = value !== null;
                        if (value) point.coords = value;
                    },
                );
                if (!(object instanceof point_object))
                    computeGeometry.call(object);
            },
            project() {
                points.forEach((point) => point.project());
                project.call(object);
            },
            dgo: (context: DgoContext) => [
                "El",
                [context.index(list), dgoRadius(rank, context), kind],
            ],
        }),
    );
}
