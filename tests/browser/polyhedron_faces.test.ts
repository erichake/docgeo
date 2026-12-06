import { describe, expect, it } from "vitest";
import "../../src/construction";
import type { construction } from "../../src/construction";
import { describeDgo, figureObjects, readDgo } from "../../src/dgo";
import {
    add,
    figureIndex,
    lineOf,
    redefine,
    resolve,
} from "../../src/editor/figure";
import { accepts, isCommand, meet } from "../../src/editor/catalog";
import { crossing, meant, pick } from "../../src/editor/pick";
import { parseLine } from "../../src/editor/text";
import type { list_object } from "../../src/objects/list_object";
import type { point_object } from "../../src/objects/point_object";
import type { point_on_object } from "../../src/objects/point_on_object";
import type { polygon_object } from "../../src/objects/polygon_object";
import { polyhedronFace } from "../../src/objects/polygon_part";
import type { polyhedron_object } from "../../src/objects/polyhedron_object";
import type { primitive_line_object } from "../../src/objects/primitive_line_object";
import type { segment_object } from "../../src/objects/segment_object";
import { vScale, type Vec3 } from "../../src/vec";
import { createConstruction, disposeFigures, expectClose } from "./figures";

disposeFigures();

const type = (c: construction, source: string) =>
    add(c, resolve(c, parseLine(source, isCommand)));
const point = (c: construction, name: string) => c.getObj(name) as point_object;

function space(...sources: string[]): construction {
    const c = createConstruction([800, 600]);
    readDgo(c, {
        dgo: 1,
        v: { o: [400, 300], u: 40, w: 800, h: 600, "3d": 1 },
        o: [],
    });
    sources.forEach((source) => type(c, source));
    // Seen from aside and above.
    c.GRID.THETA = 0.4;
    c.GRID.PHI = 0.6;
    c.invalidateProjection();
    c.flush();
    return c;
}

// The prism on the triangle ABC, from z = 0 to z = 4: 1 is its base, 2 to 4
// its sides, 5 its top.
const prism = (...sources: string[]) =>
    space(
        "A = (0, 0, 0)",
        "B = (4, 0, 0)",
        "C = (0, 4, 0)",
        "p = Polygon(A, B, C)",
        "D = (0, 0, 4)",
        "k = Prism(p, D)",
        ...sources,
    );

describe("Faces of polyhedra", () => {
    it("gives the vertices of each face, its own computed ones included", () => {
        const c = prism();
        const solid = c.getObj("k") as polyhedron_object;
        const top = polyhedronFace(solid, 5);
        expect(top.defined).toBe(true);
        expect(top.points.map((vertex) => vertex.coords)).toEqual([
            [0, 0, 4],
            [4, 0, 4],
            [0, 4, 4],
        ]);
        expect(top.reference).toEqual({ owner: solid, kind: "face", rank: 5 });
        expect(polyhedronFace(solid, 5)).toBe(top);
        expect(polyhedronFace(solid, 6).defined).toBe(false);
        expect(figureObjects(c)).not.toContain(top);
    });

    it("puts a point on a face, kept inside it and following the solid", () => {
        const c = prism("M = Point(Face(k, 5), 0.25, 0.25)");
        const m = c.getObj("M") as point_on_object;
        expectClose(m.coords, [1, 1, 4]);
        point(c, "D").coords = [0, 0, 6];
        c.invalidateGeometry(point(c, "D"));
        c.flush();
        expectClose(m.coords, [1, 1, 6]);
        const alpha = m.alphaFor([9, 9, 6]);
        expect(alpha).not.toBeNull();
        m.alpha = alpha!;
        m.computeGeometry();
        // Pulled back on its hypotenuse.
        expect(m.coords[0] + m.coords[1]).toBeCloseTo(4);
        expect(m.coords[2]).toBeCloseTo(6);
    });

    it("takes a face and a polygon as a plane in the tools of space", () => {
        const c = prism(
            "O = (1, 1, 7)",
            "n = Perpendicular(O, Face(k, 5))",
            "q = ParallelPlane(O, Face(k, 2))",
            "g = Perpendicular(O, p)",
            "t = Section(k, Face(k, 5))",
        );
        const n = c.getObj("n") as primitive_line_object;
        expectClose(vScale(n.VEC, Math.sign(n.VEC[2])), [0, 0, 1]);
        const g = c.getObj("g") as primitive_line_object;
        expectClose(vScale(g.VEC, Math.sign(g.VEC[2])), [0, 0, 1]);
        const plane = c.getObj("q") as polygon_object;
        expectClose(
            vScale(plane.NORMAL, Math.sign(plane.NORMAL[1])),
            [0, 1, 0],
        );
        expect(c.getObj("t")!.defined).toBe(true);
    });

    it("refuses a polygon as a plane in the plane", () => {
        const c = createConstruction([800, 600]);
        readDgo(c, {
            dgo: 1,
            v: { o: [400, 300], u: 40, w: 800, h: 600 },
            o: [],
        });
        [
            "A = (0, 0)",
            "B = (2, 0)",
            "C = (0, 2)",
            "p = Polygon(A, B, C)",
        ].forEach((source) => type(c, source));
        expect(accepts(c.getObj("p")!, "plane")).toBe(false);
        expect(() => type(c, "n = Perpendicular(A, p)")).toThrow();
    });

    it("meets a line only inside the face, as a plane everywhere", () => {
        const c = prism(
            "E = (1, 1, 9)",
            "F = (1, 1, 8)",
            "d = Line(E, F)",
            "I = Intersection(d, Face(k, 5))",
            "G = (9, 9, 9)",
            "H = (9, 9, 8)",
            "e = Line(G, H)",
            "J = Intersection(e, Face(k, 5))",
            "r = Plane(A, B, C)",
            "K = Intersection(e, r)",
            "l = Line(A, D)",
            "L = Intersection(l, Face(k, 5))",
        );
        expectClose(point(c, "I").coords, [1, 1, 4]);
        expect(point(c, "J").defined).toBe(false);
        expectClose(point(c, "K").coords, [9, 9, 0]);
        // Through a vertex of the face.
        expectClose(point(c, "L").coords, [0, 0, 4]);
    });

    it("has no meeting of a line lying in the face", () => {
        const c = prism(
            "E = (1, 1, 4)",
            "F = (2, 1, 4)",
            "d = Line(E, F)",
            "I = Intersection(d, Face(k, 5))",
        );
        expect(point(c, "I").defined).toBe(false);
    });

    it("designates the face seen, but its polyhedron when both are taken", () => {
        const c = space(
            "A = (-2, -2, 0)",
            "B = (2, -2, 0)",
            "C = (2, 2, 0)",
            "k = Cube(A, B, C)",
        );
        const solid = c.getObj("k") as polyhedron_object;
        const screen = c.pt3D([0, 0, 4]);
        const hits = pick(c, screen);
        const face = hits.find(
            ({ object }) => object.reference?.kind === "face",
        )!;
        expect(face.object.reference!.owner).toBe(solid);
        expectClose(face.at, [0, 0, 4]);
        expect(meant(hits).map(({ object }) => object)).toEqual([solid]);
        expect(meant([face]).map(({ object }) => object)).toEqual([
            face.object,
        ]);
        // Only its front one, as seen from above.
        expect(
            (face.object as polygon_object).points.every(
                (vertex) => vertex.coords[2] === 4,
            ),
        ).toBe(true);
    });

    it("makes the point where a line pierces a face", () => {
        const c = prism("E = (1, 1, 9)", "F = (1, 1, 8)", "d = Line(E, F)");
        const solid = c.getObj("k") as polyhedron_object;
        const d = c.getObj("d")!;
        const top = polyhedronFace(solid, 5);
        expect(meet(d, top)).toBe(true);
        expect(meet(c.getObj("p")!, top)).toBe(false);
        const at: Vec3 = [1, 1, 4];
        const screen = c.pt3D(at);
        const hits = pick(c, screen);
        const cross = crossing(c, screen, hits);
        expect(cross?.a === d || cross?.b === d).toBe(true);
    });

    it("writes, reads and types the faces as references", async () => {
        const c = prism(
            "O = (1, 1, 7)",
            "n = Perpendicular(O, Face(k, 5))",
            "M = Point(Face(k, 5), 0.25, 0.25)",
        );
        const studio = { scene: c, prefs: c.prefs };
        const saved = await describeDgo(c);
        const entries = (saved as { o: unknown[][] }).o;
        expect(entries.find((entry) => entry[1] === "n")![2]).toEqual([
            ["face", 4 + 1, 5],
            6,
        ]);
        const copy = createConstruction([800, 600]);
        readDgo(copy, saved);
        expectClose(point(copy, "M").coords, [1, 1, 4]);
        expect(await describeDgo(copy)).toEqual(saved);
        expect(
            figureObjects(c).map((object) =>
                lineOf(object, figureIndex(c), figureObjects(c)),
            ),
        ).toContain("n = Perpendicular(O, Face(k, 5))");
        const target = c.getObj("k")!;
        await redefine(
            studio,
            target,
            resolve(c, parseLine("k = Pyramid(p, D)", isCommand), target),
        );
        expect(studio.scene.getObj("M")!.defined).toBe(false);
    });

    it("writes, reads and types the vertices and edges of a polyhedron as references", async () => {
        // Its edges: those of its base, then the new ones of each side face.
        const c = prism(
            "m = Midpoint(Side(k, 9))",
            "N = Midpoint(Vertex(k, 4), Vertex(k, 6))",
            "u = Midpoint(Side(k, 10))",
        );
        expectClose(point(c, "m").coords, [0, 2, 4]);
        expectClose(point(c, "N").coords, [0, 2, 4]);
        expect(c.getObj("u")!.defined).toBe(false);
        const saved = await describeDgo(c);
        const copy = createConstruction([800, 600]);
        readDgo(copy, saved);
        expectClose(point(copy, "m").coords, [0, 2, 4]);
        expect(await describeDgo(copy)).toEqual(saved);
        const lines = figureObjects(c).map((object) =>
            lineOf(object, figureIndex(c), figureObjects(c)),
        );
        expect(lines).toContain("m = Midpoint(Side(k, 9))");
        expect(lines).toContain("N = Midpoint(Vertex(k, 4), Vertex(k, 6))");
        point(c, "D").coords = [0, 0, 6];
        c.invalidateGeometry(point(c, "D"));
        c.flush();
        expectClose(point(c, "m").coords, [0, 2, 6]);
    });

    it("draws a polyhedron's vertex where the view turns it", () => {
        const c = prism("s = Segment(Vertex(k, 6), A)");
        const end = (c.getObj("s") as segment_object).P1;
        const solid = c.getObj("k") as polyhedron_object;
        c.GRID.THETA = 1.2;
        c.invalidateProjection();
        c.flush();
        expectClose(end.screen, solid.vertices[5].screen);
    });

    it("hides a segment behind a part that gains vertices, nested or a cube's edge", () => {
        const c = space(
            "A = (-2, -2, 2)",
            "B = (2, -2, 2)",
            "a = Cube(B, A, -1)",
            "C = Point(Segment(A, (A+B)/2), 0)",
            "b = Segment(Vertex(a, 8), A)",
            "c = OrthogonalPlane(C, b)",
            "E = Midpoint(A, Vertex(a, 4))",
            "f = Line(E, Midpoint(b))",
            "h = Rotation(f, c, 90)",
            "j = Part(Part(a, c, 2), h, 2)",
        );
        const C = point(c, "C") as point_on_object;
        const solid = c.getObj("j") as polyhedron_object;
        const before = solid.points.length;
        C.alpha = 0.8;
        c.invalidateGeometry(C);
        c.flush();
        expect(solid.points.length).toBeGreaterThan(before);
    });

    it("repeats the vertex, edge or face of rank k, in a Sequence or of a number's rank", async () => {
        const text = [
            "s = Sequence(Vertex(k, i), i, 1, 6)",
            "e = Sequence(Side(k, i), i, 1, 9)",
            "f = Sequence(Face(k, i), i, 1, 5)",
            "t = Sequence(Midpoint(Side(p, i)), i, 1, 3)",
            "w = Sequence(Vertex(p, i + 1), i, 1, 2)",
            "n = 9",
            "g = Side(k, n)",
            "h = Face(k, 2)",
            "v = Vertex(k, n - 3)",
        ];
        const c = prism(...text);
        const items = (name: string) =>
            (c.getObj(name) as list_object).items as Vec3[][];
        expect(items("s")).toHaveLength(6);
        expectClose(items("s")[5][0], [0, 4, 4]);
        expect(items("e")).toHaveLength(9);
        expectClose(items("e")[8].flat(), [0, 0, 4, 0, 4, 4]);
        // Its faces' vertices, each face closed by null.
        expect(items("f")).toHaveLength(3 + 3 * 4 + 3 + 5);
        expectClose(items("t")[1][0], [2, 2, 0]);
        expectClose(items("w")[1][0], [0, 4, 0]);
        const g = c.getObj("g") as segment_object;
        expectClose([...g.P1.coords, ...g.P2.coords], [0, 0, 4, 0, 4, 4]);
        expect(
            (c.getObj("h") as polygon_object).points.map(
                ({ coords }) => coords,
            ),
        ).toEqual([
            [0, 0, 0],
            [4, 0, 0],
            [4, 0, 4],
            [0, 0, 4],
        ]);
        expectClose(point(c, "v").coords, [0, 4, 4]);
        const lines = figureObjects(c).map((object) =>
            lineOf(object, figureIndex(c), figureObjects(c)),
        );
        text.forEach((line) => expect(lines).toContain(line));
        const saved = await describeDgo(c);
        const copy = createConstruction([800, 600]);
        readDgo(copy, saved);
        expectClose(point(copy, "v").coords, [0, 4, 4]);
        expect(await describeDgo(copy)).toEqual(saved);
        point(c, "D").coords = [0, 0, 6];
        c.invalidateGeometry(point(c, "D"));
        c.flush();
        expectClose(items("e")[8].flat(), [0, 0, 6, 0, 4, 6]);
        expectClose(point(c, "v").coords, [0, 4, 6]);
    });

    it("refuses faces of what has none, and parts of a face, in a file and typed", () => {
        const c = prism();
        expect(() => type(c, "n = Perpendicular(A, Face(p, 1))")).toThrow();
        expect(() => type(c, "m = Midpoint(Side(Face(k, 5), 1))")).toThrow();
        for (const ref of [
            ["face", 0, 1],
            ["face", 3, 1],
            ["face", 4, 0],
            ["face", ["face", 4, 1], 1],
            ["side", ["face", 4, 1], 1],
        ]) {
            const other = createConstruction([800, 600]);
            expect(() =>
                readDgo(other, {
                    dgo: 1,
                    v: { o: [400, 300], u: 40, w: 800, h: 600, "3d": 1 },
                    o: [
                        ["Pt", "A", [0, 0, 0]],
                        ["Pt", "B", [1, 0, 0]],
                        ["Pt", "C", [0, 1, 0]],
                        ["Poly", "p", [0, 1, 2]],
                        ["Pyr", "k", [3, 0]],
                        ["Nrm", "n", [ref, 0]],
                    ],
                }),
            ).toThrow();
        }
    });
    it("draws a section of a cube whole in its plane, as its points move", () => {
        const c = createConstruction([862, 840]);
        readDgo(c, {
            dgo: 1,
            v: {
                o: [332.31640625, 478.21484375],
                u: 37.951103552340456,
                w: 862,
                h: 840,
                "3d": 1,
                th: 0.26150641904915123,
                ph: 7.0831299572457675,
            },
            o: [
                ["Pt", "A", [-3.1108688147190495, 0.5474839740886327]],
                ["Pt", "B", [1.0365012114279901, -3.285046500696241]],
                ["CubZ", "a", [0, 1, 1]],
                [
                    "On",
                    "C",
                    [
                        ["face", 2, 3],
                        [0.49977760399055055, 0.28204854008652364],
                    ],
                ],
                [
                    "On",
                    "D",
                    [
                        ["face", 2, 6],
                        [0.3293513130142708, 0.5141336490013568],
                    ],
                ],
                [
                    "On",
                    "E",
                    [
                        ["face", 2, 4],
                        [-0.020522969286410377, 0.35640271115498257],
                    ],
                ],
                ["Pl", "b", [4, 3, 5]],
                ["PlS", "c", [6, 2]],
            ],
        });
        c.flush();
        const section = c.getObj("c") as polygon_object;
        const d = point(c, "D") as point_on_object;
        const [u, v] = d.alpha as [number, number];
        let split = 0;
        for (let k = 0; k < 200; k++) {
            d.alpha = [u + k * 1e-4, v - k * 1e-4];
            c.invalidateGeometry(d);
            c.flush();
            if (section.farParts.size) split++;
        }
        expect(split).toBe(0);
    });
});
