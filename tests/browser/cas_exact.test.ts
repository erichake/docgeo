import { describe, expect, it, vi } from "vitest";
// First, as in main.ts: the object classes import each other.
import "../../src/construction";
import type { construction } from "../../src/construction";
import { createConstruction, disposeFigures } from "./figures";
import { describeDgo, readDgo } from "../../src/dgo";
import { add, resolveWithSliders } from "../../src/editor/figure";
import { isCommand } from "../../src/editor/catalog";
import { parseLine } from "../../src/editor/text";
import type { point_object } from "../../src/objects/point_object";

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
            "s",
        ]);
        await vi.waitFor(
            () =>
                expect(shown().slice(0, 5)).toEqual([
                    "\\left(x_{A}, y_{A}\\right)",
                    "\\left(\\frac{1}{2} \\left(x_{A} + x_{B}\\right), \\frac{1}{2} \\left(y_{A} + y_{B}\\right)\\right)",
                    "\\left(k_{P} \\left(-x_{A} + x_{B}\\right) + x_{A}, k_{P} \\left(-y_{A} + y_{B}\\right) + y_{A}\\right)",
                    "\\left(\\cos\\left(k_{Q}\\right) \\sqrt{\\left(x_{A} - x_{C}\\right)^{2} + \\left(y_{A} - y_{C}\\right)^{2}} + x_{C}, \\sin\\left(k_{Q}\\right) \\sqrt{\\left(x_{A} - x_{C}\\right)^{2} + \\left(y_{A} - y_{C}\\right)^{2}} + y_{C}\\right)",
                    "\\left(1, \\sqrt{2}\\right)",
                ]),
            wait,
        );
        await vi.waitFor(() => expect(shown()[6]).toContain("x_{C}"), wait);
        // A segment, not written by its construction: by its value, marked.
        expect(classes()).toEqual(["", "", "", "", "", "", "", "f"]);
        // A free point dragged: the same requests, Giac not asked again.
        const requests = [...c.views[1].cas!.requests];
        const A = c.getObj("A") as point_object;
        A.coords = [-11, 5, 0];
        c.invalidateGeometry(A);
        c.flush();
        expect(c.views[1].cas!.requests.slice(0, -1)).toEqual(
            requests.slice(0, -1),
        );
        c.dispose();
    }, 40000);

    it("write approximate values in a numeric line, exact ones kept", async () => {
        const c = await figure(["A", "M", "D", "I", "A"], { n: 1, fp: [4] });
        await vi.waitFor(
            () =>
                expect(shown()).toEqual([
                    "\\left(-11.43, 4.65\\right)",
                    "\\left(-10.085, 5.65\\right)",
                    "\\left(1, \\sqrt{2}\\right)",
                    "\\left(2.37262\\ldots, 14.9122\\ldots\\right)",
                    "\\left(x_{A}, y_{A}\\right)",
                ]),
            wait,
        );
        expect(classes()).toEqual(["n", "n", "n", "n", ""]);
        const saved = await describeDgo(c);
        expect(saved.vs![0]).toMatchObject({ n: 1, fp: [4] });
        c.dispose();
    });
});
