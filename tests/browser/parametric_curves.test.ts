import { describe, expect, it } from "vitest";
import "../../src/construction";
import type { construction } from "../../src/construction";
import { describeDgo, importDgoFromUrl, readDgo } from "../../src/dgo";
import type { curve_object } from "../../src/objects/curve_object";
import type { intersection_object } from "../../src/objects/intersection_object";
import type { locus_object } from "../../src/objects/locus_object";
import type { parametric_curve_object } from "../../src/objects/parametric_curve_object";
import type { expression_object } from "../../src/objects/expression_object";
import type { point_on_object } from "../../src/objects/point_on_object";
import type { point_object } from "../../src/objects/point_object";
import type { tangent_object } from "../../src/objects/tangent_object";
import { vNorm, vSub, type Vec2, type Vec3 } from "../../src/vec";
import { createConstruction, disposeFigures, expectClose } from "./figures";

disposeFigures();

const CIRCLE = ["PCur", "c", ["[cos(t),sin(t)]", 0, "2*π"]];
const ASTROID = ["PCur", "c", ["[2*cos(t)^3,2*sin(t)^3]", 0, "2*π"]];

function scene(o: unknown[], settings: object = {}): construction {
    const c = createConstruction([800, 600]);
    readDgo(c, {
        dgo: 1,
        v: { o: [400, 300], u: 100, w: 800, h: 600, ...settings },
        deg: 0,
        o,
    } as never);
    c.flush();
    return c;
}

const curve = (c: construction, name = "c") =>
    c.getObj(name) as parametric_curve_object;
const coords = (c: construction, name: string) =>
    (c.getObj(name) as point_object).coords;
const path = (c: construction, name = "c") =>
    c.getObj(name)!.dom.dom().lastElementChild!.getAttribute("d")!;
const pieces = (c: construction, name = "c") =>
    path(c, name).match(/M/g)?.length ?? 0;
const solutions = (c: construction) =>
    c.OBJS.V.filter(
        (object) => object.name.startsWith("I") && object.defined,
    ).map((object) => (object as intersection_object).coords);
const meeting = (first: number, second: number, count: number) =>
    Array.from({ length: count }, (_, k) => [
        "Int",
        `I${k}`,
        [first, second, k],
    ]);

describe("Parametric curves", () => {
    it("draw a closed circle, smooth at any zoom", () => {
        const c = scene([CIRCLE]);
        const { screenPoints } = curve(c);
        expect(pieces(c)).toBe(1);
        expectClose([...screenPoints[0]!], [500, 300]);
        expect(
            vNorm(
                vSub(screenPoints[0]!, screenPoints[screenPoints.length - 1]!),
            ),
        ).toBeLessThan(1e-9);

        const zoomed = scene([CIRCLE], { o: [-1e6, 300], u: 1e6 + 400 });
        const visible = curve(zoomed).screenPoints.filter(
            (point): point is Vec2 =>
                !!point && point[1] > -50 && point[1] < 650,
        );
        expect(pieces(zoomed)).toBe(1);
        visible.slice(1).forEach((end, i) => {
            const start = visible[i];
            const middle = [(start[0] + end[0]) / 2, (start[1] + end[1]) / 2];
            const radius = Math.hypot(middle[0] + 1e6, middle[1] - 300);
            expect(Math.abs(radius - 1e6 - 400)).toBeLessThan(0.51);
        });
    });

    it("draw cusps without a gap nor a stray line", () => {
        const c = scene([ASTROID]);
        expect(pieces(c)).toBe(1);
        curve(c).screenPoints.forEach((point) => {
            const [x, y] = [(point![0] - 400) / 200, (300 - point![1]) / 200];
            expect(Math.cbrt(x * x) + Math.cbrt(y * y)).toBeCloseTo(1, 6);
        });
    });

    it("break at jumps and reach the ends of what is defined", () => {
        const c = scene([
            ["PCur", "c", ["[t,floor(t)]", -2.5, 2.5]],
            ["PCur", "d", ["[t,sqrt(1-t^2)]", -2, 2]],
            ["PCur", "e", ["[t,1/(t-0.3)]", -2, 2]],
            ["PCur", "f", ["[t,t]", 2, 1]],
        ]);
        expect(pieces(c)).toBe(6);
        expect(pieces(c, "d")).toBe(1);
        const drawn = curve(c, "d").screenPoints.filter((point) => point);
        expect(drawn[0]![1]).toBeGreaterThan(299);
        expect(pieces(c, "e")).toBe(2);
        expect(c.getObj("f")!.defined).toBe(false);
    });

    it("are read and written back, in the plane and in space", async () => {
        const o = [
            ["Ex", "a", { t: "", v: 2, mn: 0, mx: 5, xy: [20, 40] }],
            [
                "PCur",
                "c",
                [["[a*cos(t),sin(t)]", { a: 0 }], 0, ["a+1", { a: 0 }]],
            ],
            ["On", "M", [1, 0.5]],
            ["Tan", "d", [2, 1]],
        ];
        const c = scene(o);
        expect((await describeDgo(c)).o).toEqual(o);
        expect(curve(c).max).toBe(3);
        const a = c.getObj("a") as expression_object;
        a.value = 4;
        c.invalidateGeometry(a);
        c.flush();
        expect(curve(c).max).toBe(5);
        expectClose(coords(c, "M"), [4 * Math.cos(0.5), Math.sin(0.5), 0]);

        expect(() => scene([["PCur", "c", ["[t,t]", null, 1]]])).toThrow();
        expect(() => scene([["PCur", "c", ["[x,t]", 0, 1]]])).toThrow();
    });

    it("carry a point, dragged along them", () => {
        const c = scene([CIRCLE, ["On", "M", [0, 1]]]);
        const m = c.getObj("M") as point_on_object;
        expectClose(m.coords, [Math.cos(1), Math.sin(1), 0]);
        const [clientX, clientY] = c.pt3D([0, -3, 0]);
        m.mousedrag(new PointerEvent("pointermove", { clientX, clientY }));
        c.flush();
        expect(m.alpha as number).toBeCloseTo((3 * Math.PI) / 2, 2);
        expect(m.alphaFor([-2, 0, 0]) as number).toBeCloseTo(Math.PI, 7);
    });

    it("carry a point in space, with its tangent", () => {
        const c = scene(
            [
                ["PCur", "c", ["[cos(t),sin(t),t/5]", 0, "4*π"]],
                ["On", "M", [0, 2]],
                ["Tan", "d", [1, 0]],
            ],
            { "3d": 1, th: 0.5, ph: 0.6 },
        );
        expect(pieces(c)).toBe(1);
        expectClose(coords(c, "M"), [Math.cos(2), Math.sin(2), 0.4]);
        const d = c.getObj("d") as tangent_object;
        const norm = Math.hypot(1, 0.2);
        expectClose(d.VEC, [
            -Math.sin(2) / norm,
            Math.cos(2) / norm,
            0.2 / norm,
        ]);
        const m = c.getObj("M") as point_on_object;
        const [clientX, clientY] = c.pt3D([Math.cos(8), Math.sin(8), 1.6]);
        m.mousedrag(new PointerEvent("pointermove", { clientX, clientY }));
        c.flush();
        expect(m.alpha as number).toBeCloseTo(8, 2);
    });

    it("have a tangent at their point nearest to one, in degrees too", () => {
        const c = scene([CIRCLE, ["Pt", "A", [3, 3]], ["Tan", "d", [1, 0]]]);
        const d = c.getObj("d") as tangent_object;
        expect(
            vNorm(vSub(d.P1.coords, [Math.SQRT1_2, Math.SQRT1_2, 0])),
        ).toBeLessThan(1e-7);
        const degrees = createConstruction([800, 600]);
        readDgo(degrees, {
            dgo: 1,
            v: { o: [400, 300], u: 100, w: 800, h: 600 },
            o: [
                ["PCur", "c", ["[cos(t),sin(t)]", 0, 360]],
                ["On", "M", [0, 90]],
                ["Tan", "d", [1, 0]],
            ],
        } as never);
        degrees.flush();
        expectClose((degrees.getObj("d") as tangent_object).VEC, [-1, 0, 0]);
    });

    it("meet lines, circles, conics and curves", () => {
        const line = scene([
            CIRCLE,
            ["Pt", "A", [-2, 0.6]],
            ["Pt", "B", [2, 0.6]],
            ["Line", "d", [1, 2]],
            ...meeting(3, 0, 3),
        ]);
        expect(solutions(line)).toHaveLength(2);
        solutions(line).forEach(([x, y]) =>
            expectClose([Math.abs(x), y], [0.8, 0.6]),
        );
        // Through its closing point, once.
        const closing = scene([
            CIRCLE,
            ["Pt", "A", [0, 0]],
            ["Pt", "B", [2, 0]],
            ["Seg", "s", [1, 2]],
            ...meeting(0, 3, 3),
        ]);
        expect(solutions(closing)).toHaveLength(1);
        expectClose(solutions(closing)[0], [1, 0, 0]);
        const circle = scene([
            CIRCLE,
            ["Pt", "A", [1, 0]],
            ["Pt", "B", [2, 0]],
            ["Cir", "C", [1, 2]],
            ...meeting(3, 0, 3),
        ]);
        expect(solutions(circle)).toHaveLength(2);
        solutions(circle).forEach(([x, y]) =>
            expectClose([x, Math.abs(y)], [0.5, Math.sqrt(0.75)]),
        );
        const conic = scene([
            ["PCur", "c", ["[2*cos(t)+1,sin(t)]", 0, "2*π"]],
            ["EqQ", "q", ["x^2/4+y^2", "1"]],
            ...meeting(0, 1, 4),
        ]);
        expect(solutions(conic)).toHaveLength(2);
        solutions(conic).forEach(([x]) => expect(x).toBeCloseTo(0.5, 9));
        const graph = scene([
            CIRCLE,
            ["Cur", "f", ["x^2", null, null]],
            ...meeting(0, 1, 3),
        ]);
        expect(solutions(graph)).toHaveLength(2);
        solutions(graph).forEach(([x, y]) => expectClose([y], [x * x]));
    });

    it("meet one another, exactly, and loci", () => {
        const c = scene([
            CIRCLE,
            ["PCur", "d", ["[1+cos(t),sin(t)]", 0, "2*π"]],
            ...meeting(0, 1, 3),
        ]);
        expect(solutions(c)).toHaveLength(2);
        solutions(c).forEach(([x, y]) =>
            expectClose([x, Math.abs(y)], [0.5, Math.sqrt(0.75)]),
        );
        const locus = scene([
            CIRCLE,
            ["Pt", "A", [1, 0]],
            ["Pt", "B", [2, 0]],
            ["Cir", "C", [1, 2]],
            ["On", "M", [3, 0.5]],
            ["Loc", "L", [4, 4]],
            ...meeting(0, 5, 3),
        ]);
        expect(solutions(locus)).toHaveLength(2);
        solutions(locus).forEach(([x, y]) => {
            expect(x).toBeCloseTo(0.5, 4);
            expect(Math.abs(y)).toBeCloseTo(Math.sqrt(0.75), 4);
        });
    });

    it("meet a curve they lie on where its branches cross, at once", () => {
        const folium = ["[3*cos(3t)*cos(t), 3*cos(3t)*sin(t)]", 0, "π"];
        const start = performance.now();
        const c = scene([
            ["PCur", "a", folium],
            ["PCur", "g", folium],
            ...meeting(0, 1, 2),
        ]);
        expect(performance.now() - start).toBeLessThan(2000);
        // Its triple point, where different branches cross.
        expect(solutions(c)).toHaveLength(1);
        expectClose(solutions(c)[0], [0, 0, 0]);
    });

    it("in space, meet only what they touch", () => {
        const helix = ["PCur", "c", ["[cos(t),sin(t),t]", 0, 10]];
        const space = { "3d": 1, th: 0.5, ph: 0.6 };
        const through = (a: Vec3, b: Vec3) =>
            solutions(
                scene(
                    [
                        helix,
                        ["Pt", "A", a],
                        ["Pt", "B", b],
                        ["Line", "d", [1, 2]],
                        ...meeting(0, 3, 4),
                    ],
                    space,
                ),
            );
        const on = (t: number): Vec3 => [Math.cos(t), Math.sin(t), t];
        expect(through(on(1), on(5))).toHaveLength(2);
        expect(through(on(1), [0, 0, 1])).toHaveLength(1);
        expect(through([-2, 0, 0.5], [2, 0, 0.5])).toHaveLength(0);
        // A generatrix of its cylinder.
        expect(through([1, 0, 0], [1, 0, 1])).toHaveLength(2);
        const other = (shift: string) =>
            solutions(
                scene(
                    [
                        helix,
                        ["PCur", "e", [`[t,0,${shift}]`, -2, 2]],
                        ...meeting(0, 1, 3),
                    ],
                    space,
                ),
            );
        expect(other("π")).toHaveLength(1);
        expect(other("1")).toHaveLength(0);
    });

    it("drive a locus and are called by their name", () => {
        const c = scene([
            CIRCLE,
            ["On", "M", [0, 1]],
            ["Pt", "A", [3, 0]],
            ["Mid", "P", [1, 2]],
            ["Loc", "L", [3, 1]],
            ["Tan", "d", [1, 0]],
            ["Loc", "E", [5, 1]],
            ["Fp", "B", [["c(2)", { c: 0 }]]],
        ]);
        const { points } = c.getObj("L") as locus_object;
        expect(points).toHaveLength(1000);
        points.forEach((point) =>
            expect(Math.hypot(point![0] - 1.5, point![1])).toBeCloseTo(0.5, 9),
        );
        // Its tangents' envelope is itself.
        (c.getObj("E") as locus_object).points.forEach((point) =>
            expect(vNorm(point!)).toBeCloseTo(1, 4),
        );
        expect((c.getObj("M") as point_on_object).alpha).toBe(1);
        expectClose(coords(c, "B"), [Math.cos(2), Math.sin(2), 0]);
    });

    it("attract a point", () => {
        const c = scene([CIRCLE, ["Pt", "A", [3, 0]]]);
        const a = c.getObj("A") as point_object;
        a.magnets = [{ target: curve(c), radius: 30 }];
        const [clientX, clientY] = c.pt3D([1.1, 0.1, 0]);
        a.mousedrag(new PointerEvent("pointermove", { clientX, clientY }));
        c.flush();
        expect(vNorm(a.coords)).toBeCloseTo(1, 6);
    });

    it("open from the test figures", async () => {
        const c = createConstruction([800, 600]);
        await importDgoFromUrl(c, "/tests/dgo/courbes_parametriques.dgo");
        c.flush();
        ["cercle", "astroïde", "lissajous"].forEach((name) =>
            expect(pieces(c, name)).toBe(1),
        );
        const space = createConstruction([800, 600]);
        await importDgoFromUrl(space, "/tests/dgo/helice.dgo");
        space.flush();
        expect(pieces(space, "hélice")).toBe(1);
        const started = performance.now();
        for (let k = 0; k < 10; k++) curve(space, "hélice").project();
        expect((performance.now() - started) / 10).toBeLessThan(30);
    });

    it("leave curves of functions as they were", () => {
        const c = scene([
            ["Cur", "f", ["x^2", null, null]],
            ["On", "M", [0, 1.5]],
            ["Tan", "d", [1, 0]],
            ["TanX", "e", [2, 0]],
        ]);
        expect((c.getObj("f") as curve_object).pointAt(3)).toEqual([3, 9, 0]);
        expectClose((c.getObj("d") as tangent_object).VEC, [
            1 / Math.hypot(1, 3),
            3 / Math.hypot(1, 3),
            0,
        ]);
        expectClose((c.getObj("e") as tangent_object).P1.coords, [2, 4, 0]);
    });
});
