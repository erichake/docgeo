import { describe, expect, it } from "vitest";
// First, as in main.ts: the object classes import each other.
import "../../src/construction";
import type { construction } from "../../src/construction";
import { createConstruction, disposeFigures } from "./figures";
import { readDgo } from "../../src/dgo";
import { add, resolveWithSliders } from "../../src/editor/figure";
import { isCommand } from "../../src/editor/catalog";
import { parseLine } from "../../src/editor/text";
import type { point_object } from "../../src/objects/point_object";

disposeFigures();

function figure(lines: string[]): construction {
    const c = createConstruction([800, 600]);
    readDgo(c, { dgo: 1, v: { o: [400, 300], u: 40, w: 800, h: 600 }, o: [] });
    lines.forEach((text) =>
        add(
            c,
            resolveWithSliders(c, parseLine(text, isCommand), undefined, []),
        ),
    );
    c.flush();
    return c;
}

// Its shapes that draw a stroke, as the browser sees them.
const strokes = (c: construction, name: string) =>
    [
        ...c
            .getObj(name)!
            .dom.dom()
            .querySelectorAll<SVGGeometryElement>("path, circle"),
    ].filter((shape) => {
        const style = getComputedStyle(shape);
        return (
            shape.getClientRects().length > 0 &&
            style.stroke !== "none" &&
            !style.stroke.includes("transparent") &&
            style.stroke !== "rgba(0, 0, 0, 0)"
        );
    });

const crosses = (c: construction, name: string, [x, y]: number[]) =>
    strokes(c, name).some((shape) => shape.isPointInStroke(new DOMPoint(x, y)));

describe("shapes far beyond the browser's precision", () => {
    // B 405,500,000 units above A, as in a figure of the Moon's orbit.
    const FAR = [
        "A = (0, 0)",
        "B = (0, 405500000)",
        "C = (-405500000, 405500000)",
        "H = (405500000, 405500000)",
        "F = (0, 1000000000)",
        "G = (0, 2000000000)",
        "D = (1000000000, 1000000000)",
        "E = (-1000000000, 1000000000)",
    ];

    it("draws each of them through A, across the view", () => {
        const c = figure([
            ...FAR,
            "c = Circle(B, A)",
            "a = Arc(C, A, H)",
            "b = CenterArc(B, C, H)",
            "s = CenterSector(B, C, H)",
            "e = Ellipse(F, G, A)",
            "q = Arc(e, C, H)",
            "l = Sequence(Circle(B, A), k, 1, 1)",
        ]);
        const [x, y] = (c.getObj("A") as point_object).screen;
        for (const name of ["c", "a", "b", "s", "e", "q", "l"])
            for (const dx of [-300, 0, 300])
                expect([name, dx, crosses(c, name, [x + dx, y])]).toEqual([
                    name,
                    dx,
                    true,
                ]);
    });

    it("draws segments, lines and polygons to far points", () => {
        const c = figure([
            ...FAR,
            "f = Segment(A, D)",
            "g = Line(A, E)",
            "h = Ray(A, B)",
            "p = Polygon(A, D, E)",
            "t = Sequence(Segment(A, D), k, 0, 0)",
        ]);
        const [x, y] = (c.getObj("A") as point_object).screen;
        expect(crosses(c, "f", [x + 100, y - 100])).toBe(true);
        expect(crosses(c, "g", [x - 100, y - 100])).toBe(true);
        expect(crosses(c, "h", [x, y - 200])).toBe(true);
        expect(crosses(c, "t", [x + 100, y - 100])).toBe(true);
        const polygon = c
            .getObj("p")!
            .dom.dom()
            .querySelector<SVGPathElement>("path")!;
        expect(polygon.isPointInFill(new DOMPoint(x, y - 100))).toBe(true);
        expect(polygon.isPointInFill(new DOMPoint(x, y + 100))).toBe(false);
    });

    it("writes no coordinate the browser would misdraw", () => {
        const c = figure([
            ...FAR,
            "c = Circle(B, A)",
            "s = Sector(B, A, C)",
            "e = Ellipse(F, G, A)",
            "f = Segment(A, D)",
            "p = Polygon(A, D, E)",
        ]);
        const numbers = [...c.svg.dom().querySelectorAll("path")].flatMap(
            (path) =>
                path.getAttribute("transform")
                    ? []
                    : ((path.getAttribute("d") ?? "")
                          .match(/-?[\d.]+(e[+-]?\d+)?/g)
                          ?.map(Number) ?? []),
        );
        expect(Math.max(...numbers.map(Math.abs))).toBeLessThanOrEqual(1e6);
    });
});
