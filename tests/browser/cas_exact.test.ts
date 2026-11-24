import { describe, expect, it, vi } from "vitest";
// First, as in main.ts: the object classes import each other.
import "../../src/construction";
import type { construction } from "../../src/construction";
import { createConstruction, disposeFigures } from "./figures";
import {
    describeDgo,
    importDgo,
    readDgo,
    type DgoFigure,
    type Workbook,
} from "../../src/dgo";
import { add, resolveWithSliders } from "../../src/editor/figure";
import { isCommand } from "../../src/editor/catalog";
import { parseLine } from "../../src/editor/text";
import type { point_object } from "../../src/objects/point_object";
import { answers } from "../../src/cas_view";
import { leavePage, useWorkbook } from "../../src/workbook";

disposeFigures();

const VIEW = { o: [400, 300], u: 40, w: 800, h: 600 };

// The figure of these objects, with a computer algebra view of these lines.
async function figure(
    lines: string[],
    mode: { n?: 1; fp?: number[] } = {},
): Promise<construction> {
    const typed = createConstruction([800, 600]);
    readDgo(typed, { dgo: 1, v: VIEW, o: [] });
    [
        "A = (-11.43, 4.65)",
        "B = (-8.74, 6.65)",
        "C = (2, 1)",
        "M = Midpoint(A, B)",
        "d = Line(A, B)",
        "P = Point(d, 0.3)",
        "e = Circle(C, A)",
        "Q = Point(e, 1)",
        "D = (1, sqrt(2))",
        "I = Intersection(d, e, 1)",
        "s = Segment(A, B)",
        "g = Circle(A, C)",
        "J = Intersection(e, g, 1)",
        "q = Polygon(A, B, C)",
        "h = Perpendicular(A, Side(q, 2))",
        "l = Perpendicular(B, Side(q, 3))",
        "H = Intersection(h, l)",
        "k = x(A) + 1",
        "n = d(A, B) + 1",
    ].forEach((text) =>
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

const shown = () =>
    [...document.querySelectorAll(".docgeo-cas > div > div:last-child")].map(
        (output) =>
            output
                .querySelector("annotation")
                ?.textContent?.replace("\\displaystyle ", "") ??
            output.textContent,
    );
const classes = () =>
    [...document.querySelectorAll(".docgeo-cas > div")].map(
        ({ className }) => className,
    );
const wait = { timeout: 10000, interval: 50 };

describe("Exact and numeric computer algebra lines", () => {
    it("write the objects by their construction, free ones as symbols", async () => {
        const c = await figure([
            "A",
            "M",
            "P",
            "Q",
            "D",
            "I",
            "x(I) - x(A)",
            "H",
            "s",
            "k",
            "n",
        ]);
        await vi.waitFor(
            () =>
                expect(shown().slice(0, 5)).toEqual([
                    "\\left(x_{A}, y_{A}\\right)",
                    "\\left(\\frac{x_{A} + x_{B}}{2}, \\frac{y_{A} + y_{B}}{2}\\right)",
                    "\\left(k_{P} \\left(-x_{A} + x_{B}\\right) + x_{A}, k_{P} \\left(-y_{A} + y_{B}\\right) + y_{A}\\right)",
                    "\\left(\\cos\\left(k_{Q}\\right) \\sqrt{\\left(x_{A} - x_{C}\\right)^{2} + \\left(y_{A} - y_{C}\\right)^{2}} + x_{C}, \\sin\\left(k_{Q}\\right) \\sqrt{\\left(x_{A} - x_{C}\\right)^{2} + \\left(y_{A} - y_{C}\\right)^{2}} + y_{C}\\right)",
                    "\\left(1, \\sqrt{2}\\right)",
                ]),
            wait,
        );
        await vi.waitFor(() => expect(shown()[6]).toContain("x_{C}"), wait);
        // An orthocenter, by the sides of a polygon, which read its points.
        await vi.waitFor(() => expect(shown()[7]).toContain("y_{C}"), wait);
        await vi.waitFor(() => expect(shown()[9]).toBe("x_{A} + 1"), wait);
        // A segment, not written by its construction: by its value, marked.
        expect(classes()).toEqual([
            ...["", "", "", "", "", "", "", "", "f"],
            ...["", "f"],
        ]);
        // A free point dragged: the same requests, Giac not asked again.
        const requests = [...c.views[1].cas!.requests];
        const A = c.getObj("A") as point_object;
        A.coords = [-11, 5, 0];
        c.invalidateGeometry(A);
        c.flush();
        expect(c.views[1].cas!.requests.slice(0, 24)).toEqual(
            requests.slice(0, 24),
        );
        c.dispose();
    }, 40000);

    it("compute numerically a line too long or too hard exactly", async () => {
        const typed = createConstruction([800, 600]);
        readDgo(typed, { dgo: 1, v: VIEW, o: [] });
        [
            "A = (-7.16, 5.25)",
            "B = (-15.61, 0.81)",
            "C = (-14.1261, 5.1962)",
            "a = Line(B, A)",
            "D = (-6.1579, 0.9285)",
            "b = Line(C, D)",
            "E = Intersection(a, b)",
            "c = Circle(E, C)",
            "F = Intersection(c, a, 2)",
        ].forEach((text) =>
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
        readDgo(c, { ...described, vs: [{ t: "c", l: ["A", "E", "F"] }] });
        c.reveal();
        c.flush();
        await vi.waitFor(() => expect(shown()[2] || "").not.toBe(""), {
            timeout: 20000,
            interval: 100,
        });
        // F, which Giac doesn't simplify within its time, numerically; E,
        // shorter, exactly.
        expect(shown()[2]).toBe("\\left(-14.14, 1.58\\right)");
        expect(shown()[1]).toContain("x_{D}");
        expect(classes()).toEqual(["", "", "n f x"]);
        // Too long to be shown, copied.
        const row = document.querySelectorAll(".docgeo-cas > div")[2];
        expect(answers.get(row)!.exact!.tex.length).toBeGreaterThan(1200);
        c.dispose();
    }, 40000);

    it("write values in a numeric line, symbols in a line flipped to exact", async () => {
        const c = await figure(["A", "M", "D", "I", "A", "J"], {
            n: 1,
            fp: [4],
        });
        await vi.waitFor(
            () =>
                expect(shown()).toEqual([
                    "\\left(-11.43, 4.65\\right)",
                    "\\left(-10.09, 5.65\\right)",
                    "\\left(1, 1.41\\right)",
                    "\\left(2.37, 14.91\\right)",
                    "\\left(x_{A}, y_{A}\\right)",
                    "\\left(-7.88, -8.81\\right)",
                ]),
            wait,
        );
        expect(classes()).toEqual(["n", "n", "n", "n", "", "n"]);
        // Written by its value, not by its construction with floats, which
        // long and deeply nested crashes Giac.
        expect(c.views[1].cas!.requests[5].length).toBeLessThan(300);
        const saved = await describeDgo(c);
        expect(saved.vs![0]).toMatchObject({ n: 1, fp: [4] });
        c.dispose();
    });

    it("write the objects of other pages by their construction there", async () => {
        const ex = (name: string, content: object) => [
            "Ex",
            name,
            { t: "", ...content, xy: [0, 0] },
        ];
        const page = (name: string, o: unknown[], more = {}) => ({
            name,
            figure: { dgo: 1, v: VIEW, o, ...more } as DgoFigure,
        });
        const book: Workbook = {
            pages: [
                page("Figure 1", [
                    ["Pt", "A", [-7.359375000000001, 5.5]],
                    ["Pt", "B", [1, 2]],
                    ["Mid", "M", [0, 1]],
                    ex("e", { s: "Autre!k+1" }),
                    // Not written by its construction.
                    ["Seg", "s", [0, 1]],
                ]),
                page("Autre", [
                    ["Pt", "A", [3, 4]],
                    ex("k", { s: ["x(A)", { A: 0 }] }),
                ]),
                page("CAS1", [], {
                    vs: [
                        {
                            t: "c",
                            l: [
                                'A := "Figure 1"!A',
                                "a*x(A)^2 + b*x(A) + c = y(A)",
                                "A",
                                '"Figure 1"!M',
                                '"Figure 1"!s',
                                '"Figure 1"!Z',
                            ],
                        },
                    ],
                }),
                page("CAS2", [], {
                    vs: [{ t: "c", l: ['x("Figure 1"!A)', '"Figure 1"!e'] }],
                }),
            ],
            current: 2,
        };
        useWorkbook(book);
        const open = (index: number) => {
            book.current = index;
            const c = createConstruction([800, 600]);
            importDgo(c, book.pages[index].figure);
            c.reveal();
            c.flush();
            return c;
        };
        let c = open(2);
        await vi.waitFor(
            () =>
                expect(shown()).toEqual([
                    "A := \\left(x_{A}, y_{A}\\right)",
                    "a x_{A}^{2} + b x_{A} + c = y_{A}",
                    "\\left(x_{A}, y_{A}\\right)",
                    "\\left(\\frac{x_{A} + x_{B}}{2}, \\frac{y_{A} + y_{B}}{2}\\right)",
                    expect.stringMatching(/^\d+\.\d\d?$/),
                    "?",
                ]),
            wait,
        );
        expect(classes().slice(0, 5)).toEqual(["", "", "", "", "f"]);

        // A free point moved in its page: the same requests.
        const requests = [...c.views[1].cas!.requests];
        leavePage(c);
        c.dispose();
        c = open(0);
        const A = c.getObj("A") as point_object;
        A.coords = [-1, 5, 0];
        c.invalidateGeometry(A);
        c.flush();
        book.pages[0].figure = await describeDgo(c);
        leavePage(c);
        c.dispose();
        c = open(2);
        await vi.waitFor(() => expect(shown()[1]).toContain("x_{A}"), wait);
        expect(c.views[1].cas!.requests.slice(0, 12)).toEqual(
            requests.slice(0, 12),
        );
        leavePage(c);
        c.dispose();

        // Two points of the same name, shown with their page; a page read
        // through another.
        c = open(3);
        await vi.waitFor(
            () =>
                expect(shown()).toEqual([
                    "x_{\\mathrm{Figure\\ 1!A}}",
                    "x_{\\mathrm{Autre!A}} + 1",
                ]),
            wait,
        );
        c.dispose();
        useWorkbook(null);
    }, 40000);
});
