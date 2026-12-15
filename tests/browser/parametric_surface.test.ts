import { describe, expect, it } from "vitest";
import "../../src/construction";
import type { construction } from "../../src/construction";
import { describeDgo, figureObjects, readDgo } from "../../src/dgo";
import { isCommand } from "../../src/editor/catalog";
import {
    add,
    entryOf,
    figureIndex,
    lineOf,
    resolve,
} from "../../src/editor/figure";
import { parseLine, TextError } from "../../src/editor/text";
import type { parametric_surface_object } from "../../src/objects/parametric_surface_object";
import { createConstruction, disposeFigures } from "./figures";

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

function scene(space = true): construction {
    const c = createConstruction([800, 600]);
    readDgo(c, {
        dgo: 1,
        v: { o: [400, 300], u: 60, w: 800, h: 600, ...(space && { "3d": 1 }) },
        deg: 0,
        o: [],
    } as never);
    c.flush();
    return c;
}

describe("Parametric surfaces", () => {
    it("are written back as typed, and read back from their entry", async () => {
        const c = scene();
        write(c, "r = 2");
        [
            [
                "s = Surface((r cos(u) cos(v), r sin(u) cos(v), r sin(v)), u, 0, 2π, v, -π/2, π/2)",
                "s = Surface((r cos(u) cos(v), r sin(u) cos(v), r sin(v)), u, 0, 2π, v, -π/2, π/2)",
            ],
            [
                "h = Surface(t cos(w), t sin(w), w/3, t, -1, 1, w, 0, r)",
                "h = Surface((t cos(w), t sin(w), w/3), t, -1, 1, w, 0, r)",
            ],
        ].forEach(([typed, written]) => {
            write(c, typed);
            expect(lines(c).at(-1)).toBe(written);
            expect(figureObjects(c).at(-1)!.defined, typed).toBe(true);
        });
        const index = figureIndex(c);
        figureObjects(c).forEach((object) => {
            const line = lineOf(object, index, figureObjects(c))!;
            const { overload, args } = resolve(
                c,
                parseLine(line, isCommand),
                object,
            );
            const [tag, parameters] = entryOf(object, index);
            expect(overload.tag, line).toBe(tag);
            if (tag === "PSurf")
                expect(
                    overload.encode(args, (other) => index.get(other)!),
                ).toEqual(parameters);
        });
        expect(entryOf(c.getObj("h")!, index)[1]).toEqual([
            "[t cos(w), t sin(w), w/3]",
            -1,
            1,
            0,
            ["r", { r: 0 }],
            "t",
            "w",
        ]);
        const copy = scene();
        readDgo(copy, await describeDgo(c));
        copy.flush();
        expect(lines(copy)).toEqual(lines(c));
        const sphere = copy.getObj("s") as parametric_surface_object;
        expect(sphere.at(0, 0)).toEqual([2, 0, 0]);
        // It hides what lies behind it.
        expect(sphere.entryDepth(copy.pt3D([0, 0, 0]))).not.toBeNull();
    });

    it("are refused in the plane", () => {
        expect(() =>
            write(scene(false), "s = Surface((u, v, u v), u, 0, 1, v, 0, 1)"),
        ).toThrow(TextError);
    });
});
