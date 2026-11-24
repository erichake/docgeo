import { describe, expect, it, vi } from "vitest";
// First, as in main.ts: the object classes import each other.
import "../../src/construction";
import type { construction } from "../../src/construction";
import { createConstruction, disposeFigures } from "./figures";
import { describeDgo, figureObjects, readDgo } from "../../src/dgo";
import {
    figureIndex,
    lineOf,
    resolveWithSliders,
} from "../../src/editor/figure";
import { isCommand } from "../../src/editor/catalog";
import { parseLine } from "../../src/editor/text";
import { add } from "../../src/editor/figure";
import { locusRequest } from "../../src/import/locus_equation";
import type { algebraic_object } from "../../src/objects/algebraic_object";
import type { expression_object } from "../../src/objects/expression_object";
import type { point_on_object } from "../../src/objects/point_on_object";
import type { Vec3 } from "../../src/vec";

disposeFigures();

function figure(): construction {
    const c = createConstruction([800, 600]);
    readDgo(c, { dgo: 1, v: { o: [400, 300], u: 40, w: 800, h: 600 }, o: [] });
    return c;
}

const type = (c: construction, text: string) =>
    add(c, resolveWithSliders(c, parseLine(text, isCommand), undefined, []));

const lines = (c: construction): string[] => {
    const index = figureIndex(c);
    const objects = figureObjects(c);
    return objects.map((object) => lineOf(object, index, objects)!);
};

const points = (c: construction, name: string): Vec3[] =>
    (c.getObj(name) as algebraic_object).points.filter(
        (point): point is Vec3 => point !== null,
    );

// Until every point of the curve satisfies `on`, many of them, across the
// window: the whole curve, not its swept part.
const curve = async (
    c: construction,
    name: string,
    on: (x: number, y: number) => number,
) =>
    vi.waitFor(
        () => {
            c.flush();
            const found = points(c, name);
            expect(found.length).toBeGreaterThan(100);
            expect(
                Math.max(...found.map(([x, y]) => Math.abs(on(x, y)))),
            ).toBeLessThan(1e-3);
            expect(
                Math.max(...found.map(([x]) => Math.abs(x))),
            ).toBeGreaterThan(5);
        },
        { timeout: 20000, interval: 50 },
    );

describe("Algebraic curves", () => {
    it("are typed as equations of any degree, with no Giac", () => {
        const c = figure();
        const text = ["a = Slider(1, 5, 3)", "f = x^3 + y^3 = a x y"];
        text.forEach((line) => type(c, line));
        c.flush();
        expect(lines(c)).toEqual(text);
        // Its distance to the curve, about.
        const away = ([x, y]: Vec3, a: number) =>
            Math.abs(x ** 3 + y ** 3 - a * x * y) /
            Math.hypot(3 * x * x - a * y, 3 * y * y - a * x);
        const found = points(c, "f");
        expect(found.length).toBeGreaterThan(100);
        expect(Math.max(...found.map((p) => away(p, 3)))).toBeLessThan(1e-3);
        // Through (3/2, 3/2), the folium's loop.
        expect(
            Math.min(...found.map(([x, y]) => Math.hypot(x - 1.5, y - 1.5))),
        ).toBeLessThan(0.01);
        // A point on it, and the curve following its slider.
        type(c, "P = Point(f, 10)");
        const a = c.getObj("a") as expression_object;
        a.value = 2;
        c.invalidateGeometry(a);
        c.flush();
        expect(Math.max(...points(c, "f").map((p) => away(p, 2)))).toBeLessThan(
            1e-3,
        );
        expect(away((c.getObj("P") as point_on_object).coords, 2)).toBeLessThan(
            1e-2,
        );
        // Where it was, the view moved.
        const point = c.getObj("P") as point_on_object;
        const [x, y] = point.coords;
        c.GRID.ORG = [c.GRID.ORG[0] + 37, c.GRID.ORG[1] - 11];
        c.invalidateProjection();
        c.flush();
        expect(point.coords[0]).toBeCloseTo(x, 2);
        expect(point.coords[1]).toBeCloseTo(y, 2);
        // No line across a pole.
        type(c, "r = y = 1/x");
        expect(
            points(c, "r").filter(
                ([x, y]) => Math.abs(x) < 0.05 && Math.abs(y) < 5,
            ),
        ).toEqual([]);
        expect(points(c, "r").length).toBeGreaterThan(100);
        // A conic stays one.
        type(c, "g = x^2 + 2y^2 = 4");
        expect(lines(c).at(-1)).toBe("g = x^2 + 2y^2 = 4");
        expect(c.getObj("g")!.constructor.name).toBe("equation_conic_object");
    });

    it("keep their cusps, their crossings and their close branches", () => {
        const c = figure();
        c.GRID.ORG = [403, 305];
        c.invalidateProjection();
        const pieces = (name: string) =>
            (c.getObj(name) as algebraic_object).points
                .reduce<Vec3[][]>(
                    (all, point) => {
                        if (point) all.at(-1)!.push(point);
                        else all.push([]);
                        return all;
                    },
                    [[]],
                )
                .filter((piece) => piece.length);
        // The chords' midpoints, near the origin.
        const chords = (name: string) =>
            pieces(name)
                .flatMap((piece) =>
                    piece
                        .slice(1)
                        .map(([x, y], k) => [
                            (x + piece[k][0]) / 2,
                            (y + piece[k][1]) / 2,
                        ]),
                )
                .filter(([x, y]) => Math.hypot(x, y) < 0.5);
        // Within half a pixel.
        const NEAR = 0.5 / 40;
        type(c, "f = y^2 = x^3");
        c.flush();
        expect(pieces("f")).toHaveLength(1);
        expect(
            Math.min(...points(c, "f").map(([x, y]) => Math.hypot(x, y))),
        ).toBeLessThan(NEAR);
        type(c, "g = x^2 = y^2 + y^3");
        c.flush();
        chords("g").forEach(([x, y]) =>
            expect(
                Math.abs(Math.abs(x) - Math.abs(y) * Math.sqrt(1 + y)),
            ).toBeLessThan(NEAR),
        );
        type(c, "h = (y - x/3) (y - x/3 - 0.06) (x^2 + 1) = 0");
        c.flush();
        const [first, second, ...others] = pieces("h");
        expect(others).toEqual([]);
        [first, second].forEach((piece) => {
            const xs = piece.map(([x]) => x);
            expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(19);
        });
    });

    it("are the equations of a locus or of an envelope, by Giac, kept in the file", async () => {
        const c = figure();
        const text = [
            "D = (-1, -1)",
            "G = (1, -1)",
            "s = Segment(D, G)",
            "M = Point(s, 0.5)",
            "A = (0, 3)",
            "P = Midpoint(A, M)",
            "L = LocusEquation(P, M)",
            "F = (0, 1)",
            "d = PerpendicularBisector(F, M)",
            "E = Envelope(d, M)",
        ];
        text.forEach((line) => type(c, line));
        c.flush();
        expect(lines(c)).toEqual(text);
        // Meanwhile, the swept parts.
        const widest = (name: string) =>
            Math.max(...points(c, name).map(([x]) => Math.abs(x)));
        expect(widest("L")).toBeCloseTo(0.5, 9);
        expect(widest("E")).toBeLessThan(1.01);
        await curve(c, "L", (_, y) => y - 1);
        // A parabola of focus F and directrix y = -1.
        await curve(c, "E", (x, y) => (x * x - 4 * y) / Math.hypot(2 * x, 4));
        // Another point moved: computed again.
        (c.getObj("A") as unknown as { coords: Vec3 }).coords = [0, 5, 0];
        c.invalidateGeometry(c.getObj("A")!);
        await curve(c, "L", (_, y) => y - 2);
        const saved = await describeDgo(c);
        expect(Object.keys(saved.cas!).length).toBe(2);
        const other = figure();
        readDgo(other, saved);
        other.flush();
        expect(lines(other)).toEqual(lines(c));
        await curve(other, "L", (_, y) => y - 2);
    });

    it("read circles of any radius, still or moving", async () => {
        const c = figure();
        const text = [
            "O = (0.3, -0.2)",
            "Z = (2.1, 1.3)",
            "c = Circle(O, Z)",
            "M = Point(c, 1)",
            "A = (1.5, 0)",
            "P = Midpoint(A, M)",
            "L = LocusEquation(P, M)",
            "d = PerpendicularBisector(A, M)",
            "E = Envelope(d, M)",
            "k = Circle(O, 1.25)",
            "N = Point(k, 1)",
            "Q = Midpoint(A, N)",
            "L' = LocusEquation(Q, N)",
            "D = (-1, 0)",
            "G = (1, 0)",
            "s = Segment(D, G)",
            "T = Point(s, 0.7)",
            "B = (0, 3)",
            "e = Circle(T, B)",
            "p = Perpendicular(T, s)",
            "S = Intersection(e, p, 1)",
            "H = LocusEquation(S, T)",
            "f = Circle(T, 1.25)",
            "R = Intersection(f, p, 1)",
            "J = LocusEquation(R, T)",
        ];
        text.forEach((line) => type(c, line));
        c.flush();
        expect(lines(c)).toEqual(text);
        // Giac's polynomials, without which the swept loci would be right.
        await vi.waitFor(
            async () => {
                c.flush();
                const answers = Object.values((await describeDgo(c)).cas ?? {});
                expect(answers.length).toBe(5);
                for (const answer of answers) expect(answer).toMatch(/^\[.*y/);
            },
            { timeout: 20000, interval: 50 },
        );
        c.flush();
        const answered = (
            name: string,
            on: (x: number, y: number) => number,
        ) => {
            const found = points(c, name);
            expect(found.length).toBeGreaterThan(20);
            expect([
                name,
                Math.max(...found.map(([x, y]) => Math.abs(on(x, y)))) < 1e-3,
            ]).toEqual([name, true]);
        };
        const radius = Math.hypot(1.8, 1.5);
        answered("L", (x, y) => Math.hypot(x - 0.9, y + 0.1) - radius / 2);
        // An ellipse of foci O and A.
        answered(
            "E",
            (x, y) =>
                (Math.hypot(x - 0.3, y + 0.2) +
                    Math.hypot(x - 1.5, y) -
                    radius) /
                2,
        );
        answered("L'", (x, y) => Math.hypot(x - 0.9, y + 0.1) - 0.625);
        // A hyperbola, then two lines.
        answered("H", (x, y) => (y * y - x * x - 9) / Math.hypot(2 * x, 2 * y));
        answered("J", (_, y) => Math.abs(y) - 1.25);
    });

    it("leave out where the construction degenerates", async () => {
        const c = figure();
        const text = [
            "A = (-0.490234375, 2.510546875)",
            "B = (-2.4299804688, -2.5487304688)",
            "C = (4.0580078125, -2.7917968750)",
            "a = Circumcircle(C, A, B)",
            "M = Point(a, 0.7177)",
            // At M = C, U = V: no line.
            "b = Line(A, C)",
            "d = Line(C, B)",
            "f = Perpendicular(M, b)",
            "g = Perpendicular(M, d)",
            "V = Intersection(g, d)",
            "U = Intersection(f, b)",
            "s = Line(U, V)",
            "h = Envelope(s, M)",
            // At M = B and M = C: no triangle.
            "H = Orthocenter(M, B, C)",
            "e = LocusEquation(H, M)",
            // The same, of points on a circle.
            "O = (0.3, 0.2)",
            "Z = (3.1, 1.1)",
            "k = Circle(O, Z)",
            "P = Point(k, 3.7)",
            "Q = Point(k, 5.6)",
            "N = Point(k, 1)",
            "K = Orthocenter(N, P, Q)",
            "l = LocusEquation(K, N)",
            // An embedded line that moves with its point.
            "t = Perpendicular(N, Line(O, N))",
            "S = (4.3, 0.7)",
            "p = Perpendicular(S, t)",
            "T = Intersection(p, t)",
            "L = LocusEquation(T, N)",
        ];
        text.forEach((line) => type(c, line));
        c.flush();
        const answers = async () =>
            Object.values((await describeDgo(c)).cas ?? {}) as string[];
        await vi.waitFor(
            async () => {
                c.flush();
                expect((await answers()).length).toBe(4);
            },
            { timeout: 20000, interval: 50 },
        );
        // A deltoid and a limacon, two circles.
        const degrees = (await answers()).map((answer) =>
            Math.max(
                ...answer
                    .split(/[+-]/)
                    .map((term) =>
                        [...term.matchAll(/[xy](?:\^(\d+))?/g)].reduce(
                            (sum, [, power]) => sum + Number(power ?? 1),
                            0,
                        ),
                    ),
            ),
        );
        expect(degrees.sort()).toEqual([2, 2, 4, 4]);
        c.flush();
        const away = (name: string, on: (x: number, y: number) => number) =>
            Math.max(...points(c, name).map(([x, y]) => Math.abs(on(x, y))));
        // The reflections of the circles in (BC) and (PQ).
        const reflected = (circle: string, from: string, to: string) => {
            const at = (name: string) =>
                (c.getObj(name) as unknown as { coords: Vec3 }).coords;
            const { CENTER, R } = c.getObj(circle) as unknown as {
                CENTER: Vec3;
                R: number;
            };
            const [p, q] = [at(from), at(to)];
            return (x: number, y: number) =>
                Math.hypot(
                    x - (p[0] + q[0] - CENTER[0]),
                    y - (p[1] + q[1] - CENTER[1]),
                ) - R;
        };
        expect(points(c, "e").length).toBeGreaterThan(50);
        expect(points(c, "l").length).toBeGreaterThan(50);
        expect(away("e", reflected("a", "B", "C"))).toBeLessThan(1e-3);
        expect(away("l", reflected("k", "P", "Q"))).toBeLessThan(1e-3);
        // Around the deltoid only: within 3R/2 of the nine-point center.
        const a = c.getObj("a") as unknown as { CENTER: Vec3; R: number };
        const euler = [0, 1].map(
            (i) =>
                ["A", "B", "C"].reduce(
                    (sum, name) =>
                        sum +
                        (c.getObj(name) as unknown as { coords: Vec3 }).coords[
                            i
                        ],
                    -a.CENTER[i],
                ) / 2,
        );
        expect(points(c, "h").length).toBeGreaterThan(100);
        expect(
            away("h", (x, y) => Math.hypot(x - euler[0], y - euler[1])),
        ).toBeLessThan(1.5 * a.R + 1e-2);
        // The pedal of a circle: the foot where N is.
        const [x, y] = (c.getObj("T") as unknown as { coords: Vec3 }).coords;
        expect(
            Math.min(
                ...points(c, "L").map((q) => Math.hypot(q[0] - x, q[1] - y)),
            ),
        ).toBeLessThan(0.15);
    });

    it("read the bodies of macros, their initials the figure's objects", async () => {
        const SIMSON = {
            n: "Simson",
            f: ["c", "P", "s"],
            m: [
                {
                    i: [["point"], ["point"], ["point"]],
                    b: [
                        ["C3p", "c", [0, 1, 2]],
                        ["On", "P", [3, 2]],
                        ["Line", "la", [1, 2]],
                        ["Line", "lb", [2, 0]],
                        ["Perp", "pa", [5, 4]],
                        ["Perp", "pb", [6, 4]],
                        ["Int", "U", [5, 7, 0]],
                        ["Int", "V", [6, 8, 0]],
                        ["Line", "s", [9, 10]],
                    ],
                    f: [3, 4, 11],
                },
            ],
        };
        // Simson's, of a point given, on its circle; and what doesn't move.
        const OF = {
            n: "SimsonDe",
            f: ["s", "c"],
            m: [
                {
                    i: [["point"], ["point"], ["point"], ["point"]],
                    b: [
                        ["Line", "la", [1, 2]],
                        ["Line", "lb", [2, 0]],
                        ["Perp", "pa", [4, 3]],
                        ["Perp", "pb", [5, 3]],
                        ["Int", "U", [4, 6, 0]],
                        ["Int", "V", [5, 7, 0]],
                        ["Line", "s", [8, 9]],
                        ["C3p", "c", [0, 1, 2]],
                    ],
                    f: [10, 11],
                },
            ],
        };
        // The symmetric of a circle's center in a point, by the other macro.
        const CENTER = {
            n: "Centre",
            f: ["D"],
            m: [
                {
                    i: [["circle"], ["point"]],
                    b: [
                        ["Mid", "m", [0, 2]],
                        ["Sym", "D", [3, 0]],
                    ],
                    f: [4],
                },
            ],
        };
        const TWICE = {
            n: "Deux",
            f: ["E"],
            m: [
                {
                    i: [["circle"], ["point"]],
                    b: [
                        ["Mac", "m", [2, 0, [1, 2]]],
                        ["Out", "D", [3, 1]],
                        ["Mid", "E", [4, 0]],
                    ],
                    f: [5],
                },
            ],
        };
        const c = createConstruction([800, 600]);
        readDgo(c, {
            dgo: 1,
            v: { o: [400, 300], u: 40, w: 800, h: 600 },
            o: [
                ["Pt", "A", [-0.49, 2.51]],
                ["Pt", "B", [-2.43, -2.55]],
                ["Pt", "C", [4.06, -2.79]],
                ["Mac", "m1", [0, 0, [0, 1, 2]]],
                ["Out", "c", [3, 1]],
                ["Out", "P", [3, 2, 2]],
                ["Out", "s", [3, 3]],
                ["C3p", "a", [0, 1, 2]],
                ["On", "M", [7, 0.7]],
                ["Mac", "m2", [1, 0, [0, 1, 2, 8]]],
                ["Out", "t", [9, 1]],
                ["Line", "l", [0, 2]],
                ["Line", "k", [2, 1]],
                ["Perp", "f", [11, 8]],
                ["Perp", "g", [12, 8]],
                ["Int", "U", [11, 13, 0]],
                ["Int", "V", [12, 14, 0]],
                ["Line", "w", [15, 16]],
                ["LocE", "h", [6, 5]],
                ["LocE", "i", [10, 8]],
                ["LocE", "j", [17, 8]],
                // M's midpoint with O, all through the macros.
                ["Mac", "m3", [3, 0, [7, 8]]],
                ["Out", "E", [21, 1]],
                ["LocE", "q", [22, 8]],
            ],
            mac: [SIMSON, OF, CENTER, TWICE],
        });
        const requests = ["h", "i", "j", "q"].map((name) =>
            locusRequest(c.getObj(name) as algebraic_object),
        );
        expect(requests).not.toContain(null);
        // Each of the figure's points once.
        requests.forEach((request) =>
            expect(request!.split("251/100").length).toBeGreaterThan(1),
        );
        const { CENTER: O, R } = c.getObj("a") as unknown as {
            CENTER: Vec3;
            R: number;
        };
        await vi.waitFor(
            async () => {
                c.flush();
                const { cas = {} } = (await describeDgo(c)) as {
                    cas?: Record<string, string>;
                };
                const answers = requests.map((request) => cas[request!]);
                expect(answers).not.toContain(undefined);
                // The same deltoid.
                expect(answers[0]).toBe(answers[2]);
                expect(answers[1]).toBe(answers[2]);
                const found = points(c, "q");
                expect(found.length).toBeGreaterThan(50);
                expect(
                    Math.max(
                        ...found.map(([x, y]) =>
                            Math.abs(Math.hypot(x - O[0], y - O[1]) - R / 2),
                        ),
                    ),
                ).toBeLessThan(1e-2);
            },
            { timeout: 20000, interval: 50 },
        );
    });

    it("sweep the objects embedded in others", () => {
        const c = figure();
        [
            "O = (0, 0)",
            "A = (4, 0)",
            "c = Circle(O, 2)",
            "M = Point(c, 1)",
            "N = Midpoint(Midpoint(A, M), A)",
            "j = Locus(N, M)",
            // Also what is traced.
            "k = LocusEquation(Midpoint(A, M), M)",
        ].forEach((line) => type(c, line));
        expect(() => type(c, "l = LocusEquation(Midpoint(A, O), M)")).toThrow(
            expect.objectContaining({ key: "locus_still" }),
        );
        c.flush();
        const found = points(c, "j");
        expect(found.length).toBeGreaterThan(100);
        expect(
            Math.max(
                ...found.map(([x, y]) => Math.abs(Math.hypot(x - 3, y) - 0.5)),
            ),
        ).toBeLessThan(1e-9);
        // All around it.
        const xs = found.map(([x]) => x);
        expect(Math.min(...xs)).toBeCloseTo(2.5, 3);
        expect(Math.max(...xs)).toBeCloseTo(3.5, 3);
    });

    it("sums without a closed form, by the value of their bounds", async () => {
        const c = figure();
        const text = ["n = Slider(1, 10, 3)", "s = Sum(1 / k, k, 1, n)"];
        text.forEach((line) => type(c, line));
        await vi.waitFor(
            () => {
                c.flush();
                expect(c.getObj("s")!.scriptValue(false)).toBeCloseTo(
                    11 / 6,
                    12,
                );
            },
            { timeout: 20000, interval: 50 },
        );
        const n = c.getObj("n") as expression_object;
        n.value = 4;
        c.invalidateGeometry(n);
        await vi.waitFor(
            () => {
                c.flush();
                expect(c.getObj("s")!.scriptValue(false)).toBeCloseTo(
                    25 / 12,
                    12,
                );
            },
            { timeout: 20000, interval: 50 },
        );
    });
});
