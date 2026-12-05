import type { construction } from "../construction";
import {
    vAdd,
    vCross,
    vDot,
    vNormalize,
    vScale,
    vSub,
    type Vec3,
} from "../vec";
import type { DgoContext } from "./construction_object";
import type { point_object } from "./point_object";
import type { polygon_object } from "./polygon_object";
import { faceted_object } from "./polyhedron_object";
import { revolution_object } from "./revolution_object";
import type { sphere_object } from "./sphere_object";

// Its faces by their points' indices, those of a curved surface smooth.
interface Mesh {
    points: Vec3[];
    faces: number[][];
    smooth: boolean[];
}

// A polyhedron or a part of a solid, a sphere, a cylinder or a cone.
export type cuttable = faceted_object | sphere_object | revolution_object;

// Meridians and parallels of a sphere, generators of a cylinder or a cone.
const ROUND = 48;

const range = (n: number) => Array.from({ length: n }, (_, k) => k);
const ring = (n: number, offset: number) => range(n).map((k) => k + offset);

function meshOf(solid: cuttable): Mesh {
    if (solid instanceof faceted_object) return solid;
    const n = ROUND;
    if (solid instanceof revolution_object) {
        const apex = solid.cone ? 1 : n;
        const points = [false, true].flatMap((top) =>
            range(top ? apex : n).map((k) =>
                solid.rim(top, (2 * Math.PI * k) / n),
            ),
        );
        const sides = range(n).map((k) => {
            const next = (k + 1) % n;
            return solid.cone ? [k, next, n] : [k, next, n + next, n + k];
        });
        const disks = solid.cone ? [ring(n, 0)] : [ring(n, 0), ring(n, n)];
        return {
            points,
            faces: [...sides, ...disks],
            smooth: [...sides.map(() => true), ...disks.map(() => false)],
        };
    }
    // Its poles, then its parallels from the first.
    const m = n / 2;
    const { CENTER, R } = solid;
    const at = (polar: number, azimuth: number): Vec3 =>
        vAdd(CENTER, [
            R * Math.sin(polar) * Math.cos(azimuth),
            R * Math.sin(polar) * Math.sin(azimuth),
            R * Math.cos(polar),
        ]);
    const points = [
        at(0, 0),
        at(Math.PI, 0),
        ...range(m - 1).flatMap((i) =>
            range(n).map((k) =>
                at((Math.PI * (i + 1)) / m, (2 * Math.PI * k) / n),
            ),
        ),
    ];
    const index = (i: number, k: number) => 2 + i * n + (k % n);
    const faces = range(n).flatMap((k) => [
        [0, index(0, k), index(0, k + 1)],
        ...range(m - 2).map((i) => [
            index(i, k),
            index(i + 1, k),
            index(i + 1, k + 1),
            index(i, k + 1),
        ]),
        [1, index(m - 2, k + 1), index(m - 2, k)],
    ]);
    return { points, faces, smooth: faces.map(() => true) };
}

// Its part on the side of `normal` of the plane through `origin`, the
// section its new face, around its center: none if it misses that side.
function cut({ points, faces, smooth }: Mesh, normal: Vec3, origin: Vec3) {
    const offsets = points.map((p) => vDot(normal, vSub(p, origin)));
    const epsilon = 1e-9 * (1 + Math.max(...offsets.map(Math.abs)));
    if (!offsets.some((d) => d > epsilon)) return null;
    const part: Mesh = { points: [], faces: [], smooth: [] };
    const indices = new Map<number | string, number>();
    const section = new Set<number>();
    const add = (key: number | string, point: Vec3) => {
        let index = indices.get(key);
        if (index === undefined)
            indices.set(key, (index = part.points.push(point) - 1));
        return index;
    };
    faces.forEach((face, f) => {
        const kept: number[] = [];
        face.forEach((i, position) => {
            const j = face[(position + 1) % face.length];
            const [a, b] = [offsets[i], offsets[j]];
            if (a >= -epsilon) {
                kept.push(add(i, points[i]));
                if (a <= epsilon) section.add(kept[kept.length - 1]);
            }
            if (
                (a < -epsilon && b > epsilon) ||
                (a > epsilon && b < -epsilon)
            ) {
                const p = points[i];
                kept.push(
                    add(
                        i < j ? `${i},${j}` : `${j},${i}`,
                        vAdd(p, vScale(vSub(points[j], p), a / (a - b))),
                    ),
                );
                section.add(kept[kept.length - 1]);
            }
        });
        // A face in the plane is the section's.
        if (kept.length > 2 && !kept.every((k) => section.has(k))) {
            part.faces.push(kept);
            part.smooth.push(smooth[f]);
        }
    });
    if (section.size > 2) {
        const around = [...section];
        const center = vScale(
            around.map((k) => part.points[k]).reduce(vAdd),
            1 / around.length,
        );
        const u =
            vNormalize(vCross(normal, [0, 0, 1])) ??
            vNormalize(vCross(normal, [1, 0, 0]))!;
        const v = vCross(normal, u);
        const angle = (k: number) => {
            const p = vSub(part.points[k], center);
            return Math.atan2(vDot(p, v), vDot(p, u));
        };
        part.faces.push(around.sort((k, l) => angle(k) - angle(l)));
        part.smooth.push(false);
    }
    return part;
}

// The part of a convex solid on one side of a plane: that of a point, or
// that of its normal (1) or the other (2), its curved surfaces finely
// faceted.
export class solid_part_object extends faceted_object {
    SOLID: cuttable;
    PLANE: polygon_object;
    SIDE: point_object | number;
    // The curved surface it keeps of a sphere, a cylinder or a cone.
    private surface: sphere_object | revolution_object | null;

    constructor(
        c: construction,
        name: string | null | undefined,
        solid: cuttable,
        plane: polygon_object,
        side: point_object | number,
    ) {
        super(c, name);
        this.SOLID = solid;
        this.PLANE = plane;
        this.SIDE = side;
        const root = solid instanceof solid_part_object ? solid.surface : solid;
        this.surface = root instanceof faceted_object ? null : root;
        this.addParents(
            solid,
            plane,
            ...(typeof side === "number" ? [] : [side]),
        );
    }

    dgo(context: DgoContext): [string, unknown] {
        const { SIDE } = this;
        return typeof SIDE === "number"
            ? ["Part1", [...[this.SOLID, this.PLANE].map(context.index), SIDE]]
            : ["Part", [this.SOLID, this.PLANE, SIDE].map(context.index)];
    }

    computeGeometry(): void {
        const { NORMAL, CENTER } = this.PLANE;
        const side =
            typeof this.SIDE === "number"
                ? 3 - 2 * this.SIDE
                : Math.sign(vDot(NORMAL, vSub(this.SIDE.coords, CENTER)));
        const part =
            this.parents.every((parent) => parent.defined) &&
            this.PLANE.spans &&
            side
                ? cut(meshOf(this.SOLID), vScale(NORMAL, side), CENTER)
                : null;
        this.defined = !!part;
        if (!part) return;
        Object.assign(this, part);
        this.orient();
    }

    // A point on it is given by its direction from its middle: there, the
    // nearest of its plane faces and of its curved surface, exactly.
    pointAt(u: Vec3): Vec3 | null {
        const ray = vNormalize(u);
        if (!ray) return null;
        const { middle, normals } = this;
        const exits = this.faces.flatMap((face, k) => {
            const slope = vDot(normals[k], ray);
            return this.smooth[k] || slope <= 0
                ? []
                : [
                      vDot(normals[k], vSub(this.points[face[0]], middle)) /
                          slope,
                  ];
        });
        if (this.surface) {
            const [a, b, c] = this.surface.quadratic(middle, ray);
            const root = Math.sqrt(b * b - 4 * a * c);
            exits.push(
                ...[-1, 1]
                    .map((sign) => (-b + sign * root) / (2 * a))
                    .filter((t) => t > 0),
            );
        }
        const t = Math.min(...exits);
        return Number.isFinite(t) ? vAdd(middle, vScale(ray, t)) : null;
    }

    alphaOf(target: Vec3): Vec3 {
        return vNormalize(vSub(target, this.middle)) ?? [0, 0, 1];
    }
}

export function createSolidPart(
    c: construction,
    name: string | null | undefined,
    solid: cuttable,
    plane: polygon_object,
    side: point_object | number,
): solid_part_object {
    return c.add(new solid_part_object(c, name, solid, plane, side));
}
