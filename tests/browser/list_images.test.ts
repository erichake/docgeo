import { describe, expect, it } from "vitest";
import "../../src/construction";
import type { construction } from "../../src/construction";
import { describeDgo, figureObjects, readDgo } from "../../src/dgo";
import { isCommand } from "../../src/editor/catalog";
import {
    add,
    figureIndex,
    lineOf,
    resolve,
    resolveMacro,
} from "../../src/editor/figure";
import { applyMacro, macroIndex } from "../../src/editor/macro";
import { parseLine } from "../../src/editor/text";
import type { list_object } from "../../src/objects/list_object";
import { macro_object } from "../../src/objects/macro_object";
import type { point_object } from "../../src/objects/point_object";
import type { polygon_object } from "../../src/objects/polygon_object";
import type { primitive_circle_object } from "../../src/objects/primitive_circle_object";
import type { segment_object } from "../../src/objects/segment_object";
import type { Vec3 } from "../../src/vec";
import { createConstruction, disposeFigures, expectClose } from "./figures";

disposeFigures();

// The middle of two points; the inverse of a point in a circle; a cubic map.
const MACROS = [
    {
        n: "Moitié",
        f: ["M"],
        m: [
            {
                i: [["point"], ["point"]],
                b: [["Mid", "M", [0, 1]]],
                f: [2],
            },
        ],
    },
    {
        n: "Inv",
        f: ["Q"],
        m: [
            {
                i: [["circle"], ["point"]],
                b: [["Inv", "Q", [1, 2]]],
                f: [3],
            },
        ],
    },
    {
        n: "Cubique",
        f: ["Q"],
        m: [
            {
                i: [["point"]],
                b: [["Fp", "Q", [["[x(P),y(P)+x(P)^3]", { P: 0 }]]]],
                f: [1],
            },
        ],
    },
];

const parse = (c: construction, source: string) =>
    parseLine(source, (name) => isCommand(name) || macroIndex(c, name) >= 0);
function type(c: construction, source: string): void {
    const line = parse(c, source);
    const spec = resolveMacro(c, line);
    if (spec)
        applyMacro(c, spec.index, spec.method, spec.initials, {
            names: spec.names ?? undefined,
        });
    else add(c, resolve(c, line));
    c.flush();
}
function scene(...sources: string[]) {
    const c = createConstruction([800, 600]);
    readDgo(c, {
        dgo: 1,
        v: { o: [400, 300], u: 40, w: 800, h: 600 },
        o: [],
        mac: MACROS,
    });
    c.flush();
    sources.forEach((source) => type(c, source));
    return c;
}
const lines = (c: construction) =>
    figureObjects(c).flatMap((object) =>
        object instanceof macro_object
            ? []
            : [lineOf(object, figureIndex(c), figureObjects(c))],
    );
const list = (c: construction, name: string) => c.getObj(name) as list_object;
const round = (value: unknown): unknown =>
    Array.isArray(value)
        ? value.map(round)
        : typeof value === "number"
          ? Math.round(value * 1e6) / 1e6 || 0
          : value;
const items = (c: construction, name: string) =>
    round(list(c, name).items) as Vec3[][];
const natures = (c: construction, name: string) =>
    list(c, name).items.map((_, index) => list(c, name).natureOf(index));
const path = (c: construction, name: string) =>
    list(c, name).dom.dom().querySelector("path")!.getAttribute("d")!;
function move(c: construction, name: string, to: Vec3) {
    const point = c.getObj(name) as point_object;
    point.coords = to;
    c.invalidateGeometry(point);
    c.flush();
}
async function reopened(c: construction, text: string[]) {
    const other = createConstruction([800, 600]);
    readDgo(other, await describeDgo(c));
    other.flush();
    expect(lines(other)).toEqual(text);
    expect(await describeDgo(other)).toEqual(await describeDgo(c));
    return other;
}

const BASE = ["A = (0, 0)", "B = (4, 0)", "C = (4, 3)", "g = Circle(A, 2)"];

describe("Elements of lists of objects", () => {
    it("are objects, of the kind of the element", async () => {
        const text = [
            ...BASE,
            "k = Sequence(Circle((n, 1), n), n, 1, 3)",
            "s = Sequence(Segment(A, (n, 1)), n, 1, 3)",
            "d = Sequence(Line(A, (n, 1)), n, 1, 3)",
            "r = Sequence(Ray(A, (n, 1)), n, 1, 3)",
            "a = Sequence(Arc(A, (n, 1), C), n, 1, 3)",
            "q = Sequence(Sector(B, C, (n, -1)), n, 1, 3)",
            "e = Sequence(Ellipse(A, B, (n, 4)), n, 1, 3)",
            "p = Sequence(Polygon(A, (n, 1), (n, 2)), n, 1, 3)",
            "n = 2",
            "K = Element(k, n)",
            "S = Element(s, 3)",
            "D = Element(d, 1)",
            "R = Element(r, n + 1)",
            "Q = Element(q, 1)",
            "F = Element(a, 2)",
            "E = Element(e, 2)",
            "P = Element(p, 3)",
            "M = Midpoint(A, B)",
            "t = Intersection(Element(k, 2), Element(d, 2), 1)",
            "w = Sequence(Inversion(Element(k, i), B), i, 1, 3)",
        ];
        const c = scene(...text);
        expect(lines(c)).toEqual(text);
        const K = c.getObj("K") as primitive_circle_object;
        expectClose(K.CENTER, [2, 1, 0]);
        expect(K.R).toBe(2);
        expect(K.familytype).toBe("circle");
        expectClose((c.getObj("S") as segment_object).P2.coords, [3, 1, 0]);
        expect(
            (c.getObj("P") as polygon_object).points.map(
                ({ coords }) => coords,
            ),
        ).toEqual([
            [0, 0, 0],
            [3, 1, 0],
            [3, 2, 0],
        ]);
        for (const name of ["D", "R", "Q", "F", "E", "t"])
            expect(c.getObj(name)!.defined, name).toBe(true);
        // As the arc of the list, exactly.
        const arc = c.getObj("F") as primitive_circle_object;
        for (const point of [[0, 0, 0], [2, 1, 0], C3] as Vec3[])
            expect(
                Math.hypot(point[0] - arc.CENTER[0], point[1] - arc.CENTER[1]),
            ).toBeCloseTo(arc.R, 12);
        await reopened(c, text);
        move(c, "A", [1, 1, 0]);
        expectClose((c.getObj("S") as segment_object).P1.coords, [1, 1, 0]);
        c.removeObject(c.getObj("k")!);
        expect(c.getObj("K")).toBeUndefined();
        expect(c.getObj("w")).toBeUndefined();
    });

    it("are undefined out of the list, and refused in a list written", () => {
        const c = scene(...BASE, "k = Sequence(Circle(A, n), n, 1, 3)");
        type(c, "K = Element(k, 4)");
        expect(c.getObj("K")!.defined).toBe(false);
        for (const source of [
            "X = Element(Rotation(A, k, 30°), 1)",
            "X = Element(k, 1, 2)",
            "X = Element(g, 1)",
        ])
            expect(() => type(c, source), source).toThrow(
                expect.objectContaining({ key: "arguments" }),
            );
    });
});
const C3: Vec3 = [4, 3, 0];

describe("Images of lists", () => {
    it("are lists of the images, by the transformations", async () => {
        const text = [
            ...BASE,
            "L = {(1, 0), (2, 0), (4, 0)}",
            "k = Sequence(Circle((n, 0), 0.5), n, 1, 3)",
            "s = Sequence(Segment((n, 0), (n, 1)), n, 1, 2)",
            "p = Sequence(Polygon((n, 0), (n, 1), (n + 1, 1)), n, 1, 2)",
            "L' = Rotation(A, L, 90°)",
            "k' = Dilation(A, k, 2)",
            "s' = Reflect(A, s)",
            "p' = Reflect(Line(A, (1, 1)), p)",
            "u = Translation([1, 2], k)",
            "t = Rotation(A, Dilation(A, k, 2), 90°)",
            "L'' = Inversion(g, L')",
            "v = Sequence(Rotation(A, s, n*90°), n, 1, 3)",
            "m = Sequence(Rotation(A, L, n*90°), n, 1, 2)",
            "i = Midpoint(Element(m, 6), A)",
            "q = Rotation(A, {(1, 0), (2, 0)}, 90°)",
            "o = Polygon(L')",
        ];
        const c = scene(...text);
        expect(lines(c)).toEqual(text);
        expect(items(c, "L'").map(([p]) => p.slice(0, 2))).toEqual([
            [0, 1],
            [0, 2],
            [0, 4],
        ]);
        expect(items(c, "L''").map(([p]) => p.slice(0, 2))).toEqual([
            [0, 4],
            [0, 2],
            [0, 1],
        ]);
        expect(items(c, "k'").map(([o, r]) => [o[0], r])).toEqual([
            [2, 1],
            [4, 1],
            [6, 1],
        ]);
        expect(items(c, "s'")[1]).toEqual([
            [-2, 0, 0],
            [-2, -1, 0],
        ]);
        expect(items(c, "p'")).toEqual([
            [[0, 1, 0]],
            [[1, 1, 0]],
            [[1, 2, 0]],
            [null],
            [[0, 2, 0]],
            [[1, 2, 0]],
            [[1, 3, 0]],
            [null],
        ]);
        expect(items(c, "t").map(([o]) => o.slice(0, 2))).toEqual([
            [0, 2],
            [0, 4],
            [0, 6],
        ]);
        expect(items(c, "v")).toHaveLength(6);
        expect(list(c, "v").nature).toBe("segment");
        expectClose((c.getObj("i") as point_object).coords, [-2, 0, 0]);
        expect((c.getObj("o") as polygon_object).points).toHaveLength(3);
        const other = await reopened(c, text);
        for (const name of ["L'", "k'", "p'", "v"])
            expect(path(other, name), name).toBe(path(c, name));
        // Follows its list.
        move(c, "A", [1, 0, 0]);
        expect(items(c, "k'").map(([o]) => o[0])).toEqual([1, 3, 5]);
        c.removeObject(c.getObj("k")!);
        expect(c.getObj("k'")).toBeUndefined();
        expect(c.getObj("t")).toBeUndefined();
    });

    it("by inversions, of lines and circles mixed, again and again", async () => {
        const text = [
            ...BASE,
            "d = Sequence(Line((n, 1), (n, 2)), n, -1, 1)",
            "k = Inversion(g, d)",
            "l = Inversion(g, k)",
            "s = Sequence(Segment((n, 1), (n, 2)), n, -1, 1)",
            "a = Inversion(g, s)",
            "b = Inversion(g, a)",
            "G = Sequence(Circle((3*cos(n*120°), 3*sin(n*120°)), 2), n, 1, 3)",
            "S1 = Sequence(Inversion(Element(G, i), G), i, 1, 3)",
            "S2 = Sequence(Inversion(Element(G, i), S1), i, 1, 3)",
            "X = Element(k, 2)",
        ];
        const c = scene(...text);
        expect(lines(c)).toEqual(text);
        expect(natures(c, "k")).toEqual(["circle", "line", "circle"]);
        expect(natures(c, "l")).toEqual(["line", "line", "line"]);
        items(c, "l").forEach((points, n) =>
            points.forEach(([x]) => expect(x).toBe(n - 1)),
        );
        expect(natures(c, "a")).toEqual(["arc", "segment", "arc"]);
        expect(natures(c, "b")).toEqual(["segment", "segment", "segment"]);
        expect(items(c, "b").map((ends) => ends.flat().length)).toEqual([
            6, 6, 6,
        ]);
        expect(items(c, "S1")).toHaveLength(9);
        expect(items(c, "S2")).toHaveLength(27);
        // An inverse in its own circle is itself.
        expect(items(c, "S1")[0].slice(0, 2)).toEqual([[-1.5, 2.598076, 0], 2]);
        expect(c.getObj("X")!.familytype).toBe("line");
        for (const name of ["k", "l", "a", "b", "S2"])
            expect(path(c, name).split("M"), name).toHaveLength(
                list(c, name).items.length + 1,
            );
        const other = await reopened(c, text);
        for (const name of ["k", "l", "a", "b", "S2"])
            expect(path(other, name), name).toBe(path(c, name));
        move(c, "A", [1, 0, 0]);
        expect(natures(c, "k")).toEqual(["circle", "circle", "line"]);
        // Of another kind now.
        expect(c.getObj("X")!.defined).toBe(false);
    });

    it("by inversions, of polygons, sampled once", async () => {
        const text = [
            ...BASE,
            "p = Sequence(Polygon((n, 1), (n + 1, 1), (n, 2)), n, 1, 2)",
            "q = Inversion(g, p)",
            "r = Inversion(g, q)",
            "t = Rotation(A, q, 90°)",
        ];
        const c = scene(...text);
        const counts = (name: string) =>
            list(c, name).elements.map(({ length }) => length);
        expect(counts("p")).toEqual([3, 3]);
        expect(counts("q").every((count) => count >= 96)).toBe(true);
        expect(counts("r")).toEqual(counts("q"));
        expect(counts("t")).toEqual(counts("q"));
        const back = items(c, "r").filter(([point]) => point);
        expect(back.every(([[x, y]]) => y >= 1 - 1e-6 && x >= 1 - 1e-6)).toBe(
            true,
        );
        await reopened(c, text);
    });

    it("by a macro that maps points, of an object in a Sequence, or of a list", async () => {
        const text = [
            ...BASE,
            "L = {(1, 0), (2, 0), (4, 0)}",
            "d = Sequence(Line((n, 1), (n, 2)), n, -1, 1)",
            "s = Sequence(Segment((n, 1), (n, 2)), n, 0, 2)",
            "z = Sequence(Line((n, 1), (n + 1, 2)), n, 0, 2)",
            "p = Sequence(Polygon((n, 1), (n + 1, 1), (n, 2)), n, 1, 2)",
            "a = Sequence(Moitié(A, Circle(B, n)), n, 1, 3)",
            "b = Sequence(Inv(g, Line((n, 1), (n, 2))), n, 0, 1)",
            "e = Sequence(Inv(g, Segment((n, 1), (n, 2))), n, -1, 1)",
            "h = Sequence(Moitié(A, Segment((n, 1), (n, 2))), n, -1, 1)",
            "f = Sequence(Cubique(Polygon((n, 1), (n + 1, 1), (n, 2))), n, 1, 2)",
            "L' = Moitié(A, L)",
            "d' = Inv(g, d)",
            "s' = Inv(g, s)",
            "p' = Moitié(A, p)",
            "p'' = Inv(g, p)",
            "j = Sequence(Inv(Circle(A, n), d), n, 1, 2)",
        ];
        const c = scene(...text);
        expect(lines(c)).toEqual(text);
        expect(items(c, "a").map(([o, r]) => [o[0], r])).toEqual([
            [2, 0.5],
            [2, 1],
            [2, 1.5],
        ]);
        expect(natures(c, "b")).toEqual(["line", "circle"]);
        expect(natures(c, "e")).toEqual(["arc", "segment", "arc"]);
        expect(natures(c, "h")).toEqual(["segment", "segment", "segment"]);
        expect(list(c, "f").elements).toHaveLength(2);
        expect(items(c, "L'").map(([p]) => p[0])).toEqual([0.5, 1, 2]);
        expect(natures(c, "d'")).toEqual(["circle", "line", "circle"]);
        expect(natures(c, "s'")).toEqual(["segment", "arc", "arc"]);
        expect(items(c, "p'").slice(0, 3)).toEqual([
            [[0.5, 0.5, 0]],
            [[1, 0.5, 0]],
            [[0.5, 1, 0]],
        ]);
        expect(list(c, "p''").elements[0].length).toBeGreaterThan(90);
        expect(natures(c, "j")).toEqual([
            "circle",
            "line",
            "circle",
            "circle",
            "line",
            "circle",
        ]);
        const other = await reopened(c, text);
        for (const name of ["b", "e", "d'", "s'", "p''"])
            expect(path(other, name), name).toBe(path(c, name));
        // A list's elements aren't mapped to curves.
        for (const source of [
            "X = Cubique(Sequence(Line((n, 1), (n + 1, 2)), n, 1, 2))",
            "X = Cubique(z)",
        ])
            expect(() => type(c, source), source).toThrow(
                expect.objectContaining({ key: "arguments" }),
            );
        expect(lines(c)).toEqual(text);
        // But a Sequence repeats the curve, a locus, of a line's image.
        type(c, "X = Sequence(Cubique(Line((n, 1), (n + 1, 2))), n, 1, 2)");
        c.flush();
        expect(list(c, "X").nature).toBe("curve");
        items(c, "X").forEach((points, rank) => {
            const drawn = points.filter(Boolean);
            expect(drawn.length).toBeGreaterThan(10);
            // (x, x - n + 1) to (x, x - n + 1 + x³), x rounded to 10⁻⁶.
            drawn.forEach(([x, y]) =>
                expect((y - x + rank - x ** 3) / (1 + Math.abs(y))).toBeCloseTo(
                    0,
                    5,
                ),
            );
        });
    });

    it("are in a macro's body, and sampled again by a zoom", async () => {
        const c = createConstruction([800, 600]);
        const body = [
            ["Cir", "g", [0, 1]],
            ["Seq", "s", ["segment", [["n", "0", "2"]], "[n,1]", "[n,2]"]],
            ["Inv", "k", [2, 3]],
            ["Rot", "r", [0, 4, "90°"]],
            ["El", "e", [5, 2, "arc"]],
        ];
        readDgo(c, {
            dgo: 1,
            v: { o: [400, 300], u: 40, w: 800, h: 600 },
            o: [
                ["Pt", "A", [0, 0]],
                ["Pt", "B", [2, 0]],
                ["Mac", "m", [0, 0, [0, 1]]],
                ["Out", "r", [2, 1]],
                ["Out", "e", [2, 2]],
            ],
            mac: [
                {
                    n: "Pavage",
                    f: ["r", "e"],
                    m: [{ i: [["point"], ["point"]], b: body, f: [5, 6] }],
                },
            ],
        });
        c.flush();
        expect(natures(c, "r")).toEqual(["segment", "arc", "arc"]);
        expect(c.getObj("e")!.defined).toBe(true);
        move(c, "A", [1, 0, 0]);
        expect(natures(c, "r")).toEqual(["arc", "segment", "arc"]);
        expect(c.getObj("e")!.defined).toBe(false);
        const other = createConstruction([800, 600]);
        readDgo(other, await describeDgo(c));
        other.flush();
        expect(path(other, "r")).toBe(path(c, "r"));
        const d = scene(
            ...BASE,
            "p = Sequence(Polygon((n, 1), (n + 1, 1), (n, 2)), n, 1, 1)",
            "q = Inversion(g, p)",
        );
        expect(list(d, "q").readsView).toBe(true);
    });

    it("refuse what isn't a list of objects, and keep a list's style", async () => {
        const c = scene(...BASE, "k = Sequence(Circle(A, n), n, 1, 3)");
        const k = c.getObj("k")!;
        k.stroke_color = "#ff0000";
        type(c, "u = Rotation(B, k, 30°)");
        expect(c.getObj("u")!.stroke_color).toBe("#ff0000");
        expect(() => type(c, "X = Sphere(A, k)")).toThrow();
        await reopened(c, lines(c) as string[]);
    });
});
