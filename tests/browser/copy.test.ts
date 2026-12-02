import { describe, expect, it } from "vitest";
import "../../src/construction";
import type { construction } from "../../src/construction";
import { figureObjects, readDgo } from "../../src/dgo";
import { copiedFigure, pasteFigure } from "../../src/editor/copy";
import { add, figureIndex, lineOf, resolve } from "../../src/editor/figure";
import { isCommand } from "../../src/editor/catalog";
import { parseLine } from "../../src/editor/text";
import { createConstruction, disposeFigures } from "./figures";

disposeFigures();

const VIEW = { o: [400, 300], u: 40, w: 800, h: 600 };

function scene(
    figure: Record<string, unknown>,
    ...sources: string[]
): construction {
    const c = createConstruction([800, 600]);
    readDgo(c, { dgo: 1, v: VIEW, o: [], ...figure });
    sources.forEach((source) =>
        add(c, resolve(c, parseLine(source, isCommand))),
    );
    c.flush();
    return c;
}

const lines = (c: construction) =>
    figureObjects(c).map((object) =>
        lineOf(object, figureIndex(c), figureObjects(c)),
    );

const copy = async (
    c: construction,
    names: string[] | null,
    view = 0,
): Promise<string> =>
    JSON.stringify(
        await copiedFigure(
            c,
            names && names.map((name) => c.getObj(name)!),
            view,
        ),
    );

describe("Copy and paste", () => {
    it("copies the objects selected with what they are built from, renaming those whose name is taken", async () => {
        const source = scene(
            {},
            "A = (1, 2)",
            "B = (3, 1)",
            "C = (0, 0)",
            "s = Segment(A, B)",
            "e = x(A) + 1",
        );
        const text = await copy(source, ["s", "e"]);
        const target = scene({}, "A = (5, 5)", "A1 = (6, 6)");
        const added = pasteFigure(target, text, 0);
        expect(added.map(({ name }) => name)).toEqual(["A2", "B", "s", "e"]);
        expect(lines(target).slice(2)).toEqual([
            "A2 = (1, 2)",
            "B = (3, 1)",
            "s = Segment(A2, B)",
            "e = x(A2) + 1",
        ]);
    });

    it("copies, without a selection, the objects drawn in the view", async () => {
        const source = scene({ vs: [{ o: [200, 300], u: 40 }] }, "A = (1, 2)");
        source.inView(1, () => {
            add(source, resolve(source, parseLine("B = (3, 1)", isCommand)));
        });
        const text = await copy(source, null, 1);
        const target = scene({}, "A = (0, 0)");
        pasteFigure(target, text, 0);
        expect(lines(target)).toEqual(["A = (0, 0)", "B = (3, 1)"]);
    });

    it("brings the macros the objects apply, unless the figure has one of that name", async () => {
        const midpoint = {
            n: "Milieu",
            f: ["I"],
            m: [
                {
                    i: [["point"], ["point"]],
                    b: [["Mid", "I", [0, 1]]],
                    f: [2],
                },
            ],
        };
        const other = { ...midpoint, n: "Autre" };
        const source = scene({
            mac: [other, midpoint],
            o: [
                ["Pt", "A", [0, 0]],
                ["Pt", "B", [4, 2]],
                ["Mac", "m", [1, 0, [0, 1]], 0],
                ["Out", "I", [2, 1]],
            ],
            st: [{ h: 2 }],
        });
        const text = await copy(source, ["I"]);
        const target = scene({ mac: [midpoint] }, "P = (9, 9)");
        pasteFigure(target, text, 0);
        expect(target.macros.map(({ name }) => name)).toEqual(["Milieu"]);
        const blank = scene({});
        pasteFigure(blank, text, 0);
        expect(blank.macros.map(({ name }) => name)).toEqual(["Milieu"]);
        expect(
            (blank.getObj("I") as unknown as { coords: number[] }).coords,
        ).toEqual([2, 1, 0]);
    });
});
