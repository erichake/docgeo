import { describe, expect, it, vi } from "vitest";
// First, as in main.ts: the object classes import each other.
import "../../src/construction";
import type { construction } from "../../src/construction";
import { createConstruction, disposeFigures } from "./figures";
import { describeDgo, readDgo, type DgoFigure } from "../../src/dgo";
import { resolveWithSliders } from "../../src/editor/figure";
import { isCommand } from "../../src/editor/catalog";
import { parseLine } from "../../src/editor/text";
import { add } from "../../src/editor/figure";
import type { curve_object } from "../../src/objects/curve_object";
import {
    evaluateFunction,
    type expression_object,
} from "../../src/objects/expression_object";
import type { point_object } from "../../src/objects/point_object";
import { importGgb } from "../../src/ggb_importer";

disposeFigures();

const VIEW = { o: [400, 300], u: 40, w: 800, h: 600 };

// The figure of these objects, with a computer algebra view of these lines.
async function figure(
    objects: string[],
    lines: string[],
    mode: { n?: 1; fp?: number[]; d?: number } = {},
): Promise<construction> {
    const typed = createConstruction([800, 600]);
    readDgo(typed, { dgo: 1, v: VIEW, o: [] });
    objects.forEach((text) =>
        add(
            typed,
            resolveWithSliders(
                typed,
                parseLine(text, isCommand),
                undefined,
                [],
            ),
        ),
    );
    typed.flush();
    const described = await describeDgo(typed);
    typed.dispose();
    const c = createConstruction([800, 600]);
    readDgo(c, { ...described, vs: [{ t: "c", l: lines, ...mode }] });
    c.reveal();
    c.flush();
    return c;
}

// The TeX each line shows, as KaTeX keeps it.
const shown = () =>
    [...document.querySelectorAll(".docgeo-cas > div > div:last-child")].map(
        (output) =>
            output
                .querySelector("annotation")
                ?.textContent?.replace("\\displaystyle ", "") ??
            output.textContent,
    );

describe("Computer algebra views", () => {
    it("are read and written, refusing an object drawn in one", async () => {
        const figure: DgoFigure = {
            dgo: 1,
            v: { ...VIEW, cw: 0.5 },
            vs: [{ t: "c", l: ["Factor(x^2 - 1)", "Expand($1)"], cw: 0.5 }],
            o: [],
        };
        const c = createConstruction([800, 600]);
        readDgo(c, figure);
        const written = await describeDgo(c);
        expect(written.vs).toEqual(figure.vs);
        const alone: DgoFigure = {
            dgo: 1,
            v: { t: "c", l: ["1 + 1"], w: 800, h: 600 },
            o: [],
        };
        const tab = createConstruction([800, 600]);
        readDgo(tab, alone);
        expect((await describeDgo(tab)).v).toEqual(alone.v);
        expect(() =>
            readDgo(createConstruction([800, 600]), {
                ...figure,
                st: [{ vw: 1 }],
                o: [["Pt", "A", [1, 2], 0]],
            }),
        ).toThrow("Invalid DGO file");
        expect(() =>
            readDgo(createConstruction([800, 600]), {
                ...figure,
                vs: [{ t: "c", l: [1] }],
            }),
        ).toThrow("Invalid DGO file");
    });

    it("show Giac's answers, free objects as symbols, numeric lines following the figure", async () => {
        const c = await figure(
            [
                "a = Slider(-5, 5, 2)",
                "f(x) = x^2 + a",
                "h(x) = Derivative(f)",
                "A = (1, 3)",
            ],
            [
                "Factor(x^2 - a)",
                "a^2",
                "Solve(x^2 = a)",
                "b^2 + 2b",
                "g(x) := x^3 - x",
                "Derivative(g)",
                "Derivative(f)",
                "k := 5",
                "k + a + x(A)",
                "Expand(($1 + 1)^2)",
                "Solve(u^2 = 9, u)",
                "$20",
                "x^2 = (",
                "Solve(h(x) = 0)",
                "Derivative(ln(x)) + cos(pi)",
                "a^2",
            ],
            { fp: [15] },
        );
        const answers = [
            "x^{2} - a",
            "a^{2}",
            "\\left\\{x = -\\sqrt{a}, x = \\sqrt{a}\\right\\}",
            "b^{2} + 2 b",
            "g(x) := x^{3} - x",
            "3 x^{2} - 1",
            "2 x",
            "k := 5",
            "a + x_{A} + 5",
            "x^{4} - 2 a x^{2} + 2 x^{2} + \\left(-a\\right)^{2} - 2 a + 1",
            "\\left\\{u = -3, u = 3\\right\\}",
            "?",
            "?",
            "\\left\\{x = 0\\right\\}",
            "-1 + \\frac{1}{x}",
            "4",
        ];
        await vi.waitFor(() => expect(shown()).toEqual(answers), {
            timeout: 20000,
            interval: 50,
        });
        // Numeric, the last line, and it alone, flipped.
        expect(
            [...document.querySelectorAll(".docgeo-cas > div")].map(
                ({ className }) => className,
            ),
        ).toEqual([...Array(15).fill(""), "n"]);
        // A slider dragged: the exact lines' requests unchanged, the
        // numeric one computed again.
        const requests = c.views[1].cas!.requests.slice(0, -3);
        const a = c.getObj("a") as expression_object;
        a.value = 3;
        c.invalidateGeometry(a);
        c.flush();
        await vi.waitFor(() => expect(shown()[15]).toBe("9"), {
            timeout: 20000,
            interval: 50,
        });
        expect(c.views[1].cas!.requests.slice(0, -3)).toEqual(requests);
        // Its answers kept with the figure, which shows them without Giac.
        const saved = await describeDgo(c);
        expect(saved.vs![0]).toMatchObject({ fp: [15] });
        expect(
            Object.entries(saved.cas!).find(
                ([request]) => request === "evalf(regroup(3.0^2))",
            )?.[1],
        ).toBe("9.0");
        c.dispose();
        await vi.waitFor(() =>
            expect(document.querySelector(".docgeo-cas")).toBeNull(),
        );
    });

    it("show the antiderivatives that Si and erf write", async () => {
        const c = await figure(
            ["f(x) = 5*sin(x)/x", "h(x) = Integral(f)"],
            ["Integral(f)", "Integral(exp(-x^2))", "Si(1)"],
        );
        await vi.waitFor(
            () => {
                c.flush();
                expect(shown()).toEqual([
                    "5 \\mathrm{Si}\\left(x\\right)",
                    "\\frac{1}{2} \\sqrt{\\pi} \\mathrm{erf}\\left(x\\right)",
                    "\\mathrm{Si}\\left(1\\right)",
                ]);
            },
            { timeout: 20000, interval: 50 },
        );
    });

    it("solve systems, take their solutions by rank, the figure's curve following", async () => {
        // The parabola through A, B and C, as GeoGebra's CAS view finds it.
        const c = await figure(
            [
                "A = (-2.24, 3.1)",
                "B = (1.82, 1.2)",
                "C = (3.74, 3.12)",
                "L = Solutions({a x(A)^2 + b x(A) + c = y(A), a x(B)^2 + b x(B) + c = y(B), a x(C)^2 + b x(C) + c = y(C)}, {a, b, c})",
                "f(x) = L(1, 1) x^2 + L(1, 2) x + L(1, 3)",
            ],
            [
                "a*x(A)^2+b*x(A)+c=y(A)",
                "a*x(B)^2+b*x(B)+c=y(B)",
                "a*x(C)^2+b*x(C)+c=y(C)",
                "S := Solutions({$1, $2, $3})",
                "g(x) := S(1,1)x^2+S(1,2)x+S(1,3)",
                "Solve({$1, $2, $3})",
                "$4(1, 2)",
                "Solve({p + q = 1, p - q = 3}, {p, q})",
                "-2^60 / 3",
            ],
            // To 4 decimals, rather than 2, the last line exact.
            { n: 1, d: 4, fp: [8] },
        );
        const [a, b, k] = ["0.2455", "0.3649", "1.0509"];
        await vi.waitFor(
            () =>
                expect(shown()).toEqual([
                    "5.0176 a - 2.24 b + c = 3.1",
                    "3.3124 a + 1.82 b + c = 1.2",
                    "13.9876 a + 3.74 b + c = 3.12",
                    `S := \\left\\{\\left\\{${a}, -${b}, ${k}\\right\\}\\right\\}`,
                    `g(x) := ${a} x^{2} - ${b} x + ${k}`,
                    `\\left\\{\\left\\{a = ${a}, b = -${b}, c = ${k}\\right\\}\\right\\}`,
                    `-${b}`,
                    "\\left\\{\\left\\{p = 2, q = -1\\right\\}\\right\\}",
                    // Exact, too long for a number, reading no object.
                    "-\\frac{1152921504606846976}{3}",
                ]),
            { timeout: 20000, interval: 50 },
        );
        // In the figure, solved once with A, B and C as symbols.
        const solutions = () =>
            (c.getObj("L") as expression_object).value as number[][];
        const f = (x: number) =>
            evaluateFunction((c.getObj("f") as curve_object).formula, [x], () =>
                c.formulaView(),
            ) as number;
        await vi.waitFor(() => expect(solutions()).not.toBeNull(), {
            timeout: 20000,
            interval: 50,
        });
        expect(solutions()[0][0]).toBeCloseTo(14900 / 60697, 12);
        expect(f(0)).toBeCloseTo(35049 / 33350, 12);
        const A = c.getObj("A") as point_object;
        A.coords = [-1, 1.6, 0];
        c.invalidateGeometry(A);
        c.flush();
        expect(f(-1)).toBeCloseTo(1.6, 12);
        expect(f(3.74)).toBeCloseTo(3.12, 12);
        c.dispose();
    });

    it("show the zeros of a function as points, those of a cubic too", async () => {
        const c = await figure(
            ["a = Slider(-5, 5, 1)", "f(x) = x^2 - a", "h(x) = x^3 - 3 x + a"],
            ["Z := Root(f)", "Z(2)", "Root(x^2 + 1)", "Solutions(h(x) = 0)"],
        );
        await vi.waitFor(
            () =>
                expect(shown()).toEqual([
                    "Z := \\left\\{\\left(-\\sqrt{a}, 0\\right), \\left(\\sqrt{a}, 0\\right)\\right\\}",
                    "\\left(\\sqrt{a}, 0\\right)",
                    "\\left\\{\\right\\}",
                    "\\left\\{-1.88, 0.35, 1.53\\right\\}",
                ]),
            { timeout: 20000, interval: 50 },
        );
        c.dispose();
    });

    it("solve differential equations, their constants c_1, c_2…", async () => {
        const c = await figure(
            ["A = (0, 1)"],
            [
                "SolveODE(y' = y)",
                "SolveODE(y'' + y = 0)",
                "SolveODE(y'' + y = 0, (0, 1))",
                "SolveODE(y' = x y, A)",
                "SolveODE(2x / y)",
                "SolveODE(v' = v / w, v, w, (1, 2))",
            ],
        );
        await vi.waitFor(
            () =>
                expect(shown()).toEqual([
                    "y = \\mathrm{c\\_1} e^{x}",
                    "y = \\mathrm{c\\_1} \\cos\\left(x\\right) + \\mathrm{c\\_2} \\sin\\left(x\\right)",
                    "y = \\cos\\left(x\\right) + \\mathrm{c\\_1} \\sin\\left(x\\right)",
                    "y = \\frac{y_{A}}{e^{\\frac{1}{2} x_{A}^{2}}} e^{\\frac{x^{2}}{2}}",
                    "\\left\\{y = \\sqrt{2} \\sqrt{x^{2} - \\mathrm{c\\_1}}, y = -\\sqrt{2} \\sqrt{x^{2} - \\mathrm{c\\_1}}\\right\\}",
                    "v = 2 w",
                ]),
            { timeout: 10000, interval: 50 },
        );
        c.dispose();
    });

    it("read the items of the figure's lists, and the functions that read them", async () => {
        const c = await figure(
            [
                "a = Slider(-5, 5, 2)",
                "A = (1, 3)",
                "L = [a, x(A), 3]",
                "f(x) = L(1) x^2 - L(3)",
                "S = Solutions({p + q = x(A), p - q = y(A)}, {p, q})",
                "g(x) = S(1, 1) x^2 + S(1, 2) x",
                "h(x) = Derivative(g)",
            ],
            ["L(2) + 1", "f(x)", "S(1, 2)", "Solve(h(x) = 0)", "f(2)", "L(4)"],
        );
        await vi.waitFor(
            () =>
                expect(shown()).toEqual([
                    "x_{A} + 1",
                    "a x^{2} - 3",
                    "-1",
                    "\\left\\{x = 0.25\\right\\}",
                    "4 a - 3",
                    "?",
                ]),
            { timeout: 8000, interval: 50 },
        );
        c.dispose();
    });

    it("import GeoGebra's CAS cells, and the Suite's rows that read free variables", async () => {
        const c = createConstruction([800, 600]);
        readDgo(c, { dgo: 1, v: VIEW, o: [] });
        const cell = (typed: string, evaluated: string, command = "") =>
            `<cascell><cellPair><inputCell><expression value="${typed}" eval="${evaluated}" evalCmd="${command}"/></inputCell></cellPair></cascell>`;
        expect(
            importGgb(
                c,
                `<geogebra><gui><perspectives><perspective id="tmp"><views>
<view id="1" visible="true" location="1" size="500"/>
<view id="8" visible="true" location="3" size="300"/>
</views></perspective></perspectives></gui><construction>
<element type="numeric" label="a"><value val="2"/></element>
<element type="boolean" label="c"><value val="true"/></element>
<element type="point" label="A"><coords x="1" y="1" z="1"/><condition showObject="c ≠ 0"/></element>
<cascell><cellPair><useAsText/><inputCell><expression value="Calcul &quot;exact&quot;"/></inputCell></cellPair></cascell>
${cell("Factor(x² - a²)", "Factor(x^(2) - a^(2))")}
${cell("f(x):= x² + a", "Evaluate(Evaluate(x^(2) + a))", "KeepInput")}
${cell("Product(k, k, 1, n)", "Product(k, k, 1, n)")}
${cell("Solve(f(x) = 6)", "Solve(f(x) = 6)")}
${cell("v:=sqrt(2) a", "Numeric(sqrt(2) * a)", "Numeric")}
${cell("$2 + 1", "$2 + 1")}
${cell("$4", "$4")}
${cell("IFactor(b² - 5)", "IFactor(b^(2) - 5)")}
${cell("Sum[f(k/n)/n,k,1,n]", "Sum(f(k / n) / n,k,1,n)")}
${cell("Limit[$10,n,∞]", "Limit($10,n,Infinity)")}
${cell("Integral[f(z)²,z,0,a]", "Integral(f(z)^(2),z,0,a)")}
${cell("TaylorPolynomial[sin(x),x,0,5]", "TaylorPolynomial(sin(x),x,0,5)")}
</construction></geogebra>`,
            ),
        ).toEqual(["cascell Product(k, k, 1, n)", "cascell $4"]);
        // The condition of A, an auxiliary object, not named after a free
        // variable of the cells.
        expect(c.getObj("b")).toBeUndefined();
        // On the left of the graphics, as in GeoGebra.
        expect(c.views.map((view) => !!view.cas)).toEqual([true, false]);
        expect(c.views[0].cas!.lines).toEqual([
            `"Calcul 'exact'"`,
            "Factor(x^(2) - a^(2))",
            "f(x) := KeepInput(x^(2) + a)",
            "Solve(f(x) = 6)",
            "v := Numeric(sqrt(2) * a)",
            "$2 + 1",
            "IFactor(b^(2) - 5)",
            "Sum(f(k / n) / n,k,1,n)",
            "Limit($8,n,Infinity)",
            "Integral(f(z)^(2),z,0,a)",
            "TaylorPolynomial(sin(x),x,0,5)",
        ]);
        c.reveal();
        c.flush();
        await vi.waitFor(
            () =>
                expect(shown()).toEqual([
                    "",
                    "\\left(x - 2\\right) \\left(x + 2\\right)",
                    "f(x) := x^{2} + a",
                    "\\left\\{x = -2, x = 2\\right\\}",
                    "v := 2.82842712475",
                    "x^{2} - 3",
                    "\\left(b - \\sqrt{5}\\right) \\left(b + \\sqrt{5}\\right)",
                    "\\frac{1}{2 n} + \\frac{1}{6 n^{2}} + \\frac{7}{3}",
                    "\\frac{7}{3}",
                    "\\frac{376}{15}",
                    "x - \\frac{1}{6} x^{3} + \\frac{1}{120} x^{5}",
                ]),
            { timeout: 20000, interval: 50 },
        );
        expect(document.querySelector(".docgeo-cas .t")?.textContent).toBe(
            "1Calcul 'exact'",
        );
        c.dispose();

        // A row of the Suite's symbolic mode that reads a free variable: a
        // line of a CAS view, on the right without the algebra view.
        const symbolic = (label: string, exp: string) =>
            `<expression label="${label}" exp="${exp}"/><element type="symbolic" label="${label}"/>`;
        const suite = createConstruction([800, 600]);
        readDgo(suite, { dgo: 1, v: VIEW, o: [] });
        expect(
            importGgb(
                suite,
                `<geogebra><construction>
${symbolic("r", "IFactor(a^(2) - 5)")}
${symbolic("k", "Factor(x^(2) - 5)")}
</construction></geogebra>`,
            ),
        ).toEqual([]);
        expect(suite.views.map((view) => view.cas?.lines)).toEqual([
            undefined,
            ["r := IFactor(a^(2) - 5)"],
        ]);
        expect(suite.getObj("k")).toBeTruthy();
        suite.dispose();

        // All of them where the algebra view shows them, in its place, the
        // named ones still objects of the figure.
        const algebra = createConstruction([800, 600]);
        readDgo(algebra, { dgo: 1, v: VIEW, o: [] });
        expect(
            importGgb(
                algebra,
                `<geogebra><gui><perspectives><perspective id="tmp"><views>
<view id="1" visible="true" location="1" size="159"/>
<view id="2" visible="true" location="3" size="541"/>
</views></perspective></perspectives></gui><construction>
${symbolic("¥¦§¨©ª", "sqrt(12) - sqrt(3)")}
${symbolic("¥¦§¨©ª_{1}", "IFactor(a^(2) - 5)")}
${symbolic("k", "Factor(x^(2) - 5)")}
${symbolic("¥¦§¨©ª_{2}", "Sum(j^(2), j, 1, 10)")}
</construction></geogebra>`,
            ),
        ).toEqual([]);
        expect(algebra.views.map((view) => view.cas?.lines)).toEqual([
            [
                "sqrt(12) - sqrt(3)",
                "IFactor(a^(2) - 5)",
                "k := Factor(x^(2) - 5)",
                "Sum(j^(2),j,1,10)",
            ],
            undefined,
        ]);
        expect(
            algebra.OBJS.V.filter(({ name }) => name.startsWith("k")).length,
        ).toBe(1);
        expect(algebra.OBJS.V.some(({ name }) => /¥|sqrt/.test(name))).toBe(
            false,
        );
        algebra.reveal();
        algebra.flush();
        await vi.waitFor(
            () =>
                expect(shown()).toEqual([
                    "\\sqrt{3}",
                    "\\left(a - \\sqrt{5}\\right) \\left(a + \\sqrt{5}\\right)",
                    "k := x^{2} - 5",
                    "385",
                ]),
            { timeout: 20000, interval: 50 },
        );
        algebra.dispose();
    }, 30000);
});
