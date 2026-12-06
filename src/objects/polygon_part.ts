import type { construction } from "../construction";
import { dgoRadius, radiusValue, type circle1_radius } from "./circle1_object";
import type {
    construction_object,
    DgoContext,
    PartKind,
} from "./construction_object";
import { point_object } from "./point_object";
import { polygon_object } from "./polygon_object";
import type { polyhedron_object } from "./polyhedron_object";
import { segment_object } from "./segment_object";

type vertexed = polygon_object | polyhedron_object;

// Its vertex k, from 1.
const corner = (owner: vertexed, k: number): point_object | undefined =>
    (owner instanceof polygon_object ? owner.points : owner.vertices)[k - 1];

// Its vertex and side ends are its owner's, not its parents.
function detach(object: construction_object): void {
    object.parents.forEach((parent) => {
        parent.children = parent.children.filter((child) => child !== object);
    });
    object.parents = [];
}

class polygon_vertex extends point_object {
    constructor(
        readonly polygon: vertexed,
        readonly rank: number,
    ) {
        super(polygon.C, null, [0, 0, 0]);
        this.reference = { owner: polygon, kind: "vertex", rank };
        this.moveable = false;
    }

    computeGeometry(): void {
        const point = corner(this.polygon, this.rank);
        this.defined = this.polygon.defined && !!point?.defined;
        if (this.defined) this.coords = point!.coords;
    }
}

// A polygon's side k, from its vertex k to the next; a polyhedron's edge
// k, each edge once in the order of its faces' sides (0 when it has none).
function sideEnds(owner: vertexed, rank: number): number[] {
    if (owner instanceof polygon_object)
        return [rank, rank === owner.points.length ? 1 : rank + 1];
    const seen = new Set<string>();
    for (const face of owner.faces)
        for (const [position, i] of face.entries()) {
            const j = face[(position + 1) % face.length];
            seen.add(i < j ? `${i},${j}` : `${j},${i}`);
            if (seen.size === rank) return [i + 1, j + 1];
        }
    return [0, 0];
}

class polygon_side extends segment_object {
    constructor(
        readonly polygon: vertexed,
        readonly rank: number,
    ) {
        super(
            polygon.C,
            null,
            ...(sideEnds(polygon, rank).map((k) =>
                polygonVertex(polygon, k),
            ) as [point_object, point_object]),
        );
        detach(this);
        this.reference = { owner: polygon, kind: "side", rank };
    }

    computeGeometry(): void {
        // The closing vertex follows the polygon when its number of sides changes.
        [this.P1, this.P2] = sideEnds(this.polygon, this.rank).map((k) =>
            polygonVertex(this.polygon, k),
        );
        super.computeGeometry();
        this.defined &&= this.polygon.defined;
    }
}

class polyhedron_face extends polygon_object {
    constructor(
        readonly solid: polyhedron_object,
        readonly rank: number,
    ) {
        super(
            solid.C,
            null,
            (solid.faces[rank - 1] ?? []).map((i) => solid.vertices[i]),
        );
        detach(this);
        this.reference = { owner: solid, kind: "face", rank };
    }

    computeGeometry(): void {
        this.defined = this.solid.defined && this.points.length > 0;
        if (this.defined) super.computeGeometry();
    }

    // Its vertices are projected by its polyhedron.
    project(): void {}
}

function part<T extends construction_object>(
    owner: construction_object,
    kind: PartKind,
    rank: number,
    create: () => T,
): T {
    const parts = (owner.virtualParts ??= new Map());
    const key = kind + rank;
    const found = parts.get(key);
    if (found) return found as T;
    const made = create();
    parts.set(key, made);
    // Parts are updated in this order: a side reads its vertices, which a
    // side may create after itself.
    if (kind === "vertex")
        [...parts].forEach(([name, side]) => {
            if (!name.startsWith("side")) return;
            parts.delete(name);
            parts.set(name, side);
        });
    made.computeGeometry();
    made.project();
    return made;
}

export const polygonVertex = (polygon: vertexed, rank: number): point_object =>
    part(polygon, "vertex", rank, () => new polygon_vertex(polygon, rank));

export const polygonSide = (polygon: vertexed, rank: number): segment_object =>
    part(polygon, "side", rank, () => new polygon_side(polygon, rank));

export const polyhedronFace = (
    solid: polyhedron_object,
    rank: number,
): polygon_object =>
    part(solid, "face", rank, () => new polyhedron_face(solid, rank));

export const partOf = (
    kind: PartKind,
    owner: construction_object,
    rank: number,
): construction_object =>
    kind === "face"
        ? polyhedronFace(owner as polyhedron_object, rank)
        : (kind === "side" ? polygonSide : polygonVertex)(
              owner as vertexed,
              rank,
          );

// Its vertex, side or face k, a formula, as k in a Sequence: an object of
// its own, unlike a part, whose rank is fixed.
interface nth {
    kind: PartKind;
    owner: vertexed;
    rank: circle1_radius;
}

function nthParents(object: construction_object & nth): void {
    detach(object);
    const { owner, rank } = object;
    object.addParents(
        owner,
        ...(typeof rank === "number" ? [] : rank.refs.values()),
    );
}

const nthDgo = (
    { kind, owner, rank }: nth,
    context: DgoContext,
): [string, unknown] => [
    "Nth",
    [kind, context.index(owner), dgoRadius(rank, context)],
];

// Its value, if a rank.
function nthRank({ owner, rank }: nth): number | null {
    const k = radiusValue(rank, owner.C);
    return owner.defined && k !== null && Number.isInteger(k) ? k : null;
}

class nth_vertex extends point_object implements nth {
    kind = "vertex" as const;
    look = "Vtx";
    moveable = false;

    constructor(
        c: construction,
        name: string | null | undefined,
        readonly owner: vertexed,
        readonly rank: circle1_radius,
    ) {
        super(c, name, [0, 0, 0], "intersection");
        nthParents(this);
    }

    dgo(context: DgoContext): [string, unknown] {
        return nthDgo(this, context);
    }

    computeGeometry(): void {
        const k = nthRank(this);
        const point = k === null ? undefined : corner(this.owner, k);
        this.defined = !!point?.defined;
        if (!this.defined) return;
        this.coords = point!.coords;
        super.computeGeometry();
    }

    mousedrag(_ev: PointerEvent): void {}
}

class nth_side extends segment_object implements nth {
    kind = "side" as const;
    look = "Seg";

    constructor(
        c: construction,
        name: string | null | undefined,
        readonly owner: vertexed,
        readonly rank: circle1_radius,
    ) {
        super(c, name, corner(owner, 1)!, corner(owner, 1)!);
        nthParents(this);
    }

    dgo(context: DgoContext): [string, unknown] {
        return nthDgo(this, context);
    }

    computeGeometry(): void {
        const k = nthRank(this);
        const [a, b] =
            k === null
                ? []
                : sideEnds(this.owner, k).map((i) => corner(this.owner, i));
        this.defined = !!a && !!b;
        if (!this.defined) return;
        [this.P1, this.P2] = [a!, b!];
        super.computeGeometry();
    }
}

class nth_face extends polygon_object implements nth {
    kind = "face" as const;
    look = "Poly";
    fixed = true;

    constructor(
        c: construction,
        name: string | null | undefined,
        readonly owner: polyhedron_object,
        readonly rank: circle1_radius,
    ) {
        super(c, name, []);
        nthParents(this);
    }

    dgo(context: DgoContext): [string, unknown] {
        return nthDgo(this, context);
    }

    computeGeometry(): void {
        const k = nthRank(this);
        const face = k === null ? undefined : this.owner.faces[k - 1];
        const { vertices } = this;
        vertices.length = 0;
        vertices.push(...(face ?? []).map((i) => this.owner.vertices[i]));
        this.points = vertices;
        this.defined = this.points.length > 0;
        if (this.defined) super.computeGeometry();
    }
}

export const createNth = (
    c: construction,
    name: string | null | undefined,
    kind: PartKind,
    owner: vertexed,
    rank: circle1_radius,
): construction_object =>
    c.add(
        kind === "vertex"
            ? new nth_vertex(c, name, owner, rank)
            : kind === "side"
              ? new nth_side(c, name, owner, rank)
              : new nth_face(c, name, owner as polyhedron_object, rank),
    );
