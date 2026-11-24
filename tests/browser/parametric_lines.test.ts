import { describe, expect, it } from "vitest";
import "../../src/construction";
import type { construction } from "../../src/construction";
import {
    describeDgo,
    figureObjects,
    importDgoFromUrl,
    readDgo,
} from "../../src/dgo";
import { importDgp, importDgpFromUrl } from "../../src/dgp_importer";
import { isCommand } from "../../src/editor/catalog";
import {
    add,
    entryOf,
    figureIndex,
    lineOf,
    resolve,
    resolveWithSliders,
} from "../../src/editor/figure";
import { parseLine } from "../../src/editor/text";
import { parametric_curve_object } from "../../src/objects/parametric_curve_object";
import type { point_object } from "../../src/objects/point_object";
import type { primitive_line_object } from "../../src/objects/primitive_line_object";
import { vCross, vNorm, vScale, vSub } from "../../src/vec";
import { createConstruction, disposeFigures, expectClose } from "./figures";

disposeFigures();

const write = (c: construction, text: string) => {
    const object = add(c, resolve(c, parseLine(text, isCommand)));
    c.flush();
    return object;
};
const lines = (c: construction) => {
    const objects = figureObjects(c);
    const index = figureIndex(c);
    return objects.map((object) => lineOf(object, index, objects));
};
// Each line, read as the redefinition of its object, gives its entry.
function expectRoundTrip(c: construction) {
    const objects = figureObjects(c);
    const index = figureIndex(c);
    objects.forEach((object) => {
        const line = lineOf(object, index, objects);
        expect(line, object.name).not.toBeNull();
        const { overload, args } = resolve(
            c,
            parseLine(line!, isCommand),
            object,
        );
        const [tag, parameters] = entryOf(object, index);
        expect(overload.tag, line!).toBe(tag);
        if (tag === "PCur")
            expect(
                overload.encode(args, (other) => index.get(other)!),
                line!,
            ).toEqual(parameters);
    });
}

function scene(settings: object = {}, o: unknown[] = []): construction {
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

describe("DGPad's parametric curves", () => {
    it("are imported, and y = f(x) of another variable", async () => {
        const c = createConstruction([1092, 650]);
        expect(
            await importDgpFromUrl(c, "/tests/dgp/parametrique.dgp"),
        ).toEqual([]);
        c.flush();
        const written = lines(c);
        expect(written).not.toContain(null);
        expect(written.slice(4)).toEqual([
            "p1 = Curve((a*cos(t),2*sin(t)), t, 0, 360)",
            "p2 = Curve((6+2*cos(x)^3,-3+2*sin(x)^3), x, 0, 90*a)",
            "p3 = Curve(A+t*(B-A), t, 0, 1)",
            "p4 = Curve(E1(t), t, 0, 720)",
            "f1(x) = 0.2*x^2-9, (-9 ≤ x ≤ -5)",
            "M = Point(p1, 45)",
        ]);
        expect(figureObjects(c).every(({ defined }) => defined)).toBe(true);
        expectRoundTrip(c);
        const t = createConstruction([800, 600]);
        importDgp(t, 'f=Curvus("f","","","2*t^2");');
        expect(lines(t)).toEqual(["f(x) = 2*x^2"]);
    });
});

describe("Lines of parametric curves", () => {
    it("are written back as typed, in one form", () => {
        const c = scene();
        write(c, "a = 2");
        write(c, "A = (1, 2)");
        [
            [
                "c = Curve((a cos(t), sin(t)), t, 0, 2π)",
                "c = Curve((a cos(t), sin(t)), t, 0, 2π)",
            ],
            [
                "d = Curve(cos(u), sin(u), u, 0, a)",
                "d = Curve((cos(u), sin(u)), u, 0, a)",
            ],
            [
                "f = Curve((1 + cos(t); t), t, 0, 2π)",
                "f = Curve((1 + cos(t); t), t, 0, 2π)",
            ],
            [
                "g = Curve(A + t*[1, 1], t, -1.23456, 1)",
                "g = Curve(A + t*[1, 1], t, -1.23456, 1)",
            ],
            ["h = Curve((t, t^2), t, 0, 1)", "h = Curve((t, t^2), t, 0, 1)"],
        ].forEach(([typed, written]) => {
            write(c, typed);
            expect(lines(c).at(-1)).toBe(written);
            expect(figureObjects(c).at(-1)!.defined, typed).toBe(true);
        });
        expectRoundTrip(c);
        expect(entryOf(c.getObj("d")!, figureIndex(c))[1]).toEqual([
            "[cos(u), sin(u)]",
            0,
            ["a", { a: 0 }],
            "u",
        ]);
    });

    it("keep their variable apart from an object of its name", () => {
        const c = scene();
        const a = write(c, "a = 2");
        write(c, "c = Curve((a cos(t), sin(t)), t, 0, a)");
        a.name = "t";
        expect(lines(c)[1]).toBe("c = Curve((t cos(t1), sin(t1)), t1, 0, t)");
    });

    it("are drawn in space, and embedded in other objects", () => {
        const c = scene({ "3d": 1 });
        write(c, "c = Curve((cos(t), sin(t), t/5), t, 0, 4π)");
        expect(lines(c)[0]).toBe("c = Curve((cos(t), sin(t), t/5), t, 0, 4π)");
        write(c, "M = Point(Curve((t, t), t, 0, 1), 0.5)");
        expect(lines(c)[1]).toBe("M = Point(Curve((t, t), t, 0, 1), 0.5)");
    });

    it("read sliders and refuse what is not a curve", () => {
        const c = scene();
        const added: never[] = [];
        resolveWithSliders(
            c,
            parseLine("c = Curve((r cos(t), sin(kt)), t, 0, m)", isCommand),
            undefined,
            added,
        );
        expect(added.map(({ name }: { name: string }) => name).sort()).toEqual([
            "k",
            "m",
            "r",
        ]);
        [
            "Curve((t, t), 2, 0, 1)",
            "Curve((t, t), t, 0)",
            "Curve(t, t, t, t, t, 0, 1)",
        ].forEach((text) =>
            expect(() => resolve(c, parseLine(text, isCommand)), text).toThrow(
                "arguments",
            ),
        );
    });

    it("write every object of the figures with curves", async () => {
        for (const figure of ["courbes_parametriques", "helice"]) {
            const c = createConstruction([800, 600]);
            await importDgoFromUrl(c, `/tests/dgo/${figure}.dgo`);
            c.flush();
            expect(lines(c)).not.toContain(null);
            expectRoundTrip(c);
        }
    });
});

describe("Images of parametric curves", () => {
    const point = (c: construction, name: string) =>
        (c.getObj(name) as point_object).coords;

    it("are exact curves, by the transformations of the plane", async () => {
        const c = scene();
        [
            "O = (1, 0)",
            "A = (0, 1)",
            "B = (2, 2)",
            "a = Line(A, B)",
            "u = Vector(A, B)",
            "i = Circle(A, 2)",
            "c = Curve((2cos(t)^3, sin(t)), t, 0, 2π)",
            "P = Point(c, 1)",
            "c1 = Reflect(O, c)",
            "c2 = Reflect(a, c)",
            "c3 = Rotation(O, c, 0.7)",
            "c4 = Dilation(O, c, 1.5)",
            "c5 = Translation(u, c)",
            "c6 = Inversion(i, c)",
            "c7 = Reflect(a, c6)",
            "Q1 = Reflect(O, P)",
            "Q2 = Reflect(a, P)",
            "Q3 = Rotation(O, P, 0.7)",
            "Q4 = Dilation(O, P, 1.5)",
            "Q5 = Translation(u, P)",
            "Q6 = Inversion(i, P)",
            "Q7 = Reflect(a, Q6)",
        ].forEach((text) => write(c, text));
        for (let k = 1; k <= 7; k++) {
            const image = write(c, `P${k} = Point(c${k}, 1)`);
            const curve = c.getObj(`c${k}`)!;
            expect(curve, `c${k}`).toBeInstanceOf(parametric_curve_object);
            expectClose([...point(c, image.name)], [...point(c, `Q${k}`)]);
            expectClose(
                [...point(c, write(c, `R${k} = Point(c${k}(1))`).name)],
                [...point(c, `Q${k}`)],
            );
            // The tangent there, against the images of two near points.
            write(c, `t${k} = Tangent(P${k}, c${k})`);
            const tangent = c.getObj(`t${k}`) as primitive_line_object;
            const curveAt = (t: number) =>
                (curve as parametric_curve_object).pointAt(t)!;
            const chord = vSub(curveAt(1 + 1e-5), curveAt(1 - 1e-5));
            expect(
                vNorm(vCross(tangent.VEC, vScale(chord, 1 / vNorm(chord)))),
            ).toBeLessThan(1e-6);
            expect(
                (curve as parametric_curve_object).screenPoints.length,
            ).toBeGreaterThan(900);
        }
        expect(lines(c)).not.toContain(null);
        expect(lines(c)[8]).toBe("c1 = Reflect(O, c)");
        expectRoundTrip(c);
        // Where a line meets the image is where its own image meets it.
        write(c, "d = Line(O, (0, 0.5))");
        write(c, "D1 = Reflect(O, d)");
        write(c, "I = Intersection(c, d, 1)");
        write(c, "J = Intersection(c1, D1, 1)");
        const [i, j] = [point(c, "I"), point(c, "J")];
        const met = [1, 2].map((n) => {
            const name = `K${n}`;
            write(c, `${name} = Intersection(c1, D1, ${n})`);
            return point(c, name);
        });
        expect(
            met.some(([x, y]) => Math.hypot(x - 2 + i[0], y + i[1]) < 1e-7),
        ).toBe(true);
        expect(j).toBeDefined();
        // Read back, it follows what it is the image of.
        const saved = await describeDgo(c);
        const read = createConstruction([800, 600]);
        readDgo(read, saved as never);
        read.flush();
        expect((await describeDgo(read)).o).toEqual(saved.o);
        const o = read.getObj("O") as point_object;
        o.coords = [3, 1, 0];
        read.invalidateGeometry(o);
        read.flush();
        expectClose([...point(read, "P1")], [...point(read, "Q1")]);
    });

    it("are exact curves in space", () => {
        const c = scene({ "3d": 1 });
        [
            "A = (0, 1, 1)",
            "B = (2, 2, 0)",
            "a = Line(A, B)",
            "c = Curve((cos(t), sin(t), t/5), t, 0, 4π)",
            "P = Point(c, 2)",
            "c1 = Reflect(a, c)",
            "Q1 = Reflect(a, P)",
            "P1 = Point(c1, 2)",
        ].forEach((text) => write(c, text));
        expectClose([...point(c, "P1")], [...point(c, "Q1")]);
        expect(lines(c)).not.toContain(null);
    });
});
