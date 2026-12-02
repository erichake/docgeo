import { describe, expect, it } from "vitest";
import "../../src/construction";
import type { construction } from "../../src/construction";
import { describeDgo, figureObjects, readDgo, readMacros } from "../../src/dgo";
import { isCommand } from "../../src/editor/catalog";
import {
    add,
    figureIndex,
    lineOf,
    resolve,
    sequenceLines,
} from "../../src/editor/figure";
import { emptyLibrary, merge, sameMacro } from "../../src/editor/library";
import { appliedBy, macroIndex } from "../../src/editor/macro";
import { parseLine } from "../../src/editor/text";
import type { list_object } from "../../src/objects/list_object";
import type { point_object } from "../../src/objects/point_object";
import { vNorm, vSub, type Vec3 } from "../../src/vec";
import { createConstruction, disposeFigures, expectClose } from "./figures";

disposeFigures();

const VIEW = { o: [400, 300], u: 40, w: 800, h: 600 };

// The circumcenter and the circumcircle of three points.
const CIRCUM = {
    n: "Circonscrit",
    f: ["o", "c"],
    m: [
        {
            i: [["point"], ["point"], ["point"]],
            b: [
                ["TC", "o", [0, 1, 2, 3]],
                ["Cir", "c", [3, 0]],
            ],
            f: [3, 4],
        },
    ],
};
// A point of a ray, at a distance.
const ALONG = {
    n: "Long",
    f: ["P"],
    m: [
        {
            i: [["point"], ["point"], ["number"]],
            b: [["Fp", "P", [["A+k*(B-A)", { A: 0, B: 1, k: 2 }]]]],
            f: [3],
        },
    ],
};
// One of the intersections of two conics, after a Circonscrit, unused.
const MEET = {
    n: "Rencontre",
    f: ["I"],
    m: [
        {
            i: [["conic"], ["conic"], ["point"]],
            b: [
                ["Mac", "m", [0, 0, [2, 2, 2]]],
                ["Int", "I", [0, 1, 1]],
            ],
            f: [4],
        },
    ],
};

// The middle of two points, and the inverse of a line, through the center or
// not.
const MIDDLE = {
    n: "Moitié",
    f: ["M"],
    m: [
        {
            i: [["point"], ["point"]],
            b: [["Mid", "M", [0, 1]]],
            f: [2],
        },
    ],
};
const INVERTED = {
    n: "Inverse",
    f: ["c"],
    m: [
        {
            i: [["point"], ["circle"], ["point"], ["point"]],
            b: [
                ["Line", "d", [3, 4]],
                ["Inv", "c", [2, 5]],
            ],
            f: [6],
        },
    ],
};

function scene(space: boolean, ...sources: string[]) {
    const c = createConstruction([800, 600]);
    readDgo(c, {
        dgo: 1,
        v: { ...VIEW, ...(space && { "3d": 1 }) },
        o: [],
        mac: [CIRCUM, ALONG, MEET, MIDDLE, INVERTED],
    });
    sources.forEach((source) => type(c, source));
    c.flush();
    return c;
}
const parse = (c: construction, source: string) =>
    parseLine(source, (name) => isCommand(name) || macroIndex(c, name) >= 0);
const type = (c: construction, source: string) => {
    const line = parse(c, source);
    (sequenceLines(c, line) ?? [line])
        .map((line) => resolve(c, line))
        .forEach((spec) => add(c, spec));
};
const lines = (c: construction) =>
    figureObjects(c).map((object) =>
        lineOf(object, figureIndex(c), figureObjects(c)),
    );
const list = (c: construction, name: string) => c.getObj(name) as list_object;
const items = (c: construction, name: string) =>
    list(c, name).items as Vec3[][];
const path = (c: construction, name: string) => {
    const object = list(c, name);
    return object.dom.dom().querySelector("path")!.getAttribute("d")!;
};
const move = (c: construction, name: string, to: Vec3) => {
    const point = c.getObj(name) as point_object;
    point.coords = to;
    c.invalidateGeometry(point);
    c.flush();
};
async function reopened(c: construction) {
    const other = createConstruction([800, 600]);
    readDgo(other, await describeDgo(c));
    other.flush();
    return other;
}

describe("Sequences of objects", () => {
    it("repeat a command, whose arguments read the variable, following the figure", async () => {
        const text = [
            "A = (0, 4)",
            "B = (-2, 0)",
            "C = (4, 0)",
            "d = Line(B, C)",
            "k = 3",
            "H = Sequence(Orthocenter((n, 2), B, C), n, 1, k)",
            "s = Sequence(Segment(A, Midpoint(B, (n, 0))), n, 1, 2)",
            "p = Sequence(Perpendicular((n, 1), d), n, 1, 2)",
            "r = Sequence(Ray(A, (n, 0)), n, 1, 2)",
            "c = Sequence(Circle(A, (n, 4)), n, 1, 2)",
            "a = Sequence(Arc(A, (n, 0), C), n, 1, 2)",
            "g = Sequence(Rotation(A, Polygon(A, (n, 0), C), 90*n°), n, 1, 2)",
            "e = Sequence(Ellipse(B, C, (n, 4)), n, 1, 2)",
            "q = Sequence(Sequence(Midpoint(A, (i, j)), j, 1, i), i, 1, 2)",
            "f = Sequence(Midpoint(A, Element(H, n)), n, 1, 2)",
        ];
        const c = scene(false, ...text);
        expect(lines(c)).toEqual(text);
        expect(items(c, "H")).toHaveLength(3);
        // y_H = -(x-b)(x-c)/y.
        items(c, "H").forEach(([[x, y]], index) =>
            expectClose(
                [x, y, 0],
                [index + 1, (-(index + 3) * (index - 3)) / 2, 0],
            ),
        );
        expectClose(items(c, "s")[1][1], [0, 0, 0]);
        expect(list(c, "p").nature).toBe("line");
        expect(list(c, "r").nature).toBe("ray");
        expect(path(c, "r").split("M")).toHaveLength(3);
        expect(list(c, "c").nature).toBe("circle");
        expect(items(c, "c").map((item) => item[1])).toEqual([1, 2]);
        expect(list(c, "a").nature).toBe("arc");
        const [arc] = items(c, "a");
        expect(
            [arc[0], arc.at(-1)!].map(([x, y]) =>
                [x, y].map((v) => Math.round(v * 1e9) / 1e9 || 0),
            ),
        ).toEqual(
            expect.arrayContaining([
                [0, 4],
                [4, 0],
            ]),
        );
        expect(path(c, "a")).toMatch(/^M[^M]+C[^M]+M/);
        expect(list(c, "g").nature).toBe("polygons");
        expect(list(c, "e").nature).toBe("conic");
        expect(c.getObj("q")!.scriptValue(false)).toEqual([
            [[0.5, 2.5]],
            [
                [1, 2.5],
                [1, 3],
            ],
        ]);
        expectClose(
            [items(c, "f")[0][0][0], items(c, "f")[0][0][1], 0],
            [0.5, (4 + items(c, "H")[0][0][1]) / 2, 0],
        );
        const other = await reopened(c);
        expect(lines(other)).toEqual(text);
        expect(await describeDgo(other)).toEqual(await describeDgo(c));
        expect(items(other, "H")).toEqual(items(c, "H"));
        move(c, "B", [-3, 0, 0]);
        expectClose(
            [items(c, "H")[0][0][0], items(c, "H")[0][0][1], 0],
            [1, (4 * 3) / 2, 0],
        );
    });

    it("repeat a macro, of one of its finals, its numbers formulas of the variable", async () => {
        const c = scene(
            false,
            "A = (0, 0)",
            "B = (4, 0)",
            "o = Sequence(Circonscrit(A, B, (n, 3)), n, 1, 3)",
            "_, c = Sequence(Circonscrit(A, B, (n, 3)), n, 1, 3)",
            "P = Sequence(Long(A, B, n / 2), n, 0, 2)",
            "Q = Sequence(Circle(Long(A, B, n), 1), n, 0, 2)",
            "R = Sequence(Long(A, Midpoint(A, B), n), n, 0, 2)",
        );
        const text = [
            "A = (0, 0)",
            "B = (4, 0)",
            "o = Sequence(Element(Circonscrit(A, B, (n, 3)), 1), n, 1, 3)",
            "c = Sequence(Element(Circonscrit(A, B, (n, 3)), 2), n, 1, 3)",
            "P = Sequence(Long(A, B, n / 2), n, 0, 2)",
            "Q = Sequence(Circle(Long(A, B, n), 1), n, 0, 2)",
            "R = Sequence(Long(A, Midpoint(A, B), n), n, 0, 2)",
        ];
        expect(lines(c)).toEqual(text);
        items(c, "c").forEach(([center, r], index) => {
            const gap = vNorm(vSub(center, [index + 1, 3, 0]));
            expect(gap).toBeCloseTo(r as unknown as number, 9);
        });
        expect(c.getObj("P")!.scriptValue(false)).toEqual([
            [0, 0],
            [2, 0],
            [4, 0],
        ]);
        expect(items(c, "Q").map(([center]) => center[0])).toEqual([0, 4, 8]);
        expect(c.getObj("R")!.scriptValue(false)).toEqual([
            [0, 0],
            [2, 0],
            [4, 0],
        ]);
        // Only what it reads.
        expect(c.getObj("A")!.children).toHaveLength(5);
        expect(await reopened(c).then(lines)).toEqual(text);
        // Nothing left of the variable.
        expect(c.getObj("n")).toBeUndefined();
        c.removeObject(c.getObj("B")!);
        expect(lines(c)).toEqual(["A = (0, 0)"]);
    });

    it("keep a name an object has, are redefined, and refuse what they can't draw", () => {
        const c = scene(
            false,
            "A = (0, 0)",
            "n = 2",
            "m = Sequence(Midpoint(A, (n, 0)), n, 1, n)",
        );
        expect(lines(c)[2]).toBe("m = Sequence(Midpoint(A, (n, 0)), n, 1, n)");
        expect(c.getObj("n")!.children).toEqual([c.getObj("m")]);
        expect(c.getObj("m")!.scriptValue(false)).toEqual([
            [0.5, 0],
            [1, 0],
        ]);
        for (const [source, key] of [
            ["f = Sequence(Circonscrit(A, (n, 0)), n, 1, 2)", "arguments"],
            [
                "f = Sequence(Element(Circonscrit(A, A, (n, 0)), 3), n, 1, 2)",
                "arguments",
            ],
            ["f = Sequence(Midpoint(A, Z), n, 1, 2)", "unknown_object"],
            ["f = Sequence(Point(Line(A, (n, 1))), n, 1, 2)", "syntax"],
            [
                "f, g, h = Sequence(Circonscrit(A, A, A), n, 1, 2)",
                "macro_names",
            ],
            ["f, g = Sequence(Midpoint(A, A), n, 1, 2)", "macro_unknown"],
        ])
            expect(() => type(c, source), source).toThrow(
                expect.objectContaining({ key }),
            );
        expect(lines(c)).toHaveLength(3);
        expect(c.getObj("n")!.scriptValue(false)).toBe(2);
    });

    it("take each intersection as at first, whatever the terms before", async () => {
        const text = [
            "A = (-1, 0)",
            "B = (1, 0)",
            "k = 0",
            "e = Ellipse(A, B, (2, 0))",
            "f = Sequence(Rencontre(e, Ellipse((0, n), (0, -n), (n + k, n)), A), n, 1, 3)",
        ];
        const c = scene(false, ...text);
        const before = JSON.stringify(items(c, "f"));
        const saved = JSON.stringify(await describeDgo(c));
        c.invalidateGeometry(c.getObj("e")!);
        c.flush();
        expect(JSON.stringify(items(c, "f"))).toBe(before);
        expect(JSON.stringify(await describeDgo(c))).toBe(saved);
        expect(JSON.stringify(items(await reopened(c), "f"))).toBe(before);
    });

    it("map points written in the line, and a list's items", async () => {
        const text = [
            "A = (0, 0)",
            "B = (4, 0)",
            "g = Circle(A, 2)",
            "L = {(1, 0), (2, 0), (4, 0)}",
            "d = Line(A, B)",
            "P = Rotation(A, (1, 0), 90°)",
            "r = Sequence(Rotation(A, (n, 0), 90°), n, 1, 2)",
            "h = Sequence(Dilation(A, (n, 1), 2), n, 1, 2)",
            "s = Sequence(Reflect(B, (n, 1)), n, 1, 2)",
            "q = Sequence(Reflect(d, (n, 1)), n, 1, 2)",
            "t = Sequence(Translation([1, n], (n, 1)), n, 1, 2)",
            "i = Sequence(Inversion(g, Element(L, n)), n, 1, 3)",
            "m = Sequence(Moitié(A, (n, 1)), n, 1, 2)",
            "w = Sequence(Moitié(A, Moitié(A, Element(L, n))), n, 1, 2)",
        ];
        const c = scene(false, ...text);
        expect(lines(c)).toEqual(text);
        expectClose((c.getObj("P") as point_object).coords, [0, 1, 0]);
        const ends = (name: string) =>
            items(c, name).map(([point]) =>
                [...point].map((v) => Math.round(v * 1e9) / 1e9 || 0),
            );
        expect(ends("r")).toEqual([
            [0, 1],
            [0, 2],
        ]);
        expect(ends("h")).toEqual([
            [2, 2],
            [4, 2],
        ]);
        expect(ends("s")).toEqual([
            [7, -1],
            [6, -1],
        ]);
        expect(ends("q")).toEqual([
            [1, -1],
            [2, -1],
        ]);
        expect(ends("t")).toEqual([
            [2, 2],
            [3, 3],
        ]);
        expect(ends("i")).toEqual([
            [4, 0],
            [2, 0],
            [1, 0],
        ]);
        expect(ends("m")).toEqual([
            [0.5, 0.5],
            [1, 0.5],
        ]);
        expect(ends("w")).toEqual([
            [0.25, 0],
            [0.5, 0],
        ]);
        const other = await reopened(c);
        expect(lines(other)).toEqual(text);
        expect(items(other, "w")).toEqual(items(c, "w"));
    });

    it("draw each inverse straight or not, through the center or not", async () => {
        const text = [
            "A = (0, 0)",
            "B = (0.5, 1)",
            "g = Circle(A, 2)",
            "c = Sequence(Inversion(g, Line((n, 1), (n, 2))), n, -1, 1)",
            "d = Sequence(Inversion(g, Line((n, 1), (n, 2))), n, 0, 1)",
            "k = Sequence(Inversion(g, Circle((n, 0), 1)), n, 1, 2)",
            "s = Sequence(Inversion(g, Segment((n, 1), (n, 2))), n, 0, 1)",
            "a = Sequence(Inversion(g, Segment((n, 1), (n, 2))), n, 1, 0, -1)",
            "i = Sequence(Inversion(g, Inversion(g, Line((n, 1), (n, 2)))), n, 0, 1)",
            "r = Sequence(Rotation(A, Inversion(g, Line((n, 1), (n, 2))), 90°), n, 0, 1)",
            "m = Sequence(Inverse(A, g, (n, 1), (n, 2)), n, 0, 1)",
            "o = Sequence(Circle(Center(Inversion(g, Circle((n, 0), 1))), 1), n, 0, 2)",
            "v = Sequence(Circle(Inversion(g, (n, 0)), B), n, 0, 1)",
        ];
        const c = scene(false, ...text);
        expect(lines(c)).toEqual(text);
        const radii = (name: string) =>
            items(c, name).map((item) => {
                const r = item[1] as unknown;
                return typeof r === "number" ? Math.round(r * 1e9) / 1e9 : r;
            });
        const line = expect.any(Array);
        expect(radii("c")).toEqual([2, line, 2]);
        expect(items(c, "c")[1].map(([x]) => x)).toEqual([0, 0]);
        expect(radii("d")).toEqual([line, 2]);
        expect(list(c, "d").nature).toBe("circle");
        expect(radii("k")).toEqual([line, 1.333333333]);
        expect(
            items(c, "k")[0].map(([x]) => Math.round(x * 1e9) / 1e9),
        ).toEqual([2, 2]);
        expect(items(c, "s").map(({ length }) => length > 3)).toEqual([
            false,
            true,
        ]);
        expect(items(c, "a").map(({ length }) => length > 3)).toEqual([
            true,
            false,
        ]);
        expect(radii("i")).toEqual([line, line]);
        items(c, "i").forEach((points, n) =>
            points.forEach(([x]) => expect(x).toBeCloseTo(n, 9)),
        );
        expect(radii("r")).toEqual([line, 2]);
        expect(radii("m")).toEqual([line, 2]);
        // No center for a line.
        expect(radii("o")).toEqual([1, undefined, 1]);
        expect(radii("v")[0]).toBeUndefined();
        for (const name of ["c", "d", "k", "s", "a", "i", "r", "m"]) {
            expect(path(c, name), name).not.toMatch(/NaN|undefined/);
            expect(path(c, name).split("M"), name).toHaveLength(
                items(c, name).length + 1,
            );
        }
        const other = await reopened(c);
        expect(lines(other)).toEqual(text);
        expect(await describeDgo(other)).toEqual(await describeDgo(c));
        for (const name of ["c", "k", "i", "m"])
            expect(path(other, name), name).toBe(path(c, name));
        // A drag may make another one straight.
        move(c, "A", [1, 0, 0]);
        expect(radii("c")[2]).toEqual(line);
        expect(radii("c")[1]).toBe(2);
    });

    it("are in space too", () => {
        const c = scene(
            true,
            "A = (0, 0, 1)",
            "B = (2, 0, 1)",
            "m = Sequence(Midpoint(A, (n, 0, 3)), n, 1, 2)",
            "c = Sequence(Circle(A, (n, 0, 1)), n, 1, 2)",
        );
        expectClose(items(c, "m")[1][0], [1, 0, 2]);
        expectClose(items(c, "c")[0][2], [0, 0, 1]);
    });

    // Yves Martin's vase of k flowers, turned around (Oz), in space.
    it("repeat curves: images of a parametric curve, loci", async () => {
        const text = [
            "O = (0, 0, 0)",
            "k = 5",
            "V1 = Curve((4 cos(t) cos(4t), 4 sin(t) cos(4t), 2 cos(4t)^2), t, 0, 720)",
            "s = Sequence(Rotation(O, V1, 360*u/k), u, 0, k - 1)",
            "A = (1, 0, 0)",
            "d = Line(O, A)",
            "r = Sequence(Rotation(d, V1, 90*u), u, 1, 2)",
            "f(x) = x^2",
            "g = Sequence(Rotation(O, f, 90*u), u, 1, 2)",
        ];
        const c = scene(true, ...text);
        expect(lines(c)).toEqual(text);
        expect(list(c, "s").nature).toBe("curve");
        expect(items(c, "s")).toHaveLength(5);
        // The second flower is the first turned by 72° around (Oz).
        const turn = (Math.PI * 2) / 5;
        const [x, y, z] = items(c, "s")[0][10];
        expectClose(items(c, "s")[1][10], [
            x * Math.cos(turn) - y * Math.sin(turn),
            x * Math.sin(turn) + y * Math.cos(turn),
            z,
        ]);
        expect(path(c, "s").split("M").length).toBeGreaterThan(5);
        // A half turn around (Ox): (x, y, z) to (x, -y, -z).
        const [a, b, h] = items(c, "s")[0][10];
        expectClose(items(c, "r")[1][10], [a, -b, -h]);
        expect(list(c, "g").nature).toBe("curve");
        expect(items(c, "g")).toHaveLength(2);
        const k = c.getObj("k")!;
        (k as never as { value: number }).value = 7;
        c.invalidateGeometry(k);
        c.flush();
        expect(items(c, "s")).toHaveLength(7);
        expect(lines(await reopened(c))).toEqual([
            ...text.slice(0, 1),
            "k = 7",
            ...text.slice(2),
        ]);
    });

    it("are in a macro's body, with the macros they apply, carried with it", () => {
        const ray = {
            n: "Rayons",
            f: ["s"],
            m: [
                {
                    i: [["point"], ["point"]],
                    b: [
                        [
                            "Seq",
                            "s",
                            [
                                "object",
                                [["n", "1", "3"]],
                                [
                                    "C1",
                                    [
                                        [
                                            "Out",
                                            [
                                                [
                                                    "Mac",
                                                    [
                                                        1,
                                                        0,
                                                        [0, 1, ["var", "n"]],
                                                    ],
                                                ],
                                                1,
                                            ],
                                        ],
                                        1,
                                    ],
                                ],
                            ],
                        ],
                    ],
                    f: [2],
                },
            ],
        };
        const mac = [CIRCUM, ALONG, ray];
        const c = createConstruction([800, 600]);
        readDgo(c, {
            dgo: 1,
            v: VIEW,
            o: [
                ["Pt", "A", [0, 0]],
                ["Pt", "B", [2, 0]],
                ["Mac", "m", [2, 0, [0, 1]]],
                ["Out", "s", [2, 1]],
            ],
            mac,
        });
        c.flush();
        const centers = () => items(c, "s").map(([center]) => center[0]);
        expect(centers()).toEqual([2, 4, 6]);
        move(c, "B", [1, 0, 0]);
        expect(centers()).toEqual([1, 2, 3]);
        const library = {
            macros: readMacros(mac, [], {}),
            folders: [[], [], []],
        };
        const merged = merge(
            emptyLibrary(),
            library,
            ["Rayons"],
            false,
        ).library;
        expect(merged.macros.map(({ name }) => name)).toEqual([
            "Long",
            "Rayons",
        ]);
        expect(appliedBy(merged.macros[1].methods[0].body[0])).toEqual([0]);
        expect(
            sameMacro(
                merged.macros,
                merged.macros[1],
                library.macros,
                library.macros[2],
            ),
        ).toBe(true);
    });

    it("take a hundred terms of a macro in a few milliseconds", () => {
        const c = scene(
            false,
            "A = (0, 0)",
            "B = (4, 0)",
            "_, c = Sequence(Circonscrit(A, B, (n, 3)), n, 1, 100)",
        );
        const start = performance.now();
        for (let k = 0; k < 20; k++) move(c, "A", [k / 10, 0, 0]);
        const spent = (performance.now() - start) / 20;
        expect(spent).toBeLessThan(16);
    });

    it("read L(n), or L[n] from 0, of a list of objects as its item, an argument", () => {
        const c = scene(
            true,
            "A = (1, 0, 0)",
            "L = Sequence(Line((k, 0, 0), (k, 0, 1)), k, 0, 2)",
            "b = Circle(L[1], A)",
            "e = Circle(L(2), A)",
            "s = Sequence(Circle(L[k], (x(A), y(A), k)), k, 0, 2)",
            "t = Sequence(Circle(L[2*k], A), k, 0, 1)",
        );
        expect(lines(c).slice(2)).toEqual([
            "b = Circle(Element(L, 2), A)",
            "e = Circle(Element(L, 2), A)",
            "s = Sequence(Circle(Element(L, k + 1), (x(A), y(A), k)), k, 0, 2)",
            "t = Sequence(Circle(Element(L, (2*k) + 1), A), k, 0, 1)",
        ]);
        expect(c.getObj("b")!.defined).toBe(true);
        expect(items(c, "s").map(([center, r]) => [center, r])).toEqual([
            [[0, 0, 0], 1],
            [[1, 0, 1], 0],
            [[2, 0, 2], 1],
        ]);
        expect(items(c, "t").map(([center]) => center)).toEqual([
            [0, 0, 0],
            [2, 0, 0],
        ]);
        // A line isn't a radius.
        expect(() => type(c, "f = Circle(A, L[1])")).toThrow(
            expect.objectContaining({ key: "arguments" }),
        );
    });
});
