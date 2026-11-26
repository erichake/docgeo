import { describe, expect, it, vi } from "vitest";
// First, as in main.ts: the object classes import each other.
import "../../src/construction";
import type { construction } from "../../src/construction";
import { createConstruction, disposeFigures } from "./figures";
import { cas } from "../../src/cas";
import { describeDgo, figureObjects, readDgo } from "../../src/dgo";
import {
    figureIndex,
    lineOf,
    resolveWithSliders,
    valueText,
} from "../../src/editor/figure";
import { isCommand } from "../../src/editor/catalog";
import { parseLine } from "../../src/editor/text";
import { add } from "../../src/editor/figure";
import type { curve_object } from "../../src/objects/curve_object";
import type { point_object } from "../../src/objects/point_object";
import type { expression_object } from "../../src/objects/expression_object";
import { evaluateFunction } from "../../src/objects/expression_object";
import { importGgb } from "../../src/ggb_importer";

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

const at = (c: construction, name: string, x: number) =>
    evaluateFunction((c.getObj(name) as curve_object).formula, [x], () =>
        c.formulaView(),
    );

// The text the figure shows.
const drawn = (c: construction, name: string) =>
    (
        c.getObj(name) as unknown as { valueText: { text(): string } }
    ).valueText.text();

describe("Computer algebra commands", () => {
    it("are computed by Giac, its answers read with the objects' values, kept in the file", async () => {
        const c = figure();
        const text = [
            "a = Slider(-5, 5, 2)",
            "f(x) = a x^3",
            "g(x) = Derivative(f)",
            "h = Factor(x^2 - a^2)",
            "s = Solve(x^2 = 2)",
            "F(x) = Integral(x^2, x)",
            "k = Expand((x + 1)^2)",
            "I = Integral(f, 0, 1)",
        ];
        text.forEach((line) => type(c, line));
        c.flush();
        expect(lines(c)).toEqual(text);
        await vi.waitFor(
            () => {
                c.flush();
                expect(at(c, "g", 2)).toBe(24);
            },
            { timeout: 20000, interval: 50 },
        );
        await vi.waitFor(
            () => {
                c.flush();
                expect(c.getObj("s")!.scriptValue(false)).toEqual([
                    -Math.SQRT2,
                    Math.SQRT2,
                ]);
                expect(at(c, "F", 3)).toBeCloseTo(9, 12);
            },
            { timeout: 20000, interval: 50 },
        );
        const index = figureIndex(c);
        const objects = figureObjects(c);
        const shown = (name: string) => {
            const object = c.getObj(name)!;
            return valueText(object, lineOf(object, index, objects), false);
        };
        await vi.waitFor(
            () => {
                c.flush();
                expect(shown("h")).toBe("= (x-a)*(x+a)");
                expect(shown("k")).toBe("= x^2+2*x+1");
                expect(shown("g")).toBe("= 3*a*x^2");
                expect(drawn(c, "h")).toBe("h = (x-a)*(x+a)");
            },
            { timeout: 20000, interval: 50 },
        );
        expect(c.getObj("I")!.scriptValue(false)).toBeCloseTo(0.5, 9);
        // A slider dragged: computed at once, with no new request.
        const a = c.getObj("a") as expression_object;
        a.value = 1;
        c.invalidateGeometry(a);
        c.flush();
        expect(at(c, "g", 2)).toBe(12);
        const saved = await describeDgo(c);
        expect(Object.values(saved.cas!).sort()).toEqual(
            [
                "3*dg0*x^2",
                "(x-dg0)*(x+dg0)",
                "list[-√2,√2]",
                "1/3*x^3",
                "x^2+2*x+1",
            ].sort(),
        );
        const other = figure();
        readDgo(other, saved);
        other.flush();
        expect(lines(other)).toEqual(lines(c));
        expect(at(other, "g", 2)).toBe(12);
    });

    it("sum, take a limit, a definite integral and a Taylor polynomial", async () => {
        const c = figure();
        const text = [
            "n = Slider(1, 10, 3)",
            "a = Slider(0, 5, 2)",
            "s = Sum(k^2, k, 1, n)",
            "l = Limit((1 + 1/m)^m, m, ∞)",
            "q = Limit((x^2 - 1) / (x - 1), 1)",
            "J = Integral(x^2, 0, a)",
            "G(x) = Integral(x z, z, 0, 1)",
            "T(x) = TaylorPolynomial(exp(x), 0, n)",
            "I = Integral(G, 0, 1)",
        ];
        text.forEach((line) => type(c, line));
        c.flush();
        expect(lines(c)).toEqual(text);
        await vi.waitFor(
            () => {
                c.flush();
                expect(c.getObj("s")!.scriptValue(false)).toBe(14);
                expect(c.getObj("l")!.scriptValue(false)).toBeCloseTo(
                    Math.E,
                    12,
                );
                expect(c.getObj("q")!.scriptValue(false)).toBe(2);
                expect(c.getObj("J")!.scriptValue(false)).toBeCloseTo(8 / 3);
                expect(at(c, "G", 4)).toBe(2);
                expect(at(c, "T", 1)).toBeCloseTo(8 / 3, 12);
            },
            { timeout: 20000, interval: 50 },
        );
        const index = figureIndex(c);
        const objects = figureObjects(c);
        const shown = (name: string) => {
            const object = c.getObj(name)!;
            return valueText(object, lineOf(object, index, objects), false);
        };
        expect(shown("s")).toBe("= 1/3*n^3+1/2*n^2+1/6*n");
        expect(shown("T")).toBe("= 1+x+1/2*x^2+1/6*x^3");
        // The sum by its closed form, the Taylor polynomial asked again.
        const n = c.getObj("n") as expression_object;
        n.value = 4;
        c.invalidateGeometry(n);
        c.flush();
        expect(c.getObj("s")!.scriptValue(false)).toBe(30);
        await vi.waitFor(
            () => {
                c.flush();
                expect(at(c, "T", 1)).toBeCloseTo(65 / 24, 12);
            },
            { timeout: 20000, interval: 50 },
        );
    });

    it("give the antiderivatives that Si, Ci, Ei and erf write", async () => {
        const c = figure();
        c.degrees = false;
        const text = [
            "f(x) = 5*sin(x)/x",
            "h(x) = Integral(f)",
            "g(x) = Integral(cos(x)/x)",
            "p(x) = Integral(exp(x)/x)",
            "q(x) = Integral(exp(-x^2))",
            "k(x) = Derivative(h)",
            "m(x) = Si(x) + erf(x)",
        ];
        text.forEach((line) => type(c, line));
        c.flush();
        expect(lines(c)).toEqual(text);
        await vi.waitFor(
            () => {
                c.flush();
                expect(at(c, "h", 2)).toBeCloseTo(8.02706488, 8);
                expect(at(c, "h", -2)).toBeCloseTo(-8.02706488, 8);
                expect(at(c, "g", 3)).toBeCloseTo(0.119629786, 9);
                expect(at(c, "p", -2)).toBeCloseTo(-0.0489005107, 9);
                expect(at(c, "q", 0.3)).toBeCloseTo(0.291237887, 8);
                expect(at(c, "k", 2)).toBeCloseTo((5 * Math.sin(2)) / 2, 12);
                expect(at(c, "m", 0.3)).toBeCloseTo(
                    0.2985040438 + 0.3286267595,
                    9,
                );
            },
            { timeout: 20000, interval: 50 },
        );
    });

    it("read GeoGebra's special functions", () => {
        const c = figure();
        importGgb(
            c,
            `<geogebra><construction><expression label="f" exp="f(x) = sinIntegral(x) + cosIntegral(x) + expIntegral(x) + erf(x)"/><element type="function" label="f"/></construction></geogebra>`,
        );
        c.flush();
        expect(at(c, "f", 1)).toBeCloseTo(
            0.9460830704 + 0.3374039229 + 1.8951178164 + 0.8427007929,
            9,
        );
    });

    it("leave the names of Si, Ci, Ei and erf to the figure's functions", () => {
        const c = figure();
        type(c, "erf(x) = x + 1");
        type(c, "r = erf(2)");
        c.flush();
        expect(c.getObj("r")!.scriptValue(false)).toBe(3);
    });

    it("are undefined when Giac has no answer the formulas read", async () => {
        const c = figure();
        type(c, "e = Integral(sqrt(1+x^4))");
        type(c, "u = Factor(floor(x))");
        c.flush();
        await vi.waitFor(
            () => {
                c.flush();
                expect(drawn(c, "e")).toBe(
                    "e = integrate(2/3/√(x^4+1),x)+1/3*x*√(x^4+1)",
                );
            },
            { timeout: 20000, interval: 50 },
        );
        for (const name of ["e", "u"])
            expect(
                evaluateFunction(
                    (c.getObj(name) as expression_object).formula!,
                    [1],
                    () => c.formulaView(),
                ),
            ).toBeNull();
    });

    it("compute GeoGebra's commands and symbolic rows, a derivative being DocGeo's until Giac answers", async () => {
        const c = figure();
        const command = (name: string, inputs: string[], output: string) =>
            `<command name="${name}"><input ${inputs.map((input, index) => `a${index}="${input}"`).join(" ")}/><output a0="${output}"/></command><element type="function" label="${output}"/>`;
        const symbolic = (label: string, exp: string) =>
            `<expression label="${label}" exp="${exp}"/><element type="symbolic" label="${label}"/>`;
        expect(
            importGgb(
                c,
                `<geogebra><construction>
<element type="numeric" label="a"><value val="2"/></element>
<expression label="f" exp="f(x) = a * x^(3) + abs(x - 2)"/>
<element type="function" label="f"/>
${command("Derivative", ["f", "2"], "g")}
<expression label="h" exp="h(x) = 3x^(2)"/>
<element type="function" label="h"/>
${command("Integral", ["h"], "H")}
<expression label="p" exp="p(x) = Integral[h(x)] + f(0)"/>
<element type="function" label="p"/>
${symbolic("r", "sqrt(12) - sqrt(3)")}
${symbolic("s", "CSolve(x^(2) + 5)")}
${symbolic("q", "IFactor(x^(2) - 5)")}
${symbolic("k", "Factor(x^(2) - 5)")}
</construction></geogebra>`,
            ),
        ).toEqual([]);
        c.flush();
        expect(lines(c)).toEqual([
            "a = 2",
            "f(x) = a * x^(3) + mod(x - 2)",
            "g(x) = Derivative(f, 2)",
            "h(x) = 3x^(2)",
            "H(x) = Integral(h)",
            "p(x) = Integral(h(x)) + f(0)",
            "r = Simplify(sqrt(12) - sqrt(3))",
            "s = CSolve(x^(2) + 5)",
            "q = IFactor(x^(2) - 5)",
            "k = Factor(x^(2) - 5)",
        ]);
        // Before Giac's answer.
        expect(at(c, "g", 1)).toBe(12);
        await vi.waitFor(
            () => {
                c.flush();
                expect(at(c, "H", 2)).toBe(8);
                expect(at(c, "p", 1)).toBe(3);
                expect(c.getObj("r")!.scriptValue(false)).toBeCloseTo(
                    Math.sqrt(3),
                    12,
                );
                expect(c.getObj("s")!.scriptValue(false)).toEqual([
                    [0, Math.sqrt(5)],
                    [0, -Math.sqrt(5)],
                ]);
            },
            { timeout: 20000, interval: 50 },
        );
        expect(at(c, "g", 1)).toBe(12);
        const index = figureIndex(c);
        const objects = figureObjects(c);
        const shown = (name: string) => {
            const object = c.getObj(name)!;
            return valueText(object, lineOf(object, index, objects), false);
        };
        await vi.waitFor(
            () =>
                expect(
                    ["g", "r", "s", "q", "k"].map((name) => shown(name)),
                ).toEqual([
                    "= 6*a*x",
                    "= √3",
                    "= [i*√5,(-i)*√5]",
                    "= (x-√5)*(x+√5)",
                    "= x^2-5",
                ]),
            { timeout: 20000, interval: 50 },
        );
    });

    it("gives an equation's real solutions, sorted, and a function's zeros as points", async () => {
        const c = figure();
        const text = [
            "a = Slider(-5, 5, 2)",
            "b = Slider(-5, 5, -3)",
            "f(x) = x^3 + b x + a/2",
            "g(x) = Derivative(f)",
            "q = Solutions(f(x) = 0)",
            "r = Solve(a x^2 = 2)",
            "w = Solutions(exp(x) = x + 2)",
            "v = Solutions(exp(x) = x + a)",
            "Z = Root(g)",
            "L = Root(x^2 - a)",
            "d = Line(Element(Z, 1), Element(L, 2))",
        ];
        text.forEach((line) => type(c, line));
        c.flush();
        expect(lines(c)).toEqual(text);
        const value = (name: string) => {
            c.flush();
            return c.getObj(name)!.scriptValue(false) as number[] | null;
        };
        const close = (found: unknown, expected: number[]) => {
            const numbers = [found].flat(2) as number[];
            expect(numbers).toHaveLength(expected.length);
            expected.forEach((x, k) => expect(numbers[k]).toBeCloseTo(x, 6));
        };
        const slide = (name: string, to: number) => {
            (c.getObj(name) as expression_object).value = to;
            c.invalidateGeometry(c.getObj(name)!);
        };
        await vi.waitFor(
            () => {
                // Of a cubic, solved here.
                close(value("q"), [-1.879385, 0.347296, 1.532089]);
                close(value("r"), [-1, 1]);
                // Neither answer of Giac's a formula.
                close(value("w"), [-1.841406, 1.146193]);
                close(value("v"), [-1.841406, 1.146193]);
                close(value("Z"), [-1, 0, 1, 0]);
                close(value("L"), [-Math.SQRT2, 0, Math.SQRT2, 0]);
            },
            { timeout: 20000, interval: 50 },
        );
        // Moved, without Giac but for what it alone solves, asked once the
        // slider no longer moves.
        for (const to of [3, 3.5, 4]) {
            slide("a", to);
            expect(value("v")).toBeNull();
        }
        close(value("q"), [-2, 1]);
        close(value("r"), [-Math.SQRT1_2, Math.SQRT1_2]);
        close(value("L"), [-2, 0, 2, 0]);
        const request = (a: string) =>
            cas.answer(`evalf(ggbsort(solve(exp(x)=x+(${a}),x)))`);
        await vi.waitFor(() => close(value("v"), [-3.981339, 1.749031]), {
            timeout: 20000,
            interval: 50,
        });
        expect([request("3.0"), request("3.5")]).toEqual([
            undefined,
            undefined,
        ]);
        expect(request("4.0")).toContain("list[");
        // Degenerate, or none real.
        slide("b", 1);
        slide("a", 0);
        close(value("q"), [0]);
        expect(value("r")).toEqual([]);
        close(value("L"), [0, 0]);
        expect(value("Z")).toEqual([]);
        slide("a", -2);
        expect(value("r")).toEqual([]);
        expect(value("L")).toEqual([]);
        expect(drawn(c, "r")).toBe("r = []");
        expect(c.getObj("d")!.defined).toBe(false);
        slide("b", -3);
        slide("a", 2);
        close(value("Z"), [-1, 0, 1, 0]);
        // New points as large as a point.
        expect(c.getObj("Z")).toMatchObject({ size: c.prefs.point.size });
        // Read again, its answers kept with it.
        const described = await describeDgo(c);
        c.dispose();
        const again = figure();
        readDgo(again, described);
        again.flush();
        expect(lines(again)).toEqual(text);
        close(again.getObj("Z")!.scriptValue(false), [-1, 0, 1, 0]);
        close(
            again.getObj("q")!.scriptValue(false),
            [-1.879385, 0.347296, 1.532089],
        );
        expect(again.getObj("Z")).toMatchObject({ size: 6 });
    });

    it("gives the zeros of a function between two bounds, the window's for one that isn't algebraic", async () => {
        const c = figure();
        c.degrees = false;
        [
            "a = Slider(-5, 5, 1)",
            "f(x) = 5 sin(x)/x",
            "Z = Root(f)",
            "g(x) = sin(a x), (0 <= x <= 5)",
            "G = Root(g)",
            "p(x) = x^2 cos(a) - abs(x)",
            "P = Root(p)",
            "T = Roots(1 - cos(x), -7, 7)",
            "U = Roots(1/x, -1, 2)",
            "V = Roots(tan(x), -4, 4)",
            "W = Roots(f - 1, 0, a + 4)",
            "Y = Roots(exp(-x^2), -60, 60)",
            "D = Root(Derivative(f))",
            "M = Midpoint(Element(Z, 1), Element(Z, 2))",
        ].forEach((line) => type(c, line));
        c.flush();
        const text = lines(c);
        expect(text.filter((line) => line.includes("Root"))).toEqual([
            "Z = Roots(f, windowL(), windowR())",
            "G = Roots(g, 0, 5)",
            "P = Root(p)",
            "T = Roots(1 - cos(x), -7, 7)",
            "U = Roots(1/x, -1, 2)",
            "V = Roots(tan(x), -4, 4)",
            "W = Roots(f - 1, 0, a + 4)",
            "Y = Roots(exp(-x^2), -60, 60)",
            "D = Roots(Derivative(f), windowL(), windowR())",
        ]);
        const zeros = (name: string, figure = c) => {
            figure.flush();
            return (
                figure.getObj(name)!.scriptValue(false) as number[][] | null
            )?.map(([x, y]) => {
                expect(y).toBe(0);
                return x;
            });
        };
        const close = (name: string, expected: number[]) => {
            const found = zeros(name)!;
            expect(found, name).toHaveLength(expected.length);
            expected.forEach((x, k) => expect(found[k]).toBeCloseTo(x, 6));
        };
        const { PI } = Math;
        close(
            "Z",
            [-3, -2, -1, 1, 2, 3].map((k) => k * PI),
        );
        close("G", [0, PI]);
        close("T", [-2 * PI, 0, 2 * PI]);
        close("U", []);
        close("V", [-PI, 0, PI]);
        close("W", [2.595739]);
        close("Y", []);
        const derivative = [-7.725252, -4.493409, 4.493409, 7.725252];
        await vi.waitFor(() => close("D", derivative), {
            timeout: 20000,
            interval: 50,
        });
        // While the slider moves, without Giac.
        (c.getObj("a") as expression_object).value = 2;
        c.invalidateGeometry(c.getObj("a")!);
        close("G", [0, PI / 2, PI, (3 * PI) / 2]);
        // The window's sides followed, as it is panned and zoomed.
        c.GRID.ORG = [600, 300];
        c.invalidateProjection();
        close(
            "Z",
            [-4, -3, -2, -1, 1].map((k) => k * PI),
        );
        c.GRID.UNIT = [20, 20, 20];
        c.invalidateProjection();
        close(
            "Z",
            [-9, -8, -7, -6, -5, -4, -3, -2, -1, 1, 2, 3].map((k) => k * PI),
        );
        const described = await describeDgo(c);
        const again = figure();
        readDgo(again, described);
        expect(zeros("Z", again)).toEqual(zeros("Z"));
        expect(lines(again)).toEqual(lines(c));
    });

    it("solves differential equations, exactly by Giac, its constants sliders, and numerically", async () => {
        const c = figure();
        c.degrees = false;
        [
            "f = SolveODE(y' = y)",
            "g = SolveODE(y'' + y = 0, (0, 1), (0, 2))",
            "h = SolveODE(x y, (0, 1))",
            "q = SolveODE(2x / y)",
            "r = SolveODE(y'' + y = 0, (0, 1))",
            "A = (0, 1)",
            "n = SolveODE(-x y, x(A), y(A), 5, 0.1)",
            "p = SolveODE(0, 1, 0, 0, 1, 0, 6, 0.1)",
            "N = NSolveODE({y_2, -y_1}, 0, {1, 0}, 7)",
            "M = NSolveODE({y_2, -y_1}, 0, {1, 0}, 7, 2)",
        ].forEach((line) => type(c, line));
        c.flush();
        const text = lines(c);
        expect(text[0]).toMatch(/^c_1 = /);
        expect(text.slice(1)).toEqual([
            "f(x) = SolveODE(y' = y)",
            "g(x) = SolveODE(y'' + y = 0, (0, 1), (0, 2))",
            "h(x) = SolveODE(x y, (0, 1))",
            "q(x) = SolveODE(2x / y)",
            "r(x) = SolveODE(y'' + y = 0, (0, 1))",
            "A = (0, 1)",
            "n(x) = SolveODE(-x y, x(A), y(A), 5, 0.1)",
            "p(x) = SolveODE(0, 1, 0, 0, 1, 0, 6, 0.1)",
            "N(x) = NSolveODE({y_2, -y_1}, 0, {1, 0}, 7)",
            "M(x) = NSolveODE({y_2, -y_1}, 0, {1, 0}, 7, 2)",
        ]);
        // Numerically, at once.
        expect(at(c, "n", 1)).toBeCloseTo(Math.exp(-0.5), 6);
        expect(at(c, "n", 4.95)).toBeCloseTo(Math.exp(-(4.95 ** 2) / 2), 6);
        expect(at(c, "n", -1)).toBeNull();
        expect(at(c, "n", 5.5)).toBeNull();
        expect(at(c, "p", 3)).toBeCloseTo(Math.cos(3), 5);
        expect(at(c, "N", 6)).toBeCloseTo(Math.cos(6), 6);
        expect(at(c, "M", 6)).toBeCloseTo(-Math.sin(6), 6);
        const A = c.getObj("A") as point_object;
        A.coords = [1, 2, 0];
        c.invalidateGeometry(A);
        c.flush();
        expect(at(c, "n", 2)).toBeCloseTo(2 * Math.exp((1 - 4) / 2), 4);
        expect(at(c, "n", 0.5)).toBeNull();
        // Exactly, its constant the slider c_1.
        await vi.waitFor(
            () => {
                c.flush();
                expect(at(c, "f", 2)).toBeCloseTo(Math.exp(2), 9);
                expect(at(c, "g", 0.5)).toBeCloseTo(
                    Math.cos(0.5) + 2 * Math.sin(0.5),
                    9,
                );
                expect(at(c, "h", 1)).toBeCloseTo(Math.exp(0.5), 9);
                expect(at(c, "q", 2)).toBeCloseTo(Math.sqrt(6), 9);
                expect(at(c, "r", 1)).toBeCloseTo(Math.cos(1) + Math.sin(1), 9);
            },
            { timeout: 20000, interval: 50 },
        );
        const slider = c.getObj("c_1") as expression_object;
        slider.value = 3;
        c.invalidateGeometry(slider);
        c.flush();
        expect(at(c, "f", 2)).toBeCloseTo(3 * Math.exp(2), 9);
        expect(at(c, "r", 1)).toBeCloseTo(Math.cos(1) + 3 * Math.sin(1), 9);
        const saved = await describeDgo(c);
        const other = figure();
        readDgo(other, saved);
        other.flush();
        expect(lines(other)).toEqual(lines(c));
        expect(at(other, "f", 2)).toBeCloseTo(3 * Math.exp(2), 9);
        expect(at(other, "n", 2)).toBeCloseTo(2 * Math.exp((1 - 4) / 2), 4);
    });
});
